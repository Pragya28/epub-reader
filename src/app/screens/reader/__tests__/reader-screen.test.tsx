import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { ReaderScreen } from "../reader-screen";
import { readerStore } from "@/features/reader/store/reader-store";
import type { ParsedBook } from "@/services/epub/epub-types";

vi.mock("@/shared/logger/logger", () => ({
  logger: {
    child: vi.fn(() => ({
      debug: vi.fn(),
      info: vi.fn(),
      trace: vi.fn(),
      error: vi.fn(),
    })),
  },
}));

const loadReaderBookMock = vi.fn((_bookId: string) => Promise.resolve());
vi.mock("@/features/reader/actions/load-reader-book", () => ({
  loadReaderBook: (bookId: string) => loadReaderBookMock(bookId),
}));

vi.mock("@/features/reader/hooks/use-reader-engine", () => ({
  useReaderEngine: vi.fn(() => ({ jumpBack: vi.fn() })),
}));

const jumpToTocItemMock = vi.fn();
vi.mock("@/features/reader/actions/jump-to-toc-item", () => ({
  jumpToTocItem: (...args: unknown[]) => jumpToTocItemMock(...args),
}));

// jsdom has no layout, so nothing ever resizes.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
// Base UI's scroll area asks for these once it finds a ResizeObserver.
Element.prototype.getAnimations ??= () => [];

function renderReaderScreen(bookId = "book-1") {
  return render(
    <MemoryRouter initialEntries={[`/reader/${bookId}`]}>
      <Routes>
        <Route path="/reader/:bookId" element={<ReaderScreen />} />
      </Routes>
    </MemoryRouter>,
  );
}

const mockParsedBook: ParsedBook = {
  metadata: {
    title: "Test Book",
    author: "Test Author",
    language: "en",
    description: null,
  },
  chapters: [
    {
      id: "ch0",
      href: "text/ch0.xhtml",
      content: "<p>Chapter 0</p>",
      stylesheets: [],
      assetMap: new Map(),
    },
  ],
  toc: [],
  stylesheets: [],
  loadChapter: (index: number) =>
    Promise.resolve(mockParsedBook.chapters[index]!),
};

const mockThreeChapterBook: ParsedBook = {
  ...mockParsedBook,
  chapters: [0, 1, 2].map((i) => ({
    id: `ch${i}`,
    href: `text/ch${i}.xhtml`,
    content: `<p>Chapter ${i}</p>`,
    stylesheets: [],
    assetMap: new Map(),
  })),
  loadChapter: (index: number) =>
    Promise.resolve(mockThreeChapterBook.chapters[index]!),
};

describe("ReaderScreen", () => {
  beforeEach(() => {
    readerStore.getState().reset();
    loadReaderBookMock.mockClear();
    jumpToTocItemMock.mockClear();
  });

  it("shows a loading state while the book is loading", () => {
    readerStore.setState({ isLoading: true });

    renderReaderScreen();

    expect(screen.getByRole("status")).toHaveTextContent("Loading reader...");
  });

  it("shows the error panel with retry and back-to-library actions", async () => {
    readerStore.setState({ isLoading: false, error: "Something bad" });

    renderReaderScreen();

    expect(
      screen.getByRole("heading", { level: 1, name: "Error loading book" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Something bad");
    expect(document.title).toBe("Error loading book · Librune");

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(loadReaderBookMock).toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: "Back to library" }),
    ).toBeInTheDocument();
  });

  it("renders the book title, author, and chapter count once loaded", () => {
    readerStore.setState({
      isLoading: false,
      error: null,
      readerDocument: {
        book: {
          id: "book-1",
          title: "Test Book",
          author: "Test Author",
        } as never,
        file: new Blob(),
      },
      parsedBook: mockParsedBook,
      currentChapterIndex: 0,
    });

    renderReaderScreen();

    expect(screen.getByText("Test Book")).toBeInTheDocument();
    expect(screen.getByText("Test Author")).toBeInTheDocument();
    expect(screen.getByText("1 of 1")).toBeInTheDocument();
  });

  it("shows the progress percent as-is, not multiplied by 100", () => {
    // Regression test: the footer's Progress used a `format` prop that
    // bypassed Base UI's default value/100 normalization, so a 79.9%
    // progressPercent rendered as "7990%" instead of "79.9%".
    readerStore.setState({
      isLoading: false,
      error: null,
      readerDocument: {
        book: {
          id: "book-1",
          title: "Test Book",
          author: "Test Author",
        } as never,
        file: new Blob(),
      },
      parsedBook: mockParsedBook,
      currentChapterIndex: 0,
      progressPercent: 79.9,
    });

    renderReaderScreen();

    expect(screen.getByText("79.9%")).toBeInTheDocument();
    expect(screen.queryByText("7990%")).not.toBeInTheDocument();
  });

  it("opens the About Book sheet from the header's info button", async () => {
    readerStore.setState({
      isLoading: false,
      error: null,
      readerDocument: {
        book: {
          id: "book-1",
          title: "Test Book",
          author: "Test Author",
          description: "A book about testing.",
        } as never,
        file: new Blob(),
      },
      parsedBook: mockParsedBook,
      currentChapterIndex: 0,
    });

    const user = userEvent.setup();
    renderReaderScreen();

    await user.click(screen.getByRole("button", { name: "About this book" }));

    expect(screen.getByText("A book about testing.")).toBeInTheDocument();
  });

  it("calls loadReaderBook on mount for the given bookId", () => {
    readerStore.setState({ isLoading: true });

    renderReaderScreen("book-42");

    expect(loadReaderBookMock).toHaveBeenCalledWith("book-42");
  });

  it("falls back to a book ornament once the cover check resolves with no cover", async () => {
    readerStore.setState({ isLoading: true });

    const { container } = renderReaderScreen("book-no-cover");

    await waitFor(() => {
      expect(container.querySelector("svg")).toBeInTheDocument();
    });
  });

  describe("accessibility", () => {
    function setLoaded(parsedBook: ParsedBook, chapterIndex = 0) {
      readerStore.setState({
        isLoading: false,
        error: null,
        readerDocument: {
          book: {
            id: "book-1",
            title: "Test Book",
            author: "Test Author",
          } as never,
          file: new Blob(),
        },
        parsedBook,
        currentChapterIndex: chapterIndex,
      });
    }

    it("exposes a polite live region announcing the current chapter", () => {
      setLoaded(mockThreeChapterBook, 0);
      renderReaderScreen();

      const region = screen.getByRole("status");
      expect(region).toHaveAttribute("aria-live", "polite");
      // No TOC → position fallback.
      expect(region).toHaveTextContent("Chapter 1 of 3");
    });

    it("updates the live region text when the chapter changes", async () => {
      setLoaded(mockThreeChapterBook, 0);
      renderReaderScreen();

      readerStore.setState({ currentChapterIndex: 2 });

      expect(await screen.findByText("Chapter 3 of 3")).toBeInTheDocument();
    });

    it("prefers the TOC label over the position fallback", () => {
      const bookWithToc: ParsedBook = {
        ...mockThreeChapterBook,
        toc: [
          { label: "Prologue", href: "", chapterIndex: 0, children: [] },
          { label: "The Journey", href: "", chapterIndex: 1, children: [] },
        ],
      };
      setLoaded(bookWithToc, 1);
      renderReaderScreen();

      expect(screen.getByRole("status")).toHaveTextContent("The Journey");
    });

    it("keeps chrome controls reachable by keyboard while the chrome is hidden", () => {
      // chromeVisible starts false — the header/footer are translated
      // off-screen but must stay in the tab order (WCAG 2.4.11, see
      // ACCESSIBILITY.md; reveal-on-focus depends on this).
      setLoaded(mockThreeChapterBook, 0);
      renderReaderScreen();

      for (const name of ["Go back", "Previous chapter", "Next chapter"]) {
        expect(screen.getByRole("button", { name })).not.toHaveAttribute(
          "tabindex",
          "-1",
        );
      }
    });
  });

  describe("prev/next chapter controls", () => {
    function setLoadedAt(chapterIndex: number) {
      readerStore.setState({
        isLoading: false,
        error: null,
        readerDocument: {
          book: {
            id: "book-1",
            title: "Test Book",
            author: "Test Author",
          } as never,
          file: new Blob(),
        },
        parsedBook: mockThreeChapterBook,
        currentChapterIndex: chapterIndex,
      });
    }

    it("disables the previous button on the first chapter", () => {
      setLoadedAt(0);
      renderReaderScreen();

      expect(
        screen.getByRole("button", { name: "Previous chapter" }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Next chapter" }),
      ).not.toBeDisabled();
    });

    it("disables the next button on the last chapter", () => {
      setLoadedAt(2);
      renderReaderScreen();

      expect(
        screen.getByRole("button", { name: "Next chapter" }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Previous chapter" }),
      ).not.toBeDisabled();
    });

    it("jumps to the next chapter when clicked", async () => {
      setLoadedAt(1);
      const user = userEvent.setup();
      renderReaderScreen();

      await user.click(screen.getByRole("button", { name: "Next chapter" }));

      expect(jumpToTocItemMock).toHaveBeenCalledWith(
        expect.objectContaining({ chapterIndex: 2 }),
        expect.anything(),
        expect.anything(),
        mockThreeChapterBook,
      );
    });

    it("jumps to the previous chapter when clicked", async () => {
      setLoadedAt(1);
      const user = userEvent.setup();
      renderReaderScreen();

      await user.click(
        screen.getByRole("button", { name: "Previous chapter" }),
      );

      expect(jumpToTocItemMock).toHaveBeenCalledWith(
        expect.objectContaining({ chapterIndex: 0 }),
        expect.anything(),
        expect.anything(),
        mockThreeChapterBook,
      );
    });
  });

  describe("cross-tab sync (Sprint 8 Day 4 item 21)", () => {
    function setLoaded(progressUpdatedAt?: number) {
      readerStore.setState({
        isLoading: false,
        error: null,
        readerDocument: {
          book: {
            id: "book-1",
            title: "Test Book",
            author: "Test Author",
            progress:
              progressUpdatedAt !== undefined
                ? { updatedAt: progressUpdatedAt }
                : undefined,
          } as never,
          file: new Blob(),
        },
        parsedBook: mockParsedBook,
        currentChapterIndex: 0,
      });
    }

    // Simulates a message arriving from a genuinely different tab — posting
    // through the app's own postPresence/postProgressUpdate would carry this
    // process's own TAB_ID and get filtered out by the same-tab guard.
    function postFromOtherTab(message: object) {
      const channel = new BroadcastChannel("librune-reading-progress");
      channel.postMessage(message);
      channel.close();
    }

    it("shows the 'also open elsewhere' dialog on a presence message for the open book", async () => {
      setLoaded();
      renderReaderScreen("book-1");

      postFromOtherTab({
        type: "presence",
        bookId: "book-1",
        tabId: "other-tab",
      });

      expect(
        await screen.findByText("Also open in another tab"),
      ).toBeInTheDocument();
    });

    it("ignores a presence message for a different book", async () => {
      setLoaded();
      renderReaderScreen("book-1");

      postFromOtherTab({
        type: "presence",
        bookId: "some-other-book",
        tabId: "other-tab",
      });
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(
        screen.queryByText("Also open in another tab"),
      ).not.toBeInTheDocument();
    });

    it("shows the progress-sync dialog when another tab's save is newer", async () => {
      setLoaded(500);
      renderReaderScreen("book-1");

      postFromOtherTab({
        type: "progress",
        bookId: "book-1",
        tabId: "other-tab",
        progress: { updatedAt: 1000 },
      });

      expect(
        await screen.findByText("Progress updated in another tab"),
      ).toBeInTheDocument();
    });

    it("does not show the progress-sync dialog when the other tab's save is not newer", async () => {
      setLoaded(1000);
      renderReaderScreen("book-1");

      postFromOtherTab({
        type: "progress",
        bookId: "book-1",
        tabId: "other-tab",
        progress: { updatedAt: 500 },
      });
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(
        screen.queryByText("Progress updated in another tab"),
      ).not.toBeInTheDocument();
    });
  });
});
