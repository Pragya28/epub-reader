# Impeccable Audit Report

Generated 2026-12-24 with Impeccable 4.13.20 (detector engine 0.1.55) at commit `9a9c28d`. Scope: Settings (appearance and reading controls, sync section, sync forms and dialogs, backup export form, passphrase dialog), Library, Search and the reader. The standard is WCAG 2.2 AA, as set in `.agents/context/ACCESSIBILITY.md`.

## Audit Health Score

| #         | Dimension                | Score     | Key Finding                                                                             |
| --------- | ------------------------ | --------- | --------------------------------------------------------------------------------------- |
| 1         | Accessibility            | 2         | Keyboard focus hides behind the Settings header; search result counts are not announced |
| 2         | Performance              | 3         | App fonts load from Google through a render-blocking stylesheet                         |
| 3         | Theming                  | 3         | Toasts and the reader ornament ignore an explicit theme choice                          |
| 4         | Responsive Design        | 2         | Reader lines run to about 169 characters on desktop; zoom is locked outside the reader  |
| 5         | Implementation Integrity | 3         | The documented 68ch reading column exists in CSS but is not applied                     |
| **Total** |                          | **13/20** | **Acceptable (significant work needed)**                                                |

## Implementation Integrity Verdict

**Pass, with drift.** The app expresses one product-specific system: parchment tokens, Cinzel titles, a shared form field, and one component behind both code dialogs. The drift is in places where the code no longer does what `DESIGN.md` says: the reading column, stepper borders and typeface previews.

Detector results, kept separate from the findings made by inspection:

| Scan                                                        | Result                                              | Assessment                                                                                                      |
| ----------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Source (`src`, `index.html`)                                | 3 advisory `design-system-font-size`                | False positives: 18px in test fixtures                                                                          |
| Rendered Library, Settings and Search, 1280x800 and 390x844 | `low-contrast` on all three screens                 | Confirmed, see "Faded text"                                                                                     |
| Same                                                        | `cream-palette`, `overused-font`, `icon-tile-stack` | False positives: the palette and Plus Jakarta Sans are documented choices, and the "icon tile" is the back link |

## Executive Summary

- Audit Health Score: **13/20** (Acceptable)
- Issues found: **19** (0 P0, 6 P1, 10 P2, 3 P3)
- Most important:
  1. Tabbing backwards through Settings puts focus fully behind the sticky header.
  2. Desktop reading lines run to about 169 characters, against a documented 68ch limit.
  3. Pinch zoom is disabled on every screen except the reader.
  4. Search never tells a screen reader how many results it found.
  5. Focus outlines and faded text fall below the contrast minimums.
- Next step: fix the P1s, most of which are small changes in shared styles, then the theme and focus problems.

The sync and backup forms had no P1 of their own. Their dialogs share one P2.

## Detailed Findings by Severity

### P1

#### [P1] Keyboard focus hides behind the Settings header

- **Location**: `src/app/screens/settings/settings-screen.tsx:156`
- **Category**: Accessibility
- **Impact**: The sticky header is 107px tall at 390px wide, and nothing reserves space for it when focus scrolls the page. On Shift+Tab, the diagnostics Copy button landed at 9 to 37px and the "Keep screen awake" switch at 26 to 44px. Both were completely covered, so a keyboard user cannot see what they are about to press.
- **WCAG/Standard**: 2.4.11 Focus Not Obscured (Minimum), AA
- **Recommendation**: Add `scroll-padding-top` for the header height, or let the header scroll away.
- **Suggested command**: `/impeccable harden`

#### [P1] Zoom is disabled outside the reader

- **Location**: `src/shared/hooks/use-viewport-zoom-lock.ts:6`
- **Category**: Accessibility
- **Impact**: Library, Search and Settings set `maximum-scale=1.0, user-scalable=no`. Where a browser honours this, a low-vision user cannot enlarge 11px and 12px text, and the reading font setting does not change app text.
- **WCAG/Standard**: 1.4.4 Resize Text, AA
- **Recommendation**: Remove the lock. If the add menu conflicts with pinching, limit `touch-action` to that control.
- **Suggested command**: `/impeccable adapt`

#### [P1] Search results are not announced

- **Location**: `src/app/screens/search-screen.tsx:253`
- **Category**: Accessibility
- **Impact**: "Searching…" and "12 results found" are plain text. The no-results and "type more" messages are live regions, so a screen reader user hears about failure but not success.
- **WCAG/Standard**: 4.1.3 Status Messages, AA
- **Recommendation**: Keep one `role="status"` element mounted and change its text for every search state.
- **Suggested command**: `/impeccable harden`

#### [P1] Faded text falls below the contrast minimum

- **Location**: `src/app/screens/search-screen.tsx:273` and `:304`; `src/features/library/components/book-grid.tsx:48` and `:109`; `src/features/preferences/components/font-selector.tsx:121`; `src/features/library/components/book-card/book-card.tsx:99`
- **Category**: Accessibility
- **Impact**: Opacity is applied over colours that pass on their own, so help text, the library error detail and finished titles become hard to read.

  | Text                               | Light  | Dark   |
  | ---------------------------------- | ------ | ------ |
  | Empty-state and error detail (60%) | 3.12:1 | 3.74:1 |
  | Typeface preview alphabet (70%)    | 3.67:1 | 4.17:1 |
  | Finished book title (50%)          | 3.27:1 | 4.63:1 |

  The Search empty state (light) and the preview were measured on the page. The other values were calculated from the tokens.

- **WCAG/Standard**: 1.4.3 Contrast (Minimum), AA, 4.5:1
- **Recommendation**: Use `text-muted-foreground` without opacity. Mark finished titles with the strikethrough and muted colour.
- **Suggested command**: `/impeccable colorize`

#### [P1] Some focus indicators are too faint to see

- **Location**: `src/index.css:345`; `src/features/library/components/search-result-row.tsx:49`; `src/features/preferences/components/font-selector.tsx:66`; `src/app/screens/search-screen.tsx:183`; `src/components/ui/radio-group.tsx:48`
- **Category**: Accessibility
- **Impact**: Search results and the typeface button rely on a 1px outline at half opacity, which is 2.17:1 on the page and 2.09:1 on cards in light. The search field uses the same half-strength ring. In the typeface list, focus and selection draw the same 1.5px ring in colours 1.05:1 apart, so focusing the selected row changes almost nothing.
- **WCAG/Standard**: 1.4.11 Non-text Contrast and 2.4.7 Focus Visible, AA; also the project's 3:1 rule for focus rings
- **Recommendation**: Use the full `ring` colour, which is 6.14:1 on the page in light. Give focus a different shape from selection in the typeface list. `token-contrast.test.ts` checks only the full-strength ring, so add the half-strength case if any use remains.
- **Suggested command**: `/impeccable harden`

#### [P1] Reader lines are far too long on desktop

- **Location**: `src/constants/reader-iframe-styles.ts:164`; unused rule at `src/index.css:381`
- **Category**: Responsive
- **Impact**: At 1280px a paragraph is 1264px wide, about 169 characters a line. Readers lose their place on the return to the next line. The margin setting stops at 48px, so only a narrower window helps.
- **WCAG/Standard**: `DESIGN.md` Layout, which caps the column at 68ch
- **Recommendation**: Cap and centre the text column in the iframe at 68ch, and apply the margin setting inside it.
- **Suggested command**: `/impeccable layout`

### P2

#### [P2] The add menu is hard to use without a pointer or a long press

- **Location**: `src/components/arc-fab-group/arc-fab-group.tsx:182` to `:275`
- **Category**: Accessibility
- **Impact**: The three actions come before the button that opens them, so Tab goes past the open menu and only Shift+Tab reaches it. Escape does not close it. The actions show icons only, and their names appear only on a 400ms press. This is the only way to import a book.
- **WCAG/Standard**: 2.4.3 Focus Order, A. Rated P2 because Shift+Tab works.
- **Recommendation**: Use the existing dropdown menu, or move focus to the first action, close on Escape and show the labels.
- **Suggested command**: `/impeccable harden`

#### [P2] Two reading controls drop keyboard focus

- **Location**: `src/features/preferences/components/font-selector.tsx:66`; `src/components/ui/stepper-row.tsx:56` and `:86`
- **Category**: Accessibility
- **Impact**: Opening the typeface list removes the focused button, and a stepper disables its button at the limit. In both cases focus fell to `<body>`. The typeface button also has no `aria-expanded`, so its purpose is not announced.
- **WCAG/Standard**: 2.4.3 Focus Order, A; 4.1.2 Name, Role, Value, A. Rated P2 because Tab continued into the typeface list from the same place.
- **Recommendation**: Move focus to the selected typeface on opening, expose the expanded state, and keep steppers focusable at their limits.
- **Suggested command**: `/impeccable harden`

#### [P2] The Library header covers the Books and Shelves tabs

- **Location**: `src/app/screens/library/library-screen.tsx:158`
- **Category**: Responsive
- **Impact**: The tabs stick at 0px, under a fixed 49px header. After scrolling down and slightly up, the header returned over the tabs, which sat at 16 to 60px. Only a sliver showed, and a tap on most of a tab hit the header.
- **Recommendation**: Offset the sticky tabs by the header's height while it is visible. `--header-height` is 80px but the header renders at 49px, so correct that too.
- **Suggested command**: `/impeccable layout`

#### [P2] Typeface previews do not show the typeface

- **Location**: `src/features/preferences/constants/reader-fonts.ts:14`; `index.html:23`
- **Category**: Implementation Integrity
- **Impact**: Lora, DM Sans and Atkinson Hyperlegible are declared only inside the reader iframe. In Settings, Lora showed a generic serif, and DM Sans and Atkinson looked the same. Users choose a font from a false sample.
- **Recommendation**: Declare the self-hosted font files in the app document as well.
- **Suggested command**: `/impeccable typeset`

#### [P2] An explicit theme choice is only partly applied

- **Location**: `src/components/toast/toaster.tsx:6`; `src/features/reader/engine/renderer/iframe-renderer.ts:114`; `src/index.css:341`; `src/constants/reader-iframe-styles.ts:122`; `index.html:10`
- **Category**: Theming
- **Impact**: These parts follow the operating system instead of the user's choice. With Dark chosen on a light system, a pale green toast appeared on the dark page, and the reader's chapter ornament was 2.91:1 instead of 9.67:1. With Light on a dark system, the ornament works out at 1.84:1. `color-scheme` and `theme-color` have the same gap, which affects native controls and browser chrome.
- **Recommendation**: Pass the chosen theme to the toaster, set `color-scheme` and `theme-color` from it, and add `data-theme` rules for the ornament.
- **Suggested command**: `/impeccable colorize`

#### [P2] System dark and chosen dark are two different themes

- **Location**: `src/index.css:5`
- **Category**: Theming
- **Impact**: The `dark:` variant matches only the `.dark` class, which the System setting never adds. Every `dark:` style is skipped for users in system dark mode. For example, outline buttons are `#141210` in system dark and `#292319` in chosen dark. No contrast failure was found, but the default theme path misses the dark tuning.
- **Recommendation**: Make the variant also match `prefers-color-scheme: dark` when no explicit class is set.
- **Suggested command**: `/impeccable colorize`

#### [P2] Stepper buttons have no visible border

- **Location**: `src/components/ui/stepper-row.tsx:59` and `:89`
- **Category**: Implementation Integrity
- **Impact**: The classes from `buttonVariants` are used without `cn()`, so `border-transparent` wins over `border-input`. Only the fill marks the edge, at 1.11:1 in light and 1.08:1 in chosen dark. This affects Settings and the reader's preferences sheet.
- **WCAG/Standard**: The project's Boundary vs Decoration Rule (3:1). The plus and minus icons still identify the controls.
- **Recommendation**: Wrap the classes in `cn()`, as `button.tsx` does.
- **Suggested command**: `/impeccable polish`

#### [P2] Dialogs cannot scroll when they are taller than the screen

- **Location**: `src/components/ui/alert-dialog.tsx:53`
- **Category**: Responsive
- **Impact**: The dialog has no maximum height or scrolling. At 320x256, the size of a 1280x1024 window at 400% zoom, the invite dialog ran from -25 to 281px. Its title and Close button were cut off with no way to scroll. At 640x320 it fitted. Every confirmation, sync and passphrase dialog uses this component.
- **WCAG/Standard**: Related to 1.4.10 Reflow, AA. Rated P2 because the buttons stayed partly visible.
- **Recommendation**: Add a maximum height based on `dvh` and `overflow-y: auto`.
- **Suggested command**: `/impeccable adapt`

#### [P2] Option groups have no accessible name

- **Location**: `src/features/preferences/components/theme-selector.tsx:18`; `src/features/library/components/filter-sheet.tsx:85`
- **Category**: Accessibility
- **Impact**: "Visual Theme", "Reading Status" and "Book Length" are visible labels with no link to their buttons. The filter sheet has two buttons that a screen reader reads only as "All, pressed".
- **WCAG/Standard**: 1.3.1 Info and Relationships, A. Rated P2 because each button still has a name and state.
- **Recommendation**: Add `role="group"` with `aria-labelledby`, or use the existing radio group.
- **Suggested command**: `/impeccable harden`

#### [P2] Screens cannot be told apart by title or heading

- **Location**: `index.html:26`; `src/app/screens/search-screen.tsx:172`; `src/app/screens/library/library-screen.tsx:108`
- **Category**: Accessibility
- **Impact**: Every route is titled "Librune", including open books. Library and Search have no `h1`, and Search has no landmarks. Screen reader users get no signal that the screen changed, and several open books look identical in browser tabs and history.
- **WCAG/Standard**: 2.4.2 Page Titled, A. Rated P2 because the title still names the app.
- **Recommendation**: Set a title per route, using the book title in the reader. Add an `h1` to both screens and a `main` to Search.
- **Suggested command**: `/impeccable harden`

### P3

#### [P3] Tabs are announced without panels

- **Location**: `src/app/screens/library/library-screen.tsx:159`; `src/app/screens/search-screen.tsx:215`
- **Category**: Accessibility
- **Impact**: The tabs have no `aria-controls` and no tab panel. In Library they are really navigation, and in Search a filter.
- **Recommendation**: Use links with `aria-current` in Library, and a labelled toggle group in Search.
- **Suggested command**: `/impeccable harden`

#### [P3] App fonts depend on Google

- **Location**: `index.html:23`; `src/index.css:112`
- **Category**: Performance
- **Impact**: A cross-origin stylesheet blocks the first render and contacts Google on a first visit, in an app described as local-first. JetBrains Mono, used for the encryption key and invite code, is never loaded, so those show in a system font.
- **Recommendation**: Self-host the app fonts as the reader fonts already are. Load JetBrains Mono or change the token to the system monospace font.
- **Suggested command**: `/impeccable optimize`

#### [P3] Settings stretches across wide screens

- **Location**: `src/app/screens/settings/settings-screen.tsx:174`
- **Category**: Responsive
- **Impact**: At 1280px the cards fill the page, leaving about 1100px between a label and its control. The sync setup buttons are 1214px wide.
- **Recommendation**: Cap and centre the settings column.
- **Suggested command**: `/impeccable layout`

## Patterns & Systemic Issues

- **Opacity undoes tested colours.** The contrast test checks full-strength tokens, while faded text and half-strength rings are what reach the screen.
- **Three different definitions of dark.** Token colours, `dark:` styles and system media queries respond to different signals.
- **Sticky elements do not account for each other.** This causes both the hidden focus in Settings and the hidden tabs in Library.
- **Controls that remove or disable themselves lose focus.** The sync and backup forms already solve this with `focusableWhenDisabled` and a focus target.
- **Small targets are common.** Most buttons are 28 to 32px, below the 44px touch guideline. No WCAG AA failure (24px) was found once the extended hit areas were counted. The narrowest button is "More options", 24px wide.

## Positive Findings

- **Sync and backup forms** have real labels, errors tied to the right field and announced, and entries kept after a failure.
- **Focus in dialogs** starts on a sensible control. Escape on the passphrase dialog returned focus to Import, and the reader's preferences sheet returned it to its button.
- **Sync state changes** keep the keyboard position in the section after cancelling, expiring and resyncing.
- **Full-strength text colours** passed in both themes on every screen measured.
- **Narrow layouts** had no sideways scrolling: Settings at 320px, and Library and Search at 390px.
- **The reader** sets the book's language, names its frame, announces chapter changes and keeps only a few chapters mounted.
- **Loading** is split by screen, and covers load lazily. The largest script was about 232 kB gzipped in the existing local build from 2026-12-23, within the 310 kB budget.

## Coverage Limits

Checked in the app's Chromium-based browser pane, using the dev server and seven fixture books. Settings, Library, Search and the reader were each viewed in light and dark, at 1280x800 and 390x844. Chosen Dark on a light system was also checked in Settings and the reader.

Exercised: first sync setup, a rejected key, saving the key, creating an invite, expiry and resync, a mismatched export passphrase, and a wrong import passphrase. The conflict dialog was opened with made-up data, and the invite form was opened but not submitted.

Not covered:

- Screen readers, Safari, Firefox and physical devices. Phone results come from an emulated viewport.
- Touch gestures: pinch zoom, the add menu's long press, and reader taps and swipes.
- Joining from a second device, a completed encrypted export or import, and offline, server-error and storage-full states.
- Keyboard use inside the book text, footnotes, external links, "Next book", and the reader's About, open-elsewhere and progress-sync dialogs.
- Author, series and collection screens, reduced motion in use, and frame rate or load timing.

## Recommended Actions

1. **[P1] `/impeccable harden`**: Stop the Settings header covering focus, announce search results and strengthen focus indicators. Then fix the add menu, lost focus, group names and page titles.
2. **[P1] `/impeccable layout`**: Apply the 68ch reading column, then offset the Library tabs and cap the Settings width.
3. **[P1] `/impeccable adapt`**: Remove the zoom lock and let dialogs scroll on short screens.
4. **[P1] `/impeccable colorize`**: Remove opacity from text, then make toasts, the ornament and `dark:` styles follow the active theme.
5. **[P2] `/impeccable typeset`**: Load the reader fonts for the typeface previews.
6. **[P3] `/impeccable optimize`**: Self-host the app fonts.
7. **[P2] `/impeccable polish`**: Restore the stepper borders and do a final pass.
