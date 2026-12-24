// Shared look for a row of pills where one is current: the Library's Books and
// Shelves links, and Search's scope buttons. The current one is marked by
// `aria-current="page"` or `aria-pressed`, which also drives its styling.
export const PILL_BAR_CLASS =
  "flex w-full items-center justify-center gap-1 rounded-xl bg-tab-strip p-1";

export const PILL_CLASS = [
  "relative inline-flex min-h-11 flex-1 items-center justify-center rounded-lg border border-transparent px-1.5 py-0.5 text-center text-ui-sm font-medium text-foreground/75 transition-all outline-none hover:text-foreground dark:text-muted-foreground dark:hover:text-foreground",
  "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring",
  "after:absolute after:inset-x-4 after:bottom-1 after:h-0.5 after:bg-selected after:opacity-0 after:transition-opacity",
  "aria-[current=page]:bg-background aria-[current=page]:font-semibold aria-[current=page]:shadow-sm aria-[current=page]:after:opacity-100 dark:aria-[current=page]:border-input dark:aria-[current=page]:bg-input/30 dark:aria-[current=page]:text-foreground",
  "aria-pressed:bg-background aria-pressed:font-semibold aria-pressed:shadow-sm aria-pressed:after:opacity-100 dark:aria-pressed:border-input dark:aria-pressed:bg-input/30 dark:aria-pressed:text-foreground",
].join(" ");
