// Room above and below the book for the reader's header and footer, beyond the
// 120px in reader-iframe-styles.ts.
const START_SPACE = "--reader-start-space";
const END_SPACE = "--reader-end-space";

/**
 * Leaves room below the book for a footer that stays up at its end. The space
 * only grows, and a page at its end stays there: otherwise the added space
 * would mean the reader is no longer at the end, which hides the footer again.
 */
export function reserveEndSpace(win: Window, px: number): void {
  const root = win.document.documentElement;
  const reserved = parseFloat(root.style.getPropertyValue(END_SPACE)) || 0;
  if (px <= reserved) return;

  const fromEnd = root.scrollHeight - win.innerHeight - win.scrollY;
  root.style.setProperty(END_SPACE, `${px}px`);
  if (fromEnd < 5) win.scrollTo(0, root.scrollHeight);
}

/** Leaves room above the book for the header. Call before any chapter is
 * mounted, since it moves the text. */
export function reserveStartSpace(win: Window, px: number): void {
  win.document.documentElement.style.setProperty(START_SPACE, `${px}px`);
}
