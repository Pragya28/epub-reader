import type { FC, ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { CaretLeftIcon } from "@phosphor-icons/react";

import { ROUTES } from "@/utils/routes";
import { buttonVariants } from "@/components/ui/button";
import { BookCount } from "@/features/library/components/book-count";
import { BookGrid } from "@/features/library/components/book-grid";
import {
  FilterSheet,
  type FilterSheetSection,
} from "@/features/library/components/filter-sheet";
import { SortFilterButton } from "@/features/library/components/sort-filter-button";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";
import type { BookCounts } from "../utils/count-books";
import type { BookWithProgress } from "../types/library.types";

interface GroupingDetailScreenProps {
  groupingName: string | null;
  redirectToShelves: boolean;
  isLoading: boolean;
  error: string | null;
  books: BookWithProgress[];
  /** Books in the grouping before filters; undefined hides the count. */
  counts?: BookCounts;
  isFiltering: boolean;
  filterOpen: boolean;
  setFilterOpen: (open: boolean) => void;
  filterSections: FilterSheetSection[];
  onReset?: () => void;
  /** "⋮" rename/delete menu on the collection screen; absent on series,
   * which is read-only. */
  headerEnd?: ReactNode;
  hideMoreByAuthor?: boolean;
  onRemoveFromCollection?: (bookId: string) => void;
  emptyTitle?: string;
  emptyDescription?: string;
}

/**
 * Header + book grid + filter sheet shell shared by the series and
 * collection detail screens — identical layout, differing only in the
 * filter sections passed in and an optional header-end slot (the
 * collection screen's rename/delete menu).
 */
export const GroupingDetailScreen: FC<GroupingDetailScreenProps> = ({
  groupingName,
  redirectToShelves,
  isLoading,
  error,
  books,
  counts,
  isFiltering,
  filterOpen,
  setFilterOpen,
  filterSections,
  onReset,
  headerEnd,
  hideMoreByAuthor,
  onRemoveFromCollection,
  emptyTitle,
  emptyDescription,
}) => {
  useDocumentTitle(groupingName);

  if (redirectToShelves) {
    return <Navigate to={ROUTES.LIBRARY_SHELVES} replace />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="folio-header sticky top-0 z-50 flex items-center gap-1 px-5 pointer-coarse:gap-3">
        <Link
          to={ROUTES.LIBRARY_SHELVES}
          aria-label="Back to library"
          className={buttonVariants({ variant: "ghost", size: "icon" })}
        >
          <CaretLeftIcon weight="light" className="size-6" />
        </Link>
        <h1 className="section-title font-semibold text-foreground mr-auto truncate">
          {groupingName}
        </h1>
        <SortFilterButton
          isFiltering={isFiltering}
          onClick={() => setFilterOpen(true)}
        />
        {headerEnd}
      </header>

      <main className="flex flex-1 flex-col gap-4 px-4 pt-5 pb-10">
        {!isLoading && counts && counts.total > 0 && (
          <BookCount total={counts.total} finished={counts.finished} />
        )}
        <BookGrid
          isLoading={isLoading}
          isSearch={isFiltering}
          error={error}
          books={books}
          hideMoreByAuthor={hideMoreByAuthor}
          onRemoveFromCollection={onRemoveFromCollection}
          emptyTitle={emptyTitle}
          emptyDescription={emptyDescription}
        />
      </main>

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        title="Filter"
        sections={filterSections}
        onReset={onReset}
        showReset={isFiltering}
      />
    </div>
  );
};
