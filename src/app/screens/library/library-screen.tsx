import { ROUTES } from "@/utils/routes";
import type { FC } from "react";
import { Link, useLocation } from "react-router-dom";
import { useShallow } from "zustand/react/shallow";
import { useLibraryScreen } from "@/features/library/hooks/use-library-screen";
import { BookGrid } from "@/features/library/components/book-grid";
import {
  FilterSheet,
  type FilterSheetSection,
} from "@/features/library/components/filter-sheet";
import { SortFilterButton } from "@/features/library/components/sort-filter-button";
import { ContinueReadingBanner } from "@/features/library/components/continue-reading-banner";
import { BookCount } from "@/features/library/components/book-count";
import { LibraryFab } from "@/features/library/components/library-fab";
import { InstallBanner } from "@/features/pwa/components/install-banner";
import { shelvesStore } from "@/features/library/store/shelves-store";
import { ShelvesGrid } from "@/features/library/components/shelves/shelves-grid";
import {
  buildLibraryFilterSections,
  buildSortSection,
} from "@/features/library/utils/filter-sections";
import type {
  ShelvesSortOption,
  ShelvesViewMode,
} from "@/features/library/utils/sort-groupings";
import { MagnifyingGlassIcon, GearIcon } from "@phosphor-icons/react";
import { WordMark } from "@/assets/word-mark";
import { buttonVariants } from "@/components/ui/button";
import { PILL_BAR_CLASS, PILL_CLASS } from "@/components/pill-bar/pill-bar";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

const SHELVES_SORT_OPTIONS: { value: ShelvesSortOption; label: string }[] = [
  { value: "alphabetical", label: "A–Z" },
  { value: "createdAt", label: "Created" },
  { value: "updatedAt", label: "Updated" },
];

const VIEW_MODE_OPTIONS: { value: ShelvesViewMode; label: string }[] = [
  { value: "merged", label: "Merged" },
  { value: "grouped", label: "Grouped" },
];

export const LibraryScreen: FC = () => {
  const {
    isLoading,
    error,
    evicted,
    dismissEvicted,
    currentBook,
    nextBook,
    visibleBooks,
    counts,
    isFiltering,
    headerVisible,
    revealHeader,
    filterOpen,
    setFilterOpen,
    sortBy,
    setSortBy,
    filters,
    setFilters,
    resetFilters,
    languages,
  } = useLibraryScreen();

  const location = useLocation();
  const isShelves = location.pathname === ROUTES.LIBRARY_SHELVES;
  const screenName = isShelves ? "Shelves" : "Library";
  useDocumentTitle(screenName);

  const {
    sortBy: shelvesSortBy,
    viewMode: shelvesViewMode,
    setSortBy: setShelvesSortBy,
    setViewMode: setShelvesViewMode,
  } = shelvesStore(
    useShallow((state) => ({
      sortBy: state.sortBy,
      viewMode: state.viewMode,
      setSortBy: state.setSortBy,
      setViewMode: state.setViewMode,
    })),
  );

  const shelvesSections: FilterSheetSection[] = [
    {
      type: "chips",
      key: "sort",
      label: "Sort By",
      options: SHELVES_SORT_OPTIONS,
      value: shelvesSortBy,
      onChange: (value) => setShelvesSortBy(value as ShelvesSortOption),
    },
    {
      type: "chips",
      key: "view",
      label: "View",
      options: VIEW_MODE_OPTIONS,
      value: shelvesViewMode,
      onChange: (value) => setShelvesViewMode(value as ShelvesViewMode),
    },
  ];

  const bookSections: FilterSheetSection[] = [
    buildSortSection(sortBy, setSortBy),
    ...buildLibraryFilterSections(filters, setFilters, languages),
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* ── Header ────────────────────────────────────────────────────────── */}
      {/* Fixed + transform/opacity only (matches the reader's chrome,
          Sprint 5 Day 3) — deliberately NOT animating height/grid-rows:
          an in-flow element whose own height is driven by scroll position
          fights the browser's scroll-anchoring (which "corrects" scrollY
          when layout above the viewport changes size), and mid-transition
          heights visibly squeeze the logo/icons. Taking the header out of
          flow avoids both. `<main>` gets padding-top so content starts below
          it. */}
      <header
        onFocusCapture={revealHeader}
        className={`folio-header fixed inset-x-0 top-0 z-50 flex items-center px-5 transition-[transform,opacity] duration-300 ease-out ${
          headerVisible
            ? "translate-y-0 opacity-100"
            : "-translate-y-full opacity-0 pointer-events-none"
        }`}
      >
        <WordMark className="mr-auto h-8 w-auto shrink-0" />
        <nav className="flex items-center gap-1 text-foreground">
          <Link
            to={ROUTES.SEARCH}
            aria-label="Search"
            className={buttonVariants({ variant: "ghost", size: "icon" })}
          >
            <MagnifyingGlassIcon weight="light" className="size-5" />
          </Link>
          <SortFilterButton
            isFiltering={
              isShelves
                ? shelvesSortBy !== "alphabetical" ||
                  shelvesViewMode !== "merged"
                : isFiltering
            }
            onClick={() => setFilterOpen(true)}
          />
          <Link
            to={ROUTES.SETTINGS}
            aria-label="Settings"
            className={buttonVariants({ variant: "ghost", size: "icon" })}
          >
            <GearIcon weight="light" className="size-5" />
          </Link>
        </nav>
      </header>

      {/* ── Main ──────────────────────────────────────────────────────────── */}
      {/* Extra bottom padding keeps content clear of the fixed bottom bar;
          top padding clears the fixed header above. */}
      <main className="flex-1 pt-20 pb-36">
        <h1 className="sr-only">{screenName}</h1>
        {/* Sticks below the header while it shows, and at the top once it has
            slid away. */}
        <div
          className={`sticky z-40 bg-background px-5 pt-3 pb-5 transition-[top] duration-300 ease-out ${
            headerVisible ? "top-(--header-height)" : "top-0"
          }`}
        >
          <nav aria-label="Library sections" className={PILL_BAR_CLASS}>
            <Link
              to={ROUTES.LIBRARY}
              aria-current={isShelves ? undefined : "page"}
              className={PILL_CLASS}
            >
              Books
            </Link>
            <Link
              to={ROUTES.LIBRARY_SHELVES}
              aria-current={isShelves ? "page" : undefined}
              className={PILL_CLASS}
            >
              Shelves
            </Link>
          </nav>
        </div>

        <div className="flex flex-col gap-4 px-5">
          {isShelves ? (
            <ShelvesGrid />
          ) : (
            <>
              {!isLoading && counts.total > 0 && (
                <BookCount
                  total={counts.total}
                  finished={counts.finished}
                  visible={isFiltering ? visibleBooks.length : undefined}
                />
              )}
              <BookGrid
                isLoading={isLoading}
                isSearch={isFiltering}
                error={error}
                books={visibleBooks}
                evicted={evicted}
                onDismissEvicted={dismissEvicted}
              />
            </>
          )}
        </div>
      </main>

      {/* ── Continue Reading — fixed, fills width minus FAB ─────────────── */}
      {currentBook ? (
        currentBook.isFinished ? (
          nextBook && (
            <ContinueReadingBanner book={nextBook} label="Next book" />
          )
        ) : (
          <ContinueReadingBanner book={currentBook} />
        )
      ) : (
        // Only when there's no continue-reading banner to compete with for
        // the same bottom-of-screen slot.
        <InstallBanner />
      )}

      {/* ── FAB — fixed bottom-right ─────────────────────────────────────── */}
      <LibraryFab />

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        title={isShelves ? "Sort & View" : "Sort & Filter"}
        sections={isShelves ? shelvesSections : bookSections}
        onReset={isShelves ? undefined : resetFilters}
        showReset={!isShelves && isFiltering}
      />
    </div>
  );
};
