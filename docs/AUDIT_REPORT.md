# Impeccable Audit Report

Generated 2026-12-25 with Impeccable 4.13.20 (detector engine 0.1.55) at commit `8a2f7ce`. Scope: Settings, Library, Search and the reader, plus conditions earlier audits left out: a second device joining sync with a real conflict, server, network and storage failures, a phone on its side, 200% text in the reader, wider text spacing, and high-contrast mode. The standard is WCAG 2.2 AA, as set in `.agents/context/ACCESSIBILITY.md`. The same session made the recent fixes, so this is not an independent review.

## Audit Health Score

| #         | Dimension                | Score     | Key Finding                                                                 |
| --------- | ------------------------ | --------- | --------------------------------------------------------------------------- |
| 1         | Accessibility            | 3         | In high-contrast mode, switches and the chosen theme don't show their state |
| 2         | Performance              | 4         | No change since the last audit's measurements, which were good              |
| 3         | Theming                  | 4         | Every measured text is at least 4.55:1, in light and dark                   |
| 4         | Responsive Design        | 3         | On a phone on its side, the reading preferences show one row at a time      |
| 5         | Implementation Integrity | 4         | No confirmed detector findings                                              |
| **Total** |                          | **18/20** | **Excellent (minor polish)**                                                |

The score matches the previous audit. Its four reader findings are fixed. What is left affects special conditions rather than everyday use.

## Implementation Integrity Verdict

**Pass.** The interface is one coherent, product-specific system, and the code matches `DESIGN.md` where it was checked.

Detector results: three advisory `design-system-font-size` findings in test fixtures, plus `cream-palette`, `overused-font` and `icon-tile-stack`. All are false positives: the palette and Plus Jakarta Sans are documented choices, and the "icon tile" is the back link.

## Executive Summary

- Audit Health Score: **18/20** (Excellent)
- Issues found: **6** (0 P0, 0 P1, 2 P2, 4 P3)
- Most important:
  1. High-contrast mode hides whether a switch is on, which theme is chosen, and some keyboard focus.
  2. Pinch zoom stays locked on the library screens, as an accepted exception.
- Next step: check on real phones. Automated checks are now finding only edge cases, so devices and a screen reader would show more than another run of this audit.

## Detailed Findings by Severity

### P2

#### [P2] High-contrast mode hides state and focus

- **Location**: `src/components/ui/switch.tsx`; `src/components/ui/checkbox.tsx`; `src/features/preferences/components/theme-selector.tsx`; `src/components/pill-bar/pill-bar.tsx`
- **Category**: Accessibility
- **Impact**: With a Windows contrast theme, browsers drop background colours and shadows, and these controls use nothing else. A switch looks the same on and off, and no theme looks chosen. The current page or search scope is marked only by bolder text. Keyboard focus shows nothing on switches, checkboxes or the theme buttons, because their focus rings are shadows and the outline is turned off. Buttons and links keep a visible focus.
- **WCAG/Standard**: 2.4.7 Focus Visible, AA, in that mode. Rated P2 because it affects only people using a contrast theme.
- **Recommendation**: Use `outline-hidden` instead of `outline-none`, which keeps an outline in this mode. Add `forced-colors:` styles that give the switch thumb and the current choice a system colour such as `Highlight`.
- **Suggested command**: `/impeccable harden`

#### [P2] Pinch zoom is locked on the library screens (accepted)

- **Location**: `src/shared/hooks/use-viewport-zoom-lock.ts`
- **Category**: Accessibility
- **Impact**: Where a browser honours the lock, Library text can be enlarged only through the device's text size setting, which not every phone browser supports.
- **WCAG/Standard**: 1.4.4 Resize Text, AA. Recorded as an exception in `ACCESSIBILITY.md`.
- **Recommendation**: Confirm the text size setting on real phones before relying on it.
- **Suggested command**: `/impeccable adapt`

### P3

#### [P3] Little room on a phone held sideways

- **Location**: `src/features/reader/components/reader-toolbar.tsx:71`; `src/app/screens/settings/settings-screen.tsx`
- **Category**: Responsive
- **Impact**: At 844x390 the reading preferences sheet is 156px tall and half of that is its title, so one setting shows at a time. It scrolls, but nothing suggests there is more. The Settings header takes 108px of the 390px and stays in place.
- **Recommendation**: On short screens, let the sheet use more of the height, and let the Settings header scroll away.
- **Suggested command**: `/impeccable adapt`

#### [P3] With large text, the reader's header covers the start of a book

- **Location**: `src/constants/reader-iframe-styles.ts`, the `body` padding
- **Category**: Responsive
- **Impact**: The book leaves 120px at the top for the header. At 200% text with a two-line title the header is 148px, so it overlaps the first 28px. Tapping the page hides the header.
- **Recommendation**: Size the top space from the header's height, as `end-space.ts` does for the footer.
- **Suggested command**: `/impeccable adapt`

#### [P3] A failed import loses keyboard focus

- **Location**: `src/components/arc-fab-group/arc-fab-group.tsx:284`
- **Category**: Accessibility
- **Impact**: The + button is disabled while a book imports, which drops focus. After a failed import a keyboard user starts again from the top of the page. The error message itself appears and is clear.
- **WCAG/Standard**: 2.4.3 Focus Order, A
- **Recommendation**: Add `focusableWhenDisabled`, as the sync and backup buttons do.
- **Suggested command**: `/impeccable harden`

#### [P3] The library draws every book at once

- **Location**: `src/components/card-grid/card-grid.tsx`
- **Category**: Performance
- **Impact**: Measured in the previous audit: with 501 books on a slowed processor, opening the library blocked the page once for about 0.7s. Scrolling stayed smooth.
- **Recommendation**: Nothing now. If the library reaches several hundred books, try `content-visibility: auto` on the cards.
- **Suggested command**: `/impeccable optimize`

## Patterns & Systemic Issues

- **State is shown through background colour alone.** That works in light and dark, where it is tested, but not when the browser takes colours over.

## Positive Findings

- **Joining from a second device** worked from start to finish: a wrong key was explained, a real difference in reading position was put to the user, and both devices then showed as synced.
- **Failures** are explained in plain words, and focus stays on the button that was pressed: server error, no connection, and not enough storage. An invalid book file is explained too.
- **Text contrast** was at least 4.55:1 in all 47 measured screen states. Every control and group has a name.
- **Wider text spacing and 200% text** cut off nothing and caused no sideways scrolling.
- **The reader fixes held**: links are underlined, the Back button and the last line stay clear of the footer, and focus follows links.

## Coverage Limits

Rendered in Chromium. The main screens were measured in light and dark at 1280x800 and 390x844, and in chosen Dark on a light device at 390x844. High-contrast mode was Chromium's simulation in its light form, checked on Settings and Library. Performance was not measured again; nothing that affects it has changed.

Two browser profiles on one computer stood in for two devices, using the development server's sync backend.

Not covered:

- Screen readers, and physical devices, including the text size setting and pinch zoom on real phones.
- Safari and Firefox. Their test browsers aren't installed here.
- Sync against the production server.

## Recommended Actions

1. **[P2] `/impeccable adapt`**: Confirm text scaling on real phones, then review the zoom exception.
2. **[P2] `/impeccable harden`**: Show state and focus in high-contrast mode, and keep focus after a failed import.
3. **[P3] `/impeccable adapt`**: Give sheets and headers more sensible sizes on short screens and with large text.
4. **`/impeccable polish`**: Final pass once those are done.
