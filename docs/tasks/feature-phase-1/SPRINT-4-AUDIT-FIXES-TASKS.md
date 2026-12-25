# Feature Phase 1 · Sprint 4 — Audit Fixes Task List

Generated 2026-12-25 from the 2026-12-24 `/impeccable audit` (13/20: 6 P1, 10 P2, 3 P3). Each task names the finding it closes. That report is in this file's first commit; `docs/AUDIT_REPORT.md` now holds the one from task 23.

Legend: ✅ done · 🟡 partial · ❌ missing

## Decisions

- **Pinch zoom stays locked on the Library screens**, where it interferes with use. Search and Settings allow it.
- **App text follows the system text size**, so Library text can still be enlarged.
- **The add menu keeps its look.** Only its keyboard behaviour and mouse tooltips change.

## Constraints

- One task at a time. Each ends with its checks and a stop for go-ahead.
- No new packages.
- At the default text size, screens look the same as now unless the task says otherwise.
- UI changes are checked in light and dark, at phone and desktop width.

---

## Part 1 — Fonts and text size

1. ✅ **Self-host the app fonts** (P3, app fonts depend on Google) — `index.html`, `src/index.css`, `vite.config.ts`, `public/fonts/`.
   - The Google links and font caching are gone. `production-build.spec.ts` checks that every font loads offline from the built app.
2. ✅ **Show real typefaces in the font picker** (P2, false previews) — `src/index.css`. Declare the existing Lora, DM Sans and Atkinson Hyperlegible files for the app as well as the reader. Covers Settings and the reader's preferences sheet.
3. ✅ **Make app text follow the system text size** (P1, zoom) — `src/index.css`, `index.html`.
   - The `--text-*` sizes are `rem`. Android uses the `text-scale` meta tag; iPhone and iPad use a script that measures `-apple-system-body` and corrects for its 17px default, on touch devices only.
   - Spacing is fixed in `px` (`--spacing`), so larger text gets the room instead of the gaps. Buttons, fields and tabs grow or wrap.
   - Checked at 200% text and 390px wide: Library, Search, Settings, the filter, preferences and key dialogs, and the reader. Book text isn't scaled twice.
   - Not checked: the phone settings themselves (task 22).
4. ✅ **Lock pinch zoom on Library only** (P1, zoom) — `use-viewport-zoom-lock.ts` and its test, `ACCESSIBILITY.md`.
   - Locked: books, shelves, author, series and collection screens. Allowed: Search, Settings and the reader.
   - Record the lock in `ACCESSIBILITY.md` as a deliberate 1.4.4 exception, with text scaling as the alternative.

### Done Criteria

✅ Fonts load offline and match their previews, and app text can be enlarged on every screen.

---

## Part 2 — Colour and theme

5. ✅ **Remove opacity from text** (P1, faded text) — `search-screen.tsx`, `book-grid.tsx`, `font-selector.tsx`, `book-card.tsx`. Use the muted colour at full strength; finished titles keep the strikethrough. Changes the look slightly: this text gets darker.
6. ✅ **Strengthen focus indicators** (P1, faint focus) — `index.css`, `search-result-row.tsx`, `font-selector.tsx`, `search-screen.tsx`, `radio-group.tsx`. Use the full `ring` colour, and make focus look different from selection in the typeface list. No half-strength ring remains, so `token-contrast.test.ts` already covers them.
7. ✅ **Use one definition of dark** (P2, two dark themes) — `src/index.css`. Make `dark:` styles apply when the theme is System and the device is dark. Changes the look slightly for those users.
8. ✅ **Apply the chosen theme everywhere** (P2, partly applied) — `toaster.tsx`, `iframe-renderer.ts`, `reader-iframe-styles.ts`, `index.css`, `index.html`, `use-apply-theme.ts`. Covers toasts, the chapter ornament, native controls and the browser's theme colour. Test all four combinations of chosen and system theme.
9. ✅ **Restore stepper borders** (P2) — `stepper-row.tsx`. Wrap the button classes in `cn()`.

### Done Criteria

✅ Text and focus meet their contrast minimums, and a chosen theme overrides the device everywhere.

---

## Part 3 — Keyboard and screen readers

10. ✅ **Keep focus clear of the Settings header** (P1) — `settings-screen.tsx`, `index.css`. Shift+Tab from the bottom to the top must never leave a control behind the header, including at 200% text.
11. ✅ **Announce search results** (P1) — `search-screen.tsx`. One status element that stays on the page and covers searching, the result count, no results and "type more".
12. ✅ **Add menu keyboard support** (P2) — `arc-fab-group.tsx`. Opening moves focus to the first action, Tab moves through the rest, and Escape closes the menu and returns focus to the + button. Each action gets a mouse tooltip.
13. ✅ **Stop reading controls losing focus** (P2) — `font-selector.tsx`, `stepper-row.tsx`. Opening the typeface list moves focus to the selected font, the button reports whether it is open, and steppers stay focusable at their limits.
14. ✅ **Name the option groups** (P2) — `theme-selector.tsx`, `filter-sheet.tsx`. Link each visible label to its buttons.
15. ✅ **Page titles and headings** (P2) — `index.html` and the screens. A title per screen, with the book title in the reader. An `h1` on Library and Search, and a `main` on Search. The headings can be visually hidden.
16. ✅ **Correct the tab roles** (P3) — `library-screen.tsx`, `search-screen.tsx`. Books and Shelves become links; the Search scope becomes a labelled button group. Same look.

### Done Criteria

✅ Every audited screen can be used by keyboard alone, with focus always visible.

---

## Part 4 — Layout

17. ✅ **Cap the reading column** (P1, long lines) — `reader-iframe-styles.ts`. Lines are about 72 characters at 1280px, down from 169, and the margin setting narrows the text inside the column.
    - The cap is 36em, not 68ch. A `ch` width changes when the book font arrives, which made a reopened book land in the wrong place. `reading-position.spec.ts` guards this.
18. ✅ **Keep the Library tabs below the header** (P2) — `library-screen.tsx`, `--header-height` in `index.css`. The tabs sit under the header while it shows and at the top when it hides. Correct the 80px header value, since the header renders at 49px.
19. ✅ **Let dialogs scroll on short screens** (P2) — `alert-dialog.tsx`. Limit the height to the screen. Check the conflict dialog, which already scrolls inside.
20. ✅ **Cap the Settings width** (P3) — `settings-screen.tsx`. Centre one column on wide screens.

### Done Criteria

✅ Desktop reading lines stay near 70 characters, and nothing is covered or cut off at the sizes the audit used.

---

## Part 5 — Verification

21. ✅ **Full checks** — lint, build, the test suite and `pnpm test:e2e`.
22. ❌ **Check on real phones** — system text size on Android and iPhone, in the browser and as an installed app; pinch on Library, Search and Settings. Needs you, since the system setting can't be tested here.
23. ✅ **Re-run `/impeccable audit`** — same scope, 17/20 with no P0 or P1. `docs/AUDIT_REPORT.md` holds the new report.
24. ✅ **Fix what the new audit found** — the reader keeps its place when a reading setting changes (`keepPlace` in `scroll-anchor.ts`, guarded by `reading-position.spec.ts`), stepper groups are named, and buttons have 44px touch areas on touch screens.
25. ✅ **Fix what the wider audit found** — the install banner ends before the + button, error toasts are 5.76:1 in light, page keys respect reduced motion, the reader's loading and error screens are announced, Shift+Space goes back, and the toast action has a 44px touch area. The unused swipe code is gone.
26. ✅ **Fix the reader findings** — links are underlined in every book, the Back button sits above the footer, the end of a series book leaves room for "Next book", and focus follows links, notes and Back. `reader-links.spec.ts` guards all four.
27. ✅ **Fix the special conditions** — high-contrast mode shows state and focus, the reading preferences and Settings fit a phone held sideways, a failed import keeps focus, and the reader's header leaves the start of a book clear. `special-conditions.spec.ts` guards these.
    - Found on the way: a book's own stylesheet could cancel the reader's top and bottom space, and some books opened a little way in and moved further on each reopening. Both are fixed; `reading-position.spec.ts` guards the second.

### Done Criteria

🟡 Of the findings this list covers, only the recorded Library zoom exception is left, and it needs task 22. `docs/AUDIT_REPORT.md` describes the app before task 27.

---

# Audit reconciliation

| Severity | Findings | Tasks                              |
| -------- | -------- | ---------------------------------- |
| P1       | 6        | 3 and 4 (zoom), 5, 6, 10, 11, 17   |
| P2       | 10       | 2, 7, 8, 9, 12, 13, 14, 15, 18, 19 |
| P3       | 3        | 1, 16, 20                          |

# Open questions

Each has a default that applies unless you say otherwise.

- **Which phone and browser showed the pinch problem?** Test that one first in task 22. Safari ignores this kind of lock, so an iPhone may still pinch.
- **Order** — as listed. Text size comes before the layout tasks because it affects header and dialog heights.

# Deferred / Out of Scope

- **Always-visible labels on the add menu** — would change its look. Touch users still need a long press to see the names.
- **Areas the audit didn't cover** — listed under Coverage Limits in the report.
