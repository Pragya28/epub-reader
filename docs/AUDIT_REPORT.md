# Impeccable Audit Report

Generated 2026-12-25 with Impeccable 4.13.20 (detector engine 0.1.55), at the end of the fixes in `docs/tasks/feature-phase-1/SPRINT-4-AUDIT-FIXES-TASKS.md`. Scope: Settings (appearance and reading controls, sync section, sync forms and dialogs, backup export form, passphrase dialog), Library, Search and the reader. The standard is WCAG 2.2 AA, as set in `.agents/context/ACCESSIBILITY.md`. The fixes and this audit were done in the same session, so it is not an independent review.

## Audit Health Score

| #         | Dimension                | Score     | Key Finding                                                             |
| --------- | ------------------------ | --------- | ----------------------------------------------------------------------- |
| 1         | Accessibility            | 3         | Pinch zoom stays locked on the library screens, as a recorded exception |
| 2         | Performance              | 3         | Fonts are self-hosted; load time and frame rate were not measured       |
| 3         | Theming                  | 4         | Every measured text is at least 4.55:1, in each theme                   |
| 4         | Responsive Design        | 3         | Changing the font size while reading loses the reader's place           |
| 5         | Implementation Integrity | 4         | No confirmed detector findings                                          |
| **Total** |                          | **17/20** | **Good (address weak dimensions)**                                      |

## Implementation Integrity Verdict

**Pass.** The code does what `DESIGN.md` describes: the reading column is capped, steppers have their borders, and typeface previews show the real typefaces.

Detector results: three advisory `design-system-font-size` findings in test fixtures, and `cream-palette`, `overused-font` and `icon-tile-stack`. All are false positives: the palette and Plus Jakarta Sans are documented choices, and the "icon tile" is the back link. `low-contrast` no longer appears.

## Executive Summary

- Audit Health Score: **17/20** (Good)
- Issues found: **4** (0 P0, 0 P1, 2 P2, 2 P3)
- Most important:
  1. Pinch zoom is locked on the library screens. This is a deliberate exception.
  2. Changing the font size while reading moves the page to different text.
- Next step: check the text size setting on real phones, since the zoom exception depends on it.

## Detailed Findings by Severity

### P2

#### [P2] Pinch zoom is locked on the library screens (accepted)

- **Location**: `src/shared/hooks/use-viewport-zoom-lock.ts`
- **Category**: Accessibility
- **Impact**: Where a browser honours the lock, Library text can be enlarged only through the device's text size setting. Recent Android Chrome and Apple devices are supported in code; other phone browsers have no way to enlarge it.
- **WCAG/Standard**: 1.4.4 Resize Text, AA. Recorded as an exception in `ACCESSIBILITY.md`.
- **Recommendation**: Keep the exception only if the text size setting is confirmed on real phones.
- **Suggested command**: `/impeccable adapt`

#### [P2] Changing the font size while reading loses the place

- **Location**: `src/features/reader/engine/renderer/iframe-renderer.ts` (`applyReaderPreferences`)
- **Category**: Responsive
- **Impact**: The scroll position stays the same while the text above it grows, so the page shows an earlier passage. Two steps up from 100% moved the test book back into the previous chapter. The code before the audit fixes does the same.
- **Recommendation**: Record the paragraph at the top before applying a setting and scroll back to it afterwards. `restoreInitialPosition` already does this when the window is resized.
- **Suggested command**: `/impeccable harden`

### P3

#### [P3] Stepper groups have no name

- **Location**: `src/components/ui/stepper-row.tsx`
- **Category**: Accessibility
- **Impact**: Base UI wraps each stepper in a group that has no name. The buttons and the value are each named, so nothing is ambiguous.
- **Recommendation**: Point the group's `aria-labelledby` at the visible label.
- **Suggested command**: `/impeccable harden`

#### [P3] Most buttons are smaller than the touch guideline

- **Location**: `src/components/ui/button.tsx`
- **Category**: Responsive
- **Impact**: Buttons are mostly 28 to 32px. That passes the 24px AA minimum but is below the 44px guideline for touch.
- **Recommendation**: Extend the hit area of the icon buttons used on phones, as `switch.tsx` does.
- **Suggested command**: `/impeccable adapt`

## Patterns & Systemic Issues

- **Reader layout and scroll position affect each other.** A column width set in `ch` changed when the book font arrived and made reopened books land in the wrong place. `reading-position.spec.ts` now guards that case; the font size setting has the same kind of fault.

## Positive Findings

- **Text contrast** is at least 4.55:1 on every screen measured, including empty states. The lowest is the highlighted search match.
- **Keyboard focus** is never covered by the Settings header, at 100% or 200% text, and is kept when the typeface list opens or a stepper reaches its limit.
- **The add menu** opens onto its first action and closes with Escape.
- **Search** announces every state from one live region.
- **Themes** agree everywhere: toasts, the chapter ornament, native controls and the browser's bars follow an explicit choice, and System dark matches chosen dark.
- **Larger text** at 200% and 390px wide caused no sideways scrolling in Library, Search, Settings or the reader.
- **Reading lines** are about 72 characters at 1280px.
- **Fonts** all load offline from the built app.

## Coverage Limits

Rendered in Chromium against the dev server. Library, the filter sheet, Shelves, Settings with its forms open, Search, the reader and its preferences sheet were measured in light and dark at 1280x800 and 390x844, and in chosen Dark on a light device at 390x844. The offline check ran against the production build.

Contrast was not measured over images or on disabled controls. Finished book titles were not on screen; they use the muted text colour, which the token test covers.

Not covered:

- The text size setting on a real Android phone, iPhone or iPad. Larger text was simulated by changing the page's root size.
- Screen readers, Safari, Firefox and physical devices.
- Touch gestures, including pinch on each screen and the add menu's long press.
- Author, series and collection screens beyond their headings and titles, and the reader's smaller dialogs.
- Load time and frame rate. The largest script is about 229 kB gzipped, within the 310 kB budget.

## Recommended Actions

1. **[P2] `/impeccable harden`**: Keep the reader's place when the font size, line height or margins change, and name the stepper groups.
2. **[P2] `/impeccable adapt`**: Confirm text scaling on real phones, then review the zoom exception and touch targets.
3. **`/impeccable polish`**: Final pass once those are done.
