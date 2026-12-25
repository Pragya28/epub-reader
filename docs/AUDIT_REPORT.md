# Impeccable Audit Report

Generated 2026-12-25 with Impeccable 4.13.20 (detector engine 0.1.55) at commit `63ed79a`. Scope: Settings with its sync and backup forms and dialogs, Library, Search and the reader, plus areas earlier audits left out: links inside books, the external link and "open in another tab" dialogs, "Next book", scrolling speed and a large library. The standard is WCAG 2.2 AA, as set in `.agents/context/ACCESSIBILITY.md`. The same session made the recent fixes, so this is not an independent review.

## Audit Health Score

| #         | Dimension                | Score     | Key Finding                                                                |
| --------- | ------------------------ | --------- | -------------------------------------------------------------------------- |
| 1         | Accessibility            | 3         | Links inside some books look exactly like the text around them             |
| 2         | Performance              | 4         | Book and library scrolling held 60 frames a second on a slowed processor   |
| 3         | Theming                  | 4         | Every measured text is at least 4.55:1, in each theme                      |
| 4         | Responsive Design        | 3         | The reader's footer covers the Back button and the last line of some books |
| 5         | Implementation Integrity | 4         | No confirmed detector findings                                             |
| **Total** |                          | **18/20** | **Excellent (minor polish)**                                               |

The previous audit scored 17/20. Its findings are fixed, apart from the accepted zoom lock. The new ones were there before, in parts of the reader not checked until now.

## Implementation Integrity Verdict

**Pass.** The interface is one coherent, product-specific system, and the code matches `DESIGN.md` where it was checked.

Detector results: three advisory `design-system-font-size` findings in test fixtures, plus `cream-palette`, `overused-font` and `icon-tile-stack`. All are false positives: the palette and Plus Jakarta Sans are documented choices, and the "icon tile" is the back link.

## Executive Summary

- Audit Health Score: **18/20** (Excellent)
- Issues found: **6** (0 P0, 0 P1, 5 P2, 1 P3)
- Most important:
  1. Links and note markers can't be told apart from normal text in books that don't underline them.
  2. The reader's footer covers the Back button after following a note.
  3. At the end of a series book, the footer covers the last line.
  4. Following links in the reader loses keyboard focus.
- Next step: fix the four open P2s, all in the reader.

## Detailed Findings by Severity

### P2

#### [P2] Links inside some books look like normal text

- **Location**: `src/constants/reader-iframe-styles.ts:199`
- **Category**: Accessibility
- **Impact**: The reader forces one text colour on everything, for the sake of dark mode. A book that marks links by colour alone then shows no links at all. In two of the four books checked, both from Project Gutenberg, no link could be seen, which includes 140 links in the mounted part of Moby Dick. Readers can't find notes, and a tap can jump to another chapter without warning.
- **WCAG/Standard**: No criterion applies directly, but the reader removes a cue the book provided.
- **Recommendation**: Underline `a[href]` in the reader's base style with `!important`, leaving out links that contain only an image.
- **Suggested command**: `/impeccable typeset`

#### [P2] The footer covers the Back button

- **Location**: `src/app/screens/reader/reader-screen.tsx:191`
- **Category**: Responsive
- **Impact**: After following a note, a Back button appears 16px from the bottom. Tapping the page brings up the footer, which sits on top of it. The one control for returning disappears when the reader looks for controls. Another tap hides the footer again.
- **Recommendation**: Place the button above the footer while the footer shows.
- **Suggested command**: `/impeccable layout`

#### [P2] The last line of a series book is covered

- **Location**: `src/constants/reader-iframe-styles.ts:179`; footer in `src/app/screens/reader/reader-screen.tsx`
- **Category**: Responsive
- **Impact**: At the end of a book with a next one in its series, the footer stays up and grows to hold "Next book". The page leaves 120px for it, which is about 20px too little, at 390px and at 1280px wide. Scrolling further doesn't help.
- **Recommendation**: Add bottom space equal to the footer's height while "Next book" shows.
- **Suggested command**: `/impeccable layout`

#### [P2] Following links in the reader loses keyboard focus

- **Location**: `src/features/reader/hooks/use-reader-screen.ts`; `src/features/reader/hooks/use-reader-engine.ts`, `jumpBack` and `onLinkClick`
- **Category**: Accessibility
- **Impact**: Closing the external link dialog puts focus at the start of the book page instead of on the link. Pressing Back removes the button that had focus, so focus falls to the page as a whole. Following a note scrolls to it but leaves focus on the link in the old place.
- **WCAG/Standard**: 2.4.3 Focus Order, A. Rated P2 because the text itself stays in the right place and Page Up and Page Down still work once the book has focus.
- **Recommendation**: Return focus to the link after the dialog and after Back, and move it to the target when a note is followed.
- **Suggested command**: `/impeccable harden`

#### [P2] Pinch zoom is locked on the library screens (accepted)

- **Location**: `src/shared/hooks/use-viewport-zoom-lock.ts`
- **Category**: Accessibility
- **Impact**: Where a browser honours the lock, Library text can be enlarged only through the device's text size setting, which not every phone browser supports.
- **WCAG/Standard**: 1.4.4 Resize Text, AA. Recorded as an exception in `ACCESSIBILITY.md`.
- **Recommendation**: Confirm the text size setting on real phones before relying on it.
- **Suggested command**: `/impeccable adapt`

### P3

#### [P3] The library draws every book at once

- **Location**: `src/components/card-grid/card-grid.tsx`
- **Category**: Performance
- **Impact**: With 501 books on a processor slowed four times, opening the library blocked the page once for about 0.7s and changing the sort took about 0.4s. Scrolling stayed smooth. At a few dozen books none of this is noticeable.
- **Recommendation**: Nothing now. If the library reaches several hundred books, try `content-visibility: auto` on the cards first.
- **Suggested command**: `/impeccable optimize`

## Patterns & Systemic Issues

- **The reader's footer changes height, and nothing around it knows.** The Back button and the end of the page each assume a fixed layout, and both end up covered.
- **Focus and scrolling are handled separately in the reader.** Jumps move the page but not the keyboard position.

## Positive Findings

- **Text contrast** was at least 4.55:1 in all 65 measured screen states. Every control and group has a name, and nothing scrolled sideways.
- **Speed** is good: a 501-book library appeared in about 1.1s on the slowed processor, and no frame took longer than 18ms while scrolling it or a book.
- **Dialogs** in the reader open with focus on a safe choice and close with Escape.
- **Sync and backup forms** passed in every state checked, with errors shown beside their fields.
- **Fixes from the last audit held**: the install banner closes, error toasts are 5.76:1 in light, and page keys respect reduced motion.

## Coverage Limits

Rendered in Chromium. The main screens were measured in light and dark at 1280x800 and 390x844, and in chosen Dark on a light device at 390x844. The reader's dialogs were measured in light at 1280x800 and dark at 390x844, and the forms in light at 390x844 and dark at 1280x800. The first sync setup ran in light only, and the conflict dialog used made-up data. Contrast was not measured over images or on disabled controls.

Scrolling was driven by script on the production build with a simulated Pixel 7 and a 4x slower processor. The 501 books were copies of one book.

Not covered:

- Screen readers, Safari, Firefox and physical devices, including the text size setting and pinch zoom on real phones.
- The "progress updated in another tab" dialog.
- Joining sync from a second device, and storage-full and server-error states.

## Recommended Actions

1. **[P2] `/impeccable typeset`**: Make links visible in every book.
2. **[P2] `/impeccable layout`**: Keep the Back button and the last line clear of the reader's footer.
3. **[P2] `/impeccable harden`**: Keep keyboard focus when following links in the reader.
4. **[P2] `/impeccable adapt`**: Confirm text scaling on real phones.
5. **`/impeccable polish`**: Final pass once those are done.
