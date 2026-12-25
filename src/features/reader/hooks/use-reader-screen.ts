import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";

import { ROUTES } from "@/utils/routes";
import { getBookCoverUrl } from "@/services/storage/book-repository";
import { getNextInSeries } from "@/services/storage/groupings";
import { enrichBookWithProgress } from "@/features/library/utils/derive-book-status";
import type { BookWithProgress } from "@/features/library/types/library.types";
import type { TocItem } from "@/services/epub/epub-types";
import { loadReaderBook } from "../actions/load-reader-book";
import { jumpToTocItem } from "../actions/jump-to-toc-item";
import { flattenToc } from "@/services/epub/flatten-toc";
import { readerStore } from "../store/reader-store";
import {
  TAB_ID,
  postPresence,
  subscribeToReadingProgressChannel,
} from "../utils/reading-progress-channel";
import { useReaderEngine } from "./use-reader-engine";
import { isBookFinished } from "../utils/is-book-finished";
import { reserveEndSpace } from "../engine/scroll/page-space";
import { useWakeLock } from "./use-wake-lock";
import { useChromeVisibility } from "@/shared/hooks/use-chrome-visibility";

/**
 * All non-visual state behind ReaderScreen: loading the book and its cover,
 * cleanup on unmount, chapter navigation, and the external-link confirmation
 * flow. Kept separate from ReaderScreen so that component stays
 * presentational, matching useLibraryScreen on the library side.
 */
interface SearchJumpState {
  searchJump?: { chapterIndex: number; word: string };
}

export function useReaderScreen() {
  const navigate = useNavigate();
  const location = useLocation();
  const { bookId } = useParams();
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const searchJump = (location.state as SearchJumpState | null)?.searchJump;
  const [pendingExternalHref, setPendingExternalHref] = useState<string | null>(
    null,
  );

  const {
    readerDocument,
    parsedBook,
    isLoading,
    error,
    currentChapterIndex,
    progressPercent,
  } = readerStore();
  const hasFootnoteBackPosition = readerStore(
    (state) => state.footnoteBackStack.length > 0,
  );
  const isJumping = readerStore((state) => state.isJumping);

  const totalChapters = parsedBook?.chapters.length ?? 0;

  // Computed ahead of the useMemos below: the React Compiler treats a call
  // taking these values as a possible mutation of them, which would make it
  // reject those memos if the call came after.
  // "Next in series" banner: fires once the reader reaches the book's end,
  // reusing getNextInSeries (Sprint 7 Day 4 item 15) rather than a second
  // detection mechanism.
  const bookFinished = isBookFinished(
    currentChapterIndex,
    totalChapters,
    progressPercent,
  );
  // Memoized so an absent TOC doesn't hand currentChapterLabel's useMemo a
  // fresh [] reference (and thus a forced recompute) on every render.
  const toc = useMemo(() => parsedBook?.toc ?? [], [parsedBook]);

  // Announced by ReaderScreen's polite live region on every chapter transition —
  // the virtualized iframe mounts/unmounts chapters silently otherwise (see
  // ACCESSIBILITY.md). Prefer the TOC label; fall back to a position string for
  // books with a sparse or missing TOC (unmatched items carry chapterIndex -1).
  const currentChapterLabel = useMemo(() => {
    const tocLabel = flattenToc(toc, 0).find(
      ({ item }) => item.chapterIndex === currentChapterIndex,
    )?.item.label;
    if (tocLabel) return tocLabel;
    return totalChapters > 0
      ? `Chapter ${currentChapterIndex + 1} of ${totalChapters}`
      : "";
  }, [toc, currentChapterIndex, totalChapters]);

  const [resolvedNextBook, setNextBook] = useState<BookWithProgress | null>(
    null,
  );
  // The resolved book goes stale if the reader scrolls back above the finish
  // line, so only expose it while the book is still finished.
  const nextBook = bookFinished ? resolvedNextBook : null;

  useEffect(() => {
    let cancelled = false;

    async function resolveNextBook() {
      const book = readerDocument?.book;
      if (
        !bookFinished ||
        !book?.seriesGroupingId ||
        book.seriesIndex === undefined
      ) {
        return;
      }

      const next = await getNextInSeries(
        book.seriesGroupingId,
        book.seriesIndex,
      );
      if (!cancelled) setNextBook(next ? enrichBookWithProgress(next) : null);
    }

    void resolveNextBook();
    return () => {
      cancelled = true;
    };
  }, [bookFinished, readerDocument?.book]);

  const [coverUrl, setCoverUrl] = useState<string | undefined>(undefined);
  const [coverChecked, setCoverChecked] = useState(false);

  useEffect(() => {
    if (!bookId) return;

    let cancelled = false;
    void getBookCoverUrl(bookId).then((url) => {
      if (cancelled) return;
      setCoverUrl(url);
      setCoverChecked(true);
    });

    return () => {
      cancelled = true;
    };
  }, [bookId]);

  useEffect(() => {
    if (!bookId) return;

    void loadReaderBook(bookId, searchJump?.chapterIndex)
      .then(() => setNextBook(null))
      .catch(() => {
        // errors are already captured in store.error by loadReaderBook
        setNextBook(null);
      });

    return () => {
      // Revoke all chapter asset blob URLs (images, fonts) before clearing
      // the store. Without this, every asset in the full book accumulates as
      // leaked object URLs for the lifetime of the browser tab.
      const { parsedBook } = readerStore.getState();
      if (parsedBook) {
        for (const chapter of parsedBook.chapters) {
          for (const blobUrl of chapter.assetMap.values()) {
            URL.revokeObjectURL(blobUrl);
          }
        }
      }
      readerStore.getState().reset();
    };
    // searchJump intentionally excluded: a jump to a different chapter of a
    // different book always arrives together with a bookId change (this
    // effect's only real trigger), so re-running on searchJump alone would
    // just re-fire the same load for no reason.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  // Cross-tab awareness (Sprint 8 Day 4 item 21): announce this tab's
  // presence, and surface a dialog when another tab reports either also
  // having this book open, or a progress save newer than what this tab
  // loaded — see reading-progress-channel.ts for why this doesn't try to
  // reposition scroll live. Tracked as "which bookId is this open for"
  // rather than a plain boolean so a bookId change (navigating straight
  // from one book's reader to another, no unmount) implicitly clears a
  // dialog left open for the previous book — no reset effect needed.
  const [openInAnotherTabFor, setOpenInAnotherTabFor] = useState<string | null>(
    null,
  );
  const openInAnotherTab =
    bookId !== undefined && openInAnotherTabFor === bookId;
  const setOpenInAnotherTab = useCallback(
    (open: boolean) => setOpenInAnotherTabFor(open ? (bookId ?? null) : null),
    [bookId],
  );

  const [remoteProgressAvailableFor, setRemoteProgressAvailableFor] = useState<
    string | null
  >(null);
  const remoteProgressAvailable =
    bookId !== undefined && remoteProgressAvailableFor === bookId;
  const setRemoteProgressAvailable = useCallback(
    (open: boolean) =>
      setRemoteProgressAvailableFor(open ? (bookId ?? null) : null),
    [bookId],
  );

  useEffect(() => {
    if (!bookId) return;

    postPresence(bookId);

    return subscribeToReadingProgressChannel((message) => {
      if (message.bookId !== bookId || message.tabId === TAB_ID) return;

      if (message.type === "presence") {
        setOpenInAnotherTabFor(bookId);
        return;
      }

      const localUpdatedAt =
        readerStore.getState().readerDocument?.book.progress?.updatedAt ?? 0;
      if (message.progress.updatedAt > localUpdatedAt) {
        setRemoteProgressAvailableFor(bookId);
      }
    });
  }, [bookId]);

  const handleTocItemClick = useCallback(
    (item: TocItem) => {
      const iframe = iframeRef.current;
      if (!iframe?.contentDocument || !iframe.contentWindow || !parsedBook) {
        return;
      }
      void jumpToTocItem(
        item,
        iframe.contentDocument,
        iframe.contentWindow,
        parsedBook,
      );
    },
    [parsedBook],
  );

  const handleChapterNav = useCallback(
    (direction: 1 | -1) => {
      // Read the live store value rather than the closed-over currentChapterIndex —
      // a second click before React re-renders would otherwise recompute the same
      // target as the first, silently dropping the increment.
      handleTocItemClick({
        label: "",
        href: "",
        chapterIndex: readerStore.getState().currentChapterIndex + direction,
        children: [],
      });
    },
    [handleTocItemClick],
  );

  // Destructured (not kept as one `chrome` object) — useChromeVisibility returns
  // a fresh object every render, so referencing the whole object anywhere
  // deps-tracked (like handleExternalLink below) would give that callback a
  // new identity every render too, re-triggering useReaderEngine's effect
  // (which depends on onExternalLink) on every render and repeatedly
  // wiping/remounting the reader iframe. The individual functions themselves
  // are stable across renders.
  const {
    visible: chromeVisible,
    handleScroll: handleChromeScroll,
    toggle: toggleChrome,
    setOverlay: setChromeOverlay,
    reveal: revealChrome,
  } = useChromeVisibility();

  const externalLinkRef = useRef<HTMLElement | null>(null);

  const handleExternalLink = useCallback(
    (href: string, link: HTMLElement) => {
      externalLinkRef.current = link;
      setChromeOverlay(true);
      setPendingExternalHref(href);
    },
    [setChromeOverlay],
  );

  // Keep the screen on while reading. notifyActivity is identity-stable, and
  // handleChromeScroll/toggleChrome are too (see the comment above), so these
  // combined callbacks stay stable — passing a fresh function into
  // useReaderEngine would rewrite the iframe srcdoc on every render.
  const { notifyActivity } = useWakeLock();

  const handleReaderScroll = useCallback(
    (scrollY: number) => {
      handleChromeScroll(scrollY);
      notifyActivity();
    },
    [handleChromeScroll, notifyActivity],
  );

  const handleReaderTap = useCallback(() => {
    toggleChrome();
    notifyActivity();
  }, [toggleChrome, notifyActivity]);

  const headerRef = useRef<HTMLElement>(null);
  const getHeaderHeight = useCallback(
    () => headerRef.current?.offsetHeight ?? 0,
    [],
  );

  const { jumpBack } = useReaderEngine({
    iframeRef,
    parsedBook,
    bookId,
    chapterWordCounts: readerDocument?.book.chapterWordCounts,
    initialProgress: readerDocument?.book.progress ?? null,
    searchJump,
    onExternalLink: handleExternalLink,
    onScrollPosition: handleReaderScroll,
    onContentTap: handleReaderTap,
    getHeaderHeight,
  });

  const focusExternalLink = () =>
    externalLinkRef.current?.focus({ preventScroll: true });

  // Pinned while a next book is offered, see the footer in reader-screen.tsx.
  const footerShown = chromeVisible || nextBook !== null;
  const [footer, footerRef] = useState<HTMLElement | null>(null);
  const [footerHeight, setFooterHeight] = useState(0);

  useEffect(() => {
    if (!footer) return;
    const observer = new ResizeObserver(() =>
      setFooterHeight(footer.offsetHeight),
    );
    observer.observe(footer);
    return () => observer.disconnect();
  }, [footer]);

  useEffect(() => {
    const win = iframeRef.current?.contentWindow;
    if (nextBook && footerHeight && win) {
      reserveEndSpace(win, footerHeight + 24);
    }
  }, [nextBook, footerHeight]);

  const confirmExternalLink = () => {
    if (!pendingExternalHref) return;
    window.open(pendingExternalHref, "_blank", "noopener,noreferrer");
    setPendingExternalHref(null);
    setChromeOverlay(false);
  };

  return {
    bookId,
    iframeRef,

    readerDocument,
    parsedBook,
    isLoading,
    error,
    currentChapterIndex,
    progressPercent,
    hasFootnoteBackPosition,
    isJumping,
    totalChapters,
    toc,
    currentChapterLabel,

    nextBook,

    coverUrl,
    coverChecked,

    pendingExternalHref,
    setPendingExternalHref,
    confirmExternalLink,
    focusExternalLink,

    openInAnotherTab,
    setOpenInAnotherTab,
    remoteProgressAvailable,
    setRemoteProgressAvailable,
    reloadForSyncedProgress: () => window.location.reload(),

    headerRef,
    footerRef,
    footerHeight,
    footerShown,
    chromeVisible,
    setChromeOverlay,
    revealChrome,

    handleTocItemClick,
    handleChapterNav,
    jumpBack,

    goBack: () => navigate(-1),
    goToLibrary: () => navigate(ROUTES.LIBRARY),
    retryLoad: () => {
      if (bookId) void loadReaderBook(bookId);
    },
  };
}
