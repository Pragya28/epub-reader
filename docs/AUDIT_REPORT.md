# Impeccable Audit Report

Generated 2026-12-25 with Impeccable 4.13.20 (detector engine 0.1.55) at commit `1633118`. Scope: Settings, Library, Search, the reader, and the screens, sheets and dialogs earlier audits left out: author, series and collection screens, the book menu, About, Add to Collection, the delete dialog, toasts, the install banner, and the reader's error screen. The standard is WCAG 2.2 AA, as set in `.agents/context/ACCESSIBILITY.md`. The same session made the recent fixes, so this is not an independent review.

## Audit Health Score

| #         | Dimension                | Score     | Key Finding                                                                     |
| --------- | ------------------------ | --------- | ------------------------------------------------------------------------------- |
| 1         | Accessibility            | 3         | Error toasts are 4.35:1 in light, just under the minimum                        |
| 2         | Performance              | 4         | The library appears in about 1.8s on a slow phone profile, with no layout shift |
| 3         | Theming                  | 3         | The error toast uses the toast library's own colour, outside the tested tokens  |
| 4         | Responsive Design        | 3         | On phones the + button completely covers the install banner's close button      |
| 5         | Implementation Integrity | 4         | No confirmed detector findings                                                  |
| **Total** |                          | **17/20** | **Good (address weak dimensions)**                                              |

The score matches the previous audit, but the findings differ. The reader, stepper and touch size findings are closed. The new ones were all there before, in areas not checked until now.

## Implementation Integrity Verdict

**Pass.** The interface is one coherent, product-specific system, and the newly covered screens use the same components and tokens as the rest.

Detector results: three advisory `design-system-font-size` findings in test fixtures, plus `cream-palette`, `overused-font` and `icon-tile-stack`. All are false positives: the palette and Plus Jakarta Sans are documented choices, and the "icon tile" is the back link.

## Executive Summary

- Audit Health Score: **17/20** (Good)
- Issues found: **8** (0 P0, 2 P1, 3 P2, 3 P3)
- Most important:
  1. The install banner can't be closed by touch or mouse.
  2. Error toasts fall just below the contrast minimum in light.
  3. Page keys in the reader animate even when the device asks for reduced motion.
  4. The reader's loading and error screens are silent to screen readers.
- Next step: fix the two P1s. Both are small.

## Detailed Findings by Severity

### P1

#### [P1] The install banner can't be closed

- **Location**: `src/features/pwa/components/install-banner.tsx:44`
- **Category**: Responsive
- **Impact**: The banner spans the full width and the + button sits on top of its right end. The close button was covered completely, so a tap opens the add menu instead. The banner then stays over the bottom of the library until the app is installed. It appears on iPhones and wherever the browser offers installation, after the first import. A keyboard can still reach the button.
- **Recommendation**: End the banner before the + button, as `ContinueReadingBanner` does with `right-[60px]`.
- **Suggested command**: `/impeccable layout`

#### [P1] Error toasts fall below the contrast minimum in light

- **Location**: `src/index.css`, the `.toaster` rules
- **Category**: Theming
- **Impact**: Error messages are 4.35:1. The colour comes from Sonner, so `token-contrast.test.ts` doesn't see it. Success toasts had the same problem and were given a darker colour; errors were missed. Dark is 9.34:1.
- **WCAG/Standard**: 1.4.3 Contrast (Minimum), AA, 4.5:1
- **Recommendation**: Set a darker `--error-text` beside `--success-text`.
- **Suggested command**: `/impeccable colorize`

### P2

#### [P2] Page keys ignore reduced motion

- **Location**: `src/features/reader/hooks/use-reader-engine.ts`, `onKeyDown`
- **Category**: Accessibility
- **Impact**: Page Down, Page Up, the arrows and Space slide the text by most of a screen. With reduced motion on, the slide still ran for over 350ms. The global rule in `index.css` can't stop it, because the script asks for smooth scrolling directly.
- **WCAG/Standard**: The project's motion rule in `ACCESSIBILITY.md` (2.3.3)
- **Recommendation**: Use `behavior: "auto"` when `prefers-reduced-motion: reduce` matches.
- **Suggested command**: `/impeccable animate`

#### [P2] The reader's loading and error screens are not announced

- **Location**: `src/app/screens/reader/reader-screen.tsx:99` and `:104`
- **Category**: Accessibility
- **Impact**: "Loading reader..." and "Error loading book" are plain text with no live region, heading or landmark, and the page title is only "Librune". A screen reader user who opens a missing book hears nothing.
- **WCAG/Standard**: 4.1.3 Status Messages, AA. Rated P2 because both are full screens that can be explored, and the error offers a way out.
- **Recommendation**: Add `role="status"` to the loading text and `role="alert"` to the error, and make the error title an `h1` inside `main`.
- **Suggested command**: `/impeccable harden`

#### [P2] Pinch zoom is locked on the library screens (accepted)

- **Location**: `src/shared/hooks/use-viewport-zoom-lock.ts`
- **Category**: Accessibility
- **Impact**: Where a browser honours the lock, Library text can be enlarged only through the device's text size setting, which not every phone browser supports.
- **WCAG/Standard**: 1.4.4 Resize Text, AA. Recorded as an exception in `ACCESSIBILITY.md`.
- **Recommendation**: Confirm the text size setting on real phones before relying on it.
- **Suggested command**: `/impeccable adapt`

### P3

#### [P3] Shift+Space scrolls forward in the reader

- **Location**: `src/features/reader/hooks/use-reader-engine.ts`, `onKeyDown`
- **Category**: Accessibility
- **Impact**: Browsers use Shift+Space to go back a page. Here it goes forward, like Space.
- **Recommendation**: Check `e.shiftKey` for Space.
- **Suggested command**: `/impeccable harden`

#### [P3] The toast action button is small for touch

- **Location**: `src/components/toast/toaster.tsx`
- **Category**: Responsive
- **Impact**: "Reload", shown when a new version is ready, is 24px tall. That meets the AA minimum but misses the 44px touch area the app's own buttons have.
- **Recommendation**: Add `touch-target relative` to the action button's classes.
- **Suggested command**: `/impeccable adapt`

#### [P3] Unused swipe handling

- **Location**: `src/features/reader/hooks/use-reader-engine.ts`, `onSwipeChapter`
- **Category**: Implementation Integrity
- **Impact**: The reader tracks swipes, but nothing uses the result. Leaving swipe out was a decision in Sprint 3; the code for it stayed.
- **Recommendation**: Remove the prop and its two touch listeners.
- **Suggested command**: `/impeccable distill`

## Patterns & Systemic Issues

- **Colours from packages escape the contrast test.** This is the second one found in Sonner. Checking its light and dark text colours in the test would catch the next.
- **Fixed elements at the bottom are placed separately.** The + button, the install banner and the continue reading banner each set their own position, and one pair overlaps.

## Positive Findings

- **Text contrast** was at least 4.55:1 in all 61 measured screen states, toasts aside.
- **Nothing scrolled sideways**, and every control and group measured has a name.
- **Focus** returned to the book's menu button after closing About and cancelling a delete.
- **The reader** keeps its place when a setting changes and when a book is reopened. Wide code blocks scroll by touch.
- **Touch areas** of the app's own buttons are at least 44px on touch screens, without overlapping.
- **Loading** on a slow phone profile showed the library in about 1.8s and Settings in 2.4s. The longest task was 82ms, and nothing was requested from another server.

## Coverage Limits

Rendered in Chromium. The main screens were measured in light and dark at 1280x800 and 390x844, and in chosen Dark on a light device at 390x844. The newly covered screens were measured in light at 1280x800 and dark at 390x844. Contrast was not measured over images or on disabled controls.

Load times are from the production build with a simulated Pixel 7: 4x slower processor, 1.6 Mbps, 150ms delay, no service worker, an empty library, two runs each. Touch was simulated, not tried on a device.

Not covered:

- Screen readers, Safari, Firefox and physical devices, including the text size setting and pinch zoom on real phones.
- The continue-elsewhere and progress dialogs, footnotes, external links and "Next book" in the reader.
- The sync forms and dialogs, the backup form and the passphrase dialog in detail. The 2026-12-24 audit tested them; since then only shared parts they use have changed.
- Frame rate while scrolling a book, and a large library.

## Recommended Actions

1. **[P1] `/impeccable layout`**: End the install banner before the + button.
2. **[P1] `/impeccable colorize`**: Darken the error toast text in light and add toast colours to the contrast test.
3. **[P2] `/impeccable animate`**: Respect reduced motion for page keys.
4. **[P2] `/impeccable harden`**: Announce the reader's loading and error screens, and fix Shift+Space.
5. **[P2] `/impeccable adapt`**: Confirm text scaling on real phones, and enlarge the toast action.
6. **[P3] `/impeccable distill`**: Remove the unused swipe code.
7. **`/impeccable polish`**: Final pass once those are done.
