import { useCallback, useEffect, useMemo, useRef } from "react";
import type { RefObject } from "react";
import type { TocItem, ParsedBook } from "@/services/epub/epub-types";
import { readerStore } from "../store/reader-store";
import {
  preferencesStore,
  selectEffectiveReaderPreferences,
} from "@/features/preferences/store/preferences-store";
import { ChapterLoader } from "../engine/loader/chapter-loader";
import {
  getChapterSections,
  invalidateChapterSections,
} from "../engine/scroll/get-chapter-sections";
import { detectVisibleChapter } from "../engine/scroll/detect-visible-chapter";
import { reserveStartSpace } from "../engine/scroll/page-space";
import { keepPlace, resolveScrollAnchor } from "../engine/scroll/scroll-anchor";
import { maintainChapterWindow } from "../engine/windowing/chapter-window";
import { highlightWordInSection } from "../engine/scroll/highlight-match";
import {
  applyReaderPreferences,
  initializeReaderDocument,
  mountChapterSection,
} from "../engine/renderer/iframe-renderer";

const CHAPTER_MOUNT_ERROR_HTML = `<p class="chapter-mount-error">This chapter couldn't be displayed.</p>`;
import { logger as rootLogger } from "@/shared/logger/logger";
import {
  computeChapterWordOffsets,
  computeReaderProgress,
  saveReaderProgress,
} from "../actions/save-reader-progress";
import type { ReadingProgress } from "@/services/storage/storage-types";
import { jumpToTocItem } from "../actions/jump-to-toc-item";

const SCROLL_PREFETCH_THRESHOLD_PX = 300;
const ENGINE_START_MAX_ATTEMPTS = 120;
const RESTORE_RETRY_MAX_ATTEMPTS = 10;
const PROGRESS_SAVE_DEBOUNCE_MS = 1500;

const logger = rootLogger.child("reader-engine");

interface UseReaderEngineProps {
  iframeRef: RefObject<HTMLIFrameElement | null>;
  parsedBook: ParsedBook | null;
  /** Book id to persist reading progress against. No-op when omitted. */
  bookId?: string;
  /** Per-chapter word counts, same order as the spine — enables word-based
   * progress %. Omit to fall back to chapter-granularity %. */
  chapterWordCounts?: number[];
  /** Position to restore on mount (from previously saved progress). */
  initialProgress?: ReadingProgress | null;
  /** Target chapter + word to jump to and highlight, from a search result click. Takes priority over initialProgress. */
  searchJump?: { chapterIndex: number; word: string };
  /** Called when the reader taps an external link — caller handles confirmation UI. */
  onExternalLink?: (href: string, link: HTMLElement) => void;
  /** Called with raw scrollY on every scroll of the reading content, for chrome show/hide. */
  onScrollPosition?: (scrollY: number) => void;
  /** Called on a plain tap on the reading content (not a link, image, or text selection). */
  onContentTap?: () => void;
  /** Height of the header that overlaps the start of the book. */
  getHeaderHeight?: () => number;
}

export function useReaderEngine({
  iframeRef,
  parsedBook,
  bookId,
  chapterWordCounts,
  initialProgress,
  searchJump,
  onExternalLink,
  onScrollPosition,
  onContentTap,
  getHeaderHeight,
}: UseReaderEngineProps) {
  const chapterLoader = useMemo(() => new ChapterLoader(), []);
  const chapterWordOffsets = useMemo(
    () =>
      chapterWordCounts
        ? computeChapterWordOffsets(chapterWordCounts)
        : undefined,
    [chapterWordCounts],
  );
  const restoreRef = useRef<
    | ((iframeDoc: Document, win: Window, progress: ReadingProgress) => void)
    | null
  >(null);

  // The links behind the store's footnote positions, for focus to return to.
  const followedLinks = useRef<HTMLElement[]>([]);

  const jumpBack = useCallback(() => {
    const progress = readerStore.getState().footnoteBackStack.at(-1);
    const iframe = iframeRef.current;
    if (!progress || !restoreRef.current || !iframe?.contentDocument) return;

    readerStore.getState().popFootnoteBackPosition();
    restoreRef.current(
      iframe.contentDocument,
      iframe.contentWindow as Window,
      progress,
    );

    // The Back button is about to go. The link is too when its chapter was
    // unloaded meanwhile; then the book itself takes focus.
    const link = followedLinks.current.pop();
    if (link?.isConnected) link.focus({ preventScroll: true });
    else iframe.focus({ preventScroll: true });
  }, [iframeRef]);

  useEffect(() => {
    const iframe = iframeRef.current;

    if (!iframe || !parsedBook) {
      logger.debug("effect skipped — missing iframe or parsedBook", {
        hasIframe: !!iframe,
        hasParsedBook: !!parsedBook,
      });
      return;
    }

    const chapters = parsedBook.chapters;
    const totalChapters = chapters.length;

    logger.info("effect starting", { totalChapters });

    let scrollCleanup: (() => void) | undefined;
    let preferenceCleanup: (() => void) | undefined;
    let cancelled = false;
    followedLinks.current = [];
    let restoredInitialPosition = false;
    // Tracks chapter loads currently in flight — loadedChapterIndices only
    // updates once the async parse resolves, so without this a chapter whose
    // parse takes longer than one frame gets resubmitted on every subsequent
    // rAF tick (waitForInitialSections) or scroll tick (maybeLoadNext/Previous).
    // Maps to the onSettled callbacks queued by every caller that asked for
    // that index while it was already in flight — a second caller's callback
    // (e.g. maybeLoadPrevious's scroll-position restore) must still run when
    // the one real load settles, not be silently dropped.
    const pendingChapterLoads = new Map<number, Array<() => void>>();
    let saveTimeoutId: ReturnType<typeof setTimeout> | undefined;
    let lastComputedProgress: ReadingProgress | undefined;
    // Recomputes a full progress snapshot (with the expensive anchorPath) from
    // live DOM — set once the iframe is ready. The per-scroll-frame path skips
    // the anchor; it's only resolved here, on an actual save.
    let getAnchoredProgress: (() => ReadingProgress) | undefined;

    const flushPendingProgress = () => {
      if (saveTimeoutId) clearTimeout(saveTimeoutId);
      const progress =
        !cancelled && getAnchoredProgress
          ? getAnchoredProgress()
          : lastComputedProgress;
      if (bookId && progress) {
        void saveReaderProgress(bookId, progress);
      }
    };

    // Backgrounding the app (home button, app switch, lock screen) never
    // unmounts this component — it just freezes JS execution. If a
    // debounced save was mid-flight at that moment, it would previously
    // be silently lost, and the next launch would restore an earlier,
    // stale position instead of wherever the user actually stopped
    // (this is what was causing books to get stuck below the "finished"
    // threshold despite actually being read to the end).
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        logger.info("page hidden — flushing pending progress save");
        flushPendingProgress();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", flushPendingProgress);

    const scheduleProgressSave = (progress: ReadingProgress) => {
      lastComputedProgress = progress;

      if (!bookId) return;

      if (saveTimeoutId) clearTimeout(saveTimeoutId);

      saveTimeoutId = setTimeout(() => {
        if (cancelled) return;
        // Resolve the anchor once, now, rather than on every scroll frame.
        const full = getAnchoredProgress?.() ?? progress;
        lastComputedProgress = full;
        void saveReaderProgress(bookId, full);
      }, PROGRESS_SAVE_DEBOUNCE_MS);
    };

    const startEngine = (iframeDoc: Document, win: Window) => {
      logger.info("startEngine — iframe document ready", {
        readyState: iframeDoc.readyState,
      });

      applyReaderPreferences(
        iframeDoc,
        selectEffectiveReaderPreferences(preferencesStore.getState()),
      );
      if (getHeaderHeight) reserveStartSpace(win, getHeaderHeight() + 24);

      const unsubscribePreferences = preferencesStore.subscribe((state) =>
        keepPlace(win, () =>
          applyReaderPreferences(
            iframeDoc,
            selectEffectiveReaderPreferences(state),
          ),
        ),
      );
      preferenceCleanup = unsubscribePreferences;

      getAnchoredProgress = () =>
        computeReaderProgress({
          iframeDoc,
          win,
          activeIndex: readerStore.getState().currentChapterIndex,
          totalChapters,
          chapterWordOffsets,
        });

      const handleScroll = () => {
        const store = readerStore.getState();

        if (store.isJumping) return;

        const scrollY = win.scrollY;
        onScrollPosition?.(scrollY);

        const sections = getChapterSections(iframeDoc);
        if (sections.length === 0) return;

        const viewport = win.innerHeight;

        const activeIndex = detectVisibleChapter(
          sections,
          store.currentChapterIndex,
        );

        if (activeIndex !== store.currentChapterIndex) {
          store.setCurrentChapterIndex(activeIndex);
        }

        // Contiguous loaded window around activeIndex — NOT activeIndex itself.
        // With short chapters, multiple sections can be visible at once, so the
        // "active" (closest-to-top) chapter is often nowhere near the actual
        // edge of what's loaded. maybeLoadNext/Previous need to check the real
        // boundary sections, not whichever one happens to be nearest the top.
        const loaded = store.loadedChapterIndices;

        let firstIndex = activeIndex;
        while (loaded.has(firstIndex - 1)) firstIndex--;

        let lastIndex = activeIndex;
        while (loaded.has(lastIndex + 1)) lastIndex++;

        logger.trace("handleScroll tick", {
          activeIndex,
          firstIndex,
          lastIndex,
          scrollY: win.scrollY,
          viewport,
          loadedChapterIndices: [...loaded],
        });

        maybeLoadNext(lastIndex, viewport);
        maybeLoadPrevious(firstIndex);

        const progress = computeReaderProgress({
          iframeDoc,
          win,
          activeIndex,
          totalChapters,
          chapterWordOffsets,
          includeAnchor: false,
        });

        store.setProgressPercent(progress.percent);
        scheduleProgressSave(progress);

        if (!store.isMountingChapter) {
          maintainChapterWindow({
            iframeDoc,
            win,
            activeIndex,
            loadedIndices: loaded,
            onUnload: (index) => {
              logger.debug("unloading chapter", { index });
              store.removeLoadedChapterIndex(index);
            },
          });
        } else {
          logger.trace("windowing skipped — isMountingChapter");
        }
      };

      const loadChapter = async (index: number, onSettled?: () => void) => {
        const inFlight = pendingChapterLoads.get(index);
        if (inFlight) {
          if (onSettled) inFlight.push(onSettled);
          return;
        }
        const callbacks = onSettled ? [onSettled] : [];
        pendingChapterLoads.set(index, callbacks);

        const store = readerStore.getState();
        logger.info("loadChapter", { index });

        // The async parse/sanitize/blob-mint work (parsedBook.loadChapter)
        // happens outside the isMountingChapter guard — that flag exists to
        // keep maintainChapterWindow from running mid-DOM-mutation, and the
        // actual DOM mutation (mountChapterSection) is still synchronous. Holding
        // the guard across an await would widen the window for a concurrent
        // jump/prefetch to observe a stuck "mounting" state for no reason.
        try {
          const chapter = await parsedBook.loadChapter(index);
          // The effect may have been cancelled (e.g. the user switched books)
          // while this parse was in flight — the iframe document has since
          // been torn down/reinitialized for a different book, so mounting
          // into it, or marking this index loaded on the (shared) store,
          // would corrupt the new book's session instead of this one's.
          if (cancelled) return;

          store.setIsMountingChapter(true);
          try {
            mountChapterSection(iframeDoc, chapter.content, index);
            logger.debug("chapter mounted", { index });
          } finally {
            store.setIsMountingChapter(false);
          }
        } catch (error) {
          if (cancelled) return;
          logger.error(`failed to load/mount chapter ${index}`, error);
          // Mount a placeholder in place of the throwing content so the
          // index is still considered loaded — otherwise the windowing
          // loop retries the same failing mount on every scroll tick.
          store.setIsMountingChapter(true);
          try {
            mountChapterSection(iframeDoc, CHAPTER_MOUNT_ERROR_HTML, index);
          } finally {
            store.setIsMountingChapter(false);
          }
        } finally {
          pendingChapterLoads.delete(index);
        }

        // No await between here and the two `cancelled` checks above (both
        // inside the try/catch), so a `cancelled` flip can't have happened
        // in between — either of those checks already returned before this
        // point, skipping the rest of the function.
        invalidateChapterSections(iframeDoc);
        store.addLoadedChapterIndex(index);
        callbacks.forEach((settled) => settled());
      };

      const maybeLoadNext = (lastIndex: number, viewport: number) => {
        const store = readerStore.getState();

        if (!chapterLoader.hasNextChapter(lastIndex, totalChapters)) {
          logger.trace("maybeLoadNext — no next chapter (end of book)", {
            lastIndex,
          });
          return;
        }

        const next = lastIndex + 1;

        if (store.loadedChapterIndices.has(next)) {
          logger.trace("maybeLoadNext — already loaded", { next });
          return;
        }

        const documentHeight = iframeDoc.body.scrollHeight;
        const distanceToBottom = documentHeight - (win.scrollY + viewport);

        if (distanceToBottom > SCROLL_PREFETCH_THRESHOLD_PX) {
          logger.trace("maybeLoadNext — not within threshold", {
            lastIndex,
            distanceToBottom,
            documentHeight,
            scrollY: win.scrollY,
          });
          return;
        }

        logger.info("maybeLoadNext — triggering load", {
          next,
          distanceToBottom,
        });
        loadChapter(next);
      };

      const maybeLoadPrevious = (firstIndex: number) => {
        const firstSection = iframeDoc.querySelector(
          `section[data-chapter="${firstIndex}"]`,
        ) as HTMLElement | null;

        if (!firstSection) {
          logger.trace("maybeLoadPrevious — no section found for firstIndex", {
            firstIndex,
          });
          return;
        }

        if (
          win.scrollY >=
          firstSection.offsetTop + SCROLL_PREFETCH_THRESHOLD_PX
        ) {
          logger.trace("maybeLoadPrevious — not within threshold", {
            firstIndex,
            scrollY: win.scrollY,
            sectionTop: firstSection.offsetTop,
          });
          return;
        }

        const prev = firstIndex - 1;
        const store = readerStore.getState();

        if (!chapterLoader.hasPreviousChapter(firstIndex)) {
          logger.trace(
            "maybeLoadPrevious — no previous chapter (start of book)",
            {
              firstIndex,
            },
          );
          return;
        }
        if (store.loadedChapterIndices.has(prev)) {
          logger.trace("maybeLoadPrevious — already loaded", { prev });
          return;
        }

        const beforeHeight = iframeDoc.body.scrollHeight;
        const beforeScroll = win.scrollY;

        logger.info("maybeLoadPrevious — triggering load", { prev });

        loadChapter(prev, () => {
          const afterHeight = iframeDoc.body.scrollHeight;
          const delta = afterHeight - beforeHeight;
          logger.debug("maybeLoadPrevious — restoring scroll position", {
            beforeHeight,
            afterHeight,
            delta,
            newScrollY: beforeScroll + delta,
          });
          win.scrollTo(0, beforeScroll + delta);
        });
      };

      const restoreInitialPosition = (
        iframeDoc: Document,
        win: Window,
        progress: ReadingProgress,
        retriesLeft = RESTORE_RETRY_MAX_ATTEMPTS,
      ) => {
        const store = readerStore.getState();
        const section = iframeDoc.querySelector(
          `section[data-chapter="${progress.chapterIndex}"]`,
        ) as HTMLElement | null;

        if (!section) {
          // The target chapter's section can legitimately not be mounted yet
          // (load plan mounting is synchronous, but this still runs a beat
          // before it in some call orderings) — retry a few frames before
          // giving up, instead of silently dropping the restore on the
          // first miss.
          if (retriesLeft > 0) {
            logger.debug(
              "restoreInitialPosition — target section not mounted yet, retrying",
              { chapterIndex: progress.chapterIndex, retriesLeft },
            );
            requestAnimationFrame(() =>
              restoreInitialPosition(iframeDoc, win, progress, retriesLeft - 1),
            );
            return;
          }

          logger.warn(
            "restoreInitialPosition — target section never mounted, giving up",
            { chapterIndex: progress.chapterIndex },
          );
          handleScroll();
          return;
        }

        // Prefer the element anchor — it survives reflow (viewport/font
        // changes between sessions) that would shift a raw scroll fraction.
        // Fall back to fraction-based math if there's no anchor (progress
        // saved before this field existed) or it fails to resolve (chapter
        // content genuinely changed, which shouldn't happen but shouldn't
        // crash the restore either).
        const anchorEl = progress.anchorPath
          ? resolveScrollAnchor(section, progress.anchorPath)
          : null;

        const sectionHeight = section.scrollHeight || section.offsetHeight || 0;
        let targetY = anchorEl
          ? win.scrollY + anchorEl.getBoundingClientRect().top
          : section.offsetTop + progress.scrollFraction * sectionHeight;
        // At a chapter's start the anchor is its first text, which can be well
        // below a title image. Going there would skip what is above it, a
        // little more on every reopening.
        if (progress.scrollFraction === 0) {
          targetY = progress.chapterIndex === 0 ? 0 : section.offsetTop;
        }

        logger.info("restoring saved reading position", {
          chapterIndex: progress.chapterIndex,
          scrollFraction: progress.scrollFraction,
          usedAnchor: !!anchorEl,
          targetY,
        });

        store.setIsJumping(true);
        win.scrollTo(0, targetY);

        // Let the jump-triggered scroll event (ignored via isJumping) settle,
        // then release the guard and run one real handleScroll to sync
        // windowing/loading state to the restored position.
        requestAnimationFrame(() => {
          store.setIsJumping(false);
          handleScroll();
        });
      };

      let ticking = false;

      const onScroll = () => {
        if (ticking) return;
        ticking = true;

        requestAnimationFrame(() => {
          handleScroll();
          ticking = false;
        });
      };

      /** Goes to a linked place in the book, and takes keyboard focus along so
       * the next Tab continues from there. */
      const followLink = async (link: HTMLElement, item: TocItem) => {
        if (item.fragmentId) {
          readerStore.getState().pushFootnoteBackPosition(
            computeReaderProgress({
              iframeDoc,
              win,
              activeIndex: readerStore.getState().currentChapterIndex,
              totalChapters,
              chapterWordOffsets,
            }),
          );
          followedLinks.current.push(link);
        }

        await jumpToTocItem(item, iframeDoc, win, parsedBook);
        if (cancelled) return;

        const target =
          (item.fragmentId && iframeDoc.getElementById(item.fragmentId)) ||
          iframeDoc.querySelector<HTMLElement>(
            `section[data-chapter="${item.chapterIndex}"]`,
          );
        if (!target) return;
        target.focus({ preventScroll: true });
        // Most targets can't take focus until told to. `tabIndex` doesn't
        // show which: it is 0 on an `<a id>` with no href, a common one.
        if (iframeDoc.activeElement !== target) {
          target.tabIndex = -1;
          target.dataset.jumpTarget = "";
          target.focus({ preventScroll: true });
        }
      };

      const onLinkClick = (e: MouseEvent) => {
        const anchor = (e.target as Element).closest("a");
        if (!anchor) {
          // Not a link — a candidate tap-to-toggle-chrome, unless it's on an
          // image (reserved for future image interaction) or the tail end of
          // a text-selection drag (selection is already committed by the
          // time 'click' fires after mouseup).
          const target = e.target as Element;
          const hasSelection = (win.getSelection()?.toString().length ?? 0) > 0;
          if (target.tagName !== "IMG" && !hasSelection) {
            onContentTap?.();
          }
          return;
        }

        const href = anchor.getAttribute("href");
        if (!href) return;

        // External link — open in parent window's new tab, never navigate iframe
        if (/^[a-z][a-z\d+\-.]*:/i.test(href)) {
          e.preventDefault();
          onExternalLink?.(href, anchor);
          return;
        }

        // Bare fragment (e.g. "#endnotes1") — the common footnote/endnote
        // pattern. No path to resolve against the spine; getElementById
        // searches the whole iframe document, so it works whether the
        // target lives in the current chapter or another mounted one.
        if (href.startsWith("#")) {
          const fragmentId = href.slice(1);
          if (!iframeDoc.getElementById(fragmentId)) return;

          e.preventDefault();

          void followLink(anchor, {
            label: "",
            href,
            chapterIndex: readerStore.getState().currentChapterIndex,
            fragmentId,
            children: [],
          });
          return;
        }

        // Internal link — resolve relative to the active chapter's own href,
        // since sibling-relative paths like "../notes/endnotes.xhtml" are
        // relative to the chapter file, not the OPF directory.
        const activeChapter =
          chapters[readerStore.getState().currentChapterIndex];
        if (!activeChapter) return;

        const chapterBasePath = activeChapter.href.includes("/")
          ? activeChapter.href.slice(0, activeChapter.href.lastIndexOf("/") + 1)
          : "";

        // Resolve the clicked href against the chapter's directory (same
        // URL trick used elsewhere in the codebase for path resolution).
        const [hrefPath, fragmentId] = href.split("#") as [
          string,
          string | undefined,
        ];

        const resolvedPath = new URL(
          hrefPath,
          `http://epub/${chapterBasePath}`,
        ).pathname.slice(1);

        // Find the spine index whose manifest href matches the resolved path
        const spineIndex = chapters.findIndex((ch) => {
          // ch.href is relative to OPF directory; resolvedPath is also relative
          // to OPF directory after the URL resolution above, so direct compare works.
          return ch.href === resolvedPath;
        });

        if (spineIndex === -1) {
          // Not in spine — let the browser handle it (no-op in sandbox)
          return;
        }

        e.preventDefault();

        // Only footnote/endnote-style links target a fragment — record where we
        // jumped from so the reader can return to it (TOC/prev-next navigation
        // has no fragment and isn't something users expect to "return" from);
        // followLink does so.
        void followLink(anchor, {
          label: "",
          href,
          chapterIndex: spineIndex,
          fragmentId,
          children: [],
        });
      };

      // PgUp/PgDn/arrow keys scroll by ~90% of the viewport (a full page would
      // hide the last line the user was reading; 10% overlap keeps context).
      // Shift+Space goes back, as in any browser. An explicit "smooth" ignores
      // the reduced-motion rule in CSS, so that is checked here.
      const onKeyDown = (e: KeyboardEvent) => {
        const forward =
          e.key === "PageDown" ||
          e.key === "ArrowDown" ||
          (e.key === " " && !e.shiftKey);
        const back =
          e.key === "PageUp" ||
          e.key === "ArrowUp" ||
          (e.key === " " && e.shiftKey);
        if (!forward && !back) return;

        e.preventDefault();
        const step = win.innerHeight * 0.9;
        const reduceMotion = window.matchMedia?.(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        win.scrollBy({
          top: forward ? step : -step,
          behavior: reduceMotion ? "auto" : "smooth",
        });
      };

      let resizeTimeoutId: ReturnType<typeof setTimeout> | undefined;

      const handleResize = () => {
        if (resizeTimeoutId) clearTimeout(resizeTimeoutId);

        // Debounced — resize fires continuously while dragging/rotating, and
        // orientation changes need a beat for the OS to settle the new
        // layout before section offsets/heights can be measured correctly.
        resizeTimeoutId = setTimeout(() => {
          const store = readerStore.getState();
          const progress = computeReaderProgress({
            iframeDoc,
            win,
            activeIndex: store.currentChapterIndex,
            totalChapters,
            chapterWordOffsets,
          });

          logger.debug("resize/orientation change — re-anchoring position", {
            chapterIndex: progress.chapterIndex,
            scrollFraction: progress.scrollFraction,
          });

          restoreInitialPosition(iframeDoc, win, progress);
        }, 150);
      };

      win.addEventListener("resize", handleResize);
      window.addEventListener("orientationchange", handleResize);

      restoreRef.current = restoreInitialPosition;

      let attempts = 0;

      const waitForInitialSections = () => {
        if (cancelled) {
          logger.debug("waitForInitialSections aborted — effect cancelled");
          return;
        }

        const store = readerStore.getState();
        const plan = chapterLoader.getLoadPlan(
          store.currentChapterIndex,
          totalChapters,
          store.loadedChapterIndices,
        );

        if (attempts === 0) {
          logger.info("initial load plan", { plan });
        }

        plan.toLoad.forEach((index) => loadChapter(index));

        const sections = getChapterSections(iframeDoc);

        if (!iframeDoc.body || sections.length === 0) {
          if (attempts === 0) {
            logger.debug("waiting for initial sections to appear in DOM", {
              hasBody: !!iframeDoc.body,
              sectionCount: sections.length,
            });
          }

          if (attempts++ < ENGINE_START_MAX_ATTEMPTS) {
            requestAnimationFrame(waitForInitialSections);
          } else {
            logger.error(
              `gave up waiting for chapter sections after ${ENGINE_START_MAX_ATTEMPTS} attempts`,
            );
          }
          return;
        }

        logger.info("initial sections ready — attaching scroll listener", {
          attempts,
          sectionCount: sections.length,
        });

        win.addEventListener("scroll", onScroll, { passive: true });
        iframeDoc.addEventListener("click", onLinkClick);
        iframeDoc.addEventListener("keydown", onKeyDown);

        if (!restoredInitialPosition && searchJump) {
          restoredInitialPosition = true;
          const section = iframeDoc.querySelector(
            `section[data-chapter="${searchJump.chapterIndex}"]`,
          ) as HTMLElement | null;

          if (section) {
            store.setIsJumping(true);
            const targetY = win.scrollY + section.getBoundingClientRect().top;
            win.scrollTo(0, targetY);
            highlightWordInSection(section, searchJump.word);

            requestAnimationFrame(() => {
              store.setIsJumping(false);
              handleScroll();
            });
          } else {
            logger.warn("searchJump — target section not mounted, skipping", {
              chapterIndex: searchJump.chapterIndex,
            });
            handleScroll();
          }
        } else if (!restoredInitialPosition && initialProgress) {
          restoredInitialPosition = true;
          restoreInitialPosition(iframeDoc, win, initialProgress);
        } else {
          handleScroll();
        }
      };

      waitForInitialSections();

      scrollCleanup = () => {
        logger.debug("removing scroll listener");
        win.removeEventListener("scroll", onScroll);
        iframeDoc.removeEventListener("click", onLinkClick);
        iframeDoc.removeEventListener("keydown", onKeyDown);
        win.removeEventListener("resize", handleResize);
        window.removeEventListener("orientationchange", handleResize);
        if (resizeTimeoutId) clearTimeout(resizeTimeoutId);
        restoreRef.current = null;
      };
    };

    const handleIframeLoad = () => {
      if (cancelled) {
        logger.debug("iframe load fired but effect already cancelled");
        return;
      }

      const iframeDoc = iframe.contentDocument;
      const win = iframe.contentWindow;

      logger.debug("iframe load event fired", {
        hasDoc: !!iframeDoc,
        hasWin: !!win,
      });

      if (!iframeDoc || !win) {
        logger.error(
          "iframe load fired but contentDocument/contentWindow missing",
        );
        return;
      }

      startEngine(iframeDoc, win);
    };

    // Attach the listener BEFORE triggering the load (srcdoc assignment
    // below), not after — otherwise a 'load' that fires before this line
    // runs would be missed entirely and the reader would hang on the
    // loading screen forever.
    iframe.addEventListener("load", handleIframeLoad);

    // Rewriting srcdoc below empties the iframe document, so nothing is
    // mounted any more. If this effect re-runs (a dep changed), the stale
    // loaded set would make the load plan decide there was nothing to mount
    // and leave the reader permanently blank.
    const { loadedChapterIndices, removeLoadedChapterIndex } =
      readerStore.getState();
    loadedChapterIndices.forEach(removeLoadedChapterIndex);

    initializeReaderDocument(
      iframe,
      [...new Set(parsedBook.stylesheets)],
      bookId,
      parsedBook.metadata.language,
    );
    logger.debug("initializeReaderDocument called, waiting for load event");

    return () => {
      logger.info("effect cleanup");
      cancelled = true;
      iframe.removeEventListener("load", handleIframeLoad);
      scrollCleanup?.();
      preferenceCleanup?.();

      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", flushPendingProgress);

      flushPendingProgress();

      // ponytail: assetMap blob URLs are baked into chapter.content and reused
      // verbatim across mount/unmount cycles, so they can only be revoked once
      // the whole book is torn down — not when a chapter slides out of the window.
      chapters.forEach((chapter) => {
        chapter.assetMap.forEach((blobUrl) => URL.revokeObjectURL(blobUrl));
      });
    };
  }, [
    iframeRef,
    parsedBook,
    chapterLoader,
    bookId,
    chapterWordOffsets,
    initialProgress,
    searchJump,
    onExternalLink,
    onScrollPosition,
    onContentTap,
    getHeaderHeight,
  ]);

  return { jumpBack };
}
