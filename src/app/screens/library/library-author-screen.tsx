import type { FC } from "react";
import { Link } from "react-router-dom";
import { CaretLeftIcon } from "@phosphor-icons/react";

import { ROUTES } from "@/utils/routes";
import { buttonVariants } from "@/components/ui/button";
import { BookCount } from "@/features/library/components/book-count";
import { BookGrid } from "@/features/library/components/book-grid";
import { FilterSheet } from "@/features/library/components/filter-sheet";
import { SortFilterButton } from "@/features/library/components/sort-filter-button";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";
import { useAuthorScreen } from "@/features/library/hooks/use-author-screen";
import {
  buildLibraryFilterSections,
  buildSortSection,
} from "@/features/library/utils/filter-sections";

export const LibraryAuthorScreen: FC = () => {
  const {
    author,
    isLoading,
    error,
    books,
    counts,
    isFiltering,
    filterOpen,
    setFilterOpen,
    sortBy,
    setSortBy,
    filters,
    setFilters,
    resetFilters,
    languages,
  } = useAuthorScreen();

  useDocumentTitle(author);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="folio-header sticky top-0 z-50 flex items-center gap-1 px-5 pointer-coarse:gap-3">
        <Link
          to={ROUTES.LIBRARY}
          aria-label="Back to library"
          className={buttonVariants({ variant: "ghost", size: "icon" })}
        >
          <CaretLeftIcon weight="light" className="size-6" />
        </Link>
        <h1 className="section-title font-semibold text-foreground mr-auto truncate">
          {author}
        </h1>
        <SortFilterButton
          isFiltering={isFiltering}
          onClick={() => setFilterOpen(true)}
        />
      </header>

      <main className="flex flex-1 flex-col gap-4 px-4 pt-5 pb-10">
        {!isLoading && counts.total > 0 && (
          <BookCount total={counts.total} finished={counts.finished} />
        )}
        <BookGrid
          isLoading={isLoading}
          isSearch={isFiltering}
          error={error}
          books={books}
          hideMoreByAuthor
        />
      </main>

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        title="Sort & Filter"
        sections={[
          buildSortSection(sortBy, setSortBy),
          ...buildLibraryFilterSections(filters, setFilters, languages),
        ]}
        onReset={resetFilters}
        showReset={isFiltering}
      />
    </div>
  );
};
