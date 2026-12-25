# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Working style

Always work in ponytail mode (full intensity) in this repo — favor the simplest solution that works, stdlib/native/existing-dependency first, no speculative abstractions. Don't add `ponytail:` marker comments to code — explain a deliberate simplification in a plain comment instead, with no marker prefix.

When executing a superpowers plan in this repo, default to: a feature branch in the current directory (not an isolated worktree), and inline execution (not subagent-driven-development) — unless the user asks for isolation or subagent dispatch for that specific task.

Implement sprint task lists (`docs/tasks/**/SPRINT-*-TASKS.md`) one numbered task at a time by default, without needing to be asked. Before each task, say which files it touches. After it, explain what was built and why, then stop and wait for explicit go-ahead before starting the next task — never batch a day's tasks, and do not chain into the next task automatically. When asked to implement a plan "one task at a time," the stop point also includes tests passing and the commit.

Superpowers plans live in `docs/superpowers/plans/` (tracked in this repo), not at the project root. Both `docs/superpowers/{plans,specs}/` and `docs/tasks/` are subdivided by phase — `development-phase/`, `post-development/`, `feature-phase-1/`, etc. — mirroring `central-docs/`'s own phase framing; a new plan/spec/task list goes under the phase folder it belongs to, not loose at the top level.

## Project

Librune — a local-first EPUB reader PWA (React 19 + TypeScript + Vite). All book data (files, covers, reading progress) lives in IndexedDB; nothing is uploaded to a server.

`central-docs/` is a symlink to `~/Personal/some-any-every-thing/04-Projects/Epub Reader` (planning notes, sprint specs) — not tracked in this repo's git history.

## Permissions

This project overrides the global "ask before every build/lint/test/format command" rule: ask once per session before the first `pnpm build` / `pnpm lint` / `pnpm test:run` / `npx tsc -b` (or `pnpm exec tsc -b`), then run them for the rest of that session without asking again. State each time one runs and what it found (pass/fail, counts) — don't ask, just report. This does not extend to mutating commands (`git push`, `git commit`, `git add`, etc.) or anything outside this fixed set — those still follow the normal per-action rules.

## Commands

Scripts are in `package.json`. Note: `pnpm test` is vitest **watch mode** — use `pnpm test:run` for a single pass in hooks/scripts (a path arg runs one file).

Git hooks (husky) already enforce quality gates — don't skip them:

- `pre-commit`: `lint-staged` — eslint --fix + prettier, then `vitest related --run` on staged `.ts`/`.tsx` (every test that _imports_ a staged file, whether or not the test itself changed), excluding `*.perf.test.ts` — perf tests are timing-sensitive and flake under a loaded machine; they still run in CI's full suite.
- `pre-push`: `pnpm build` only, skipped entirely for a branch-deletion-only push (e.g. `git push --delete`, `gh pr merge --delete-branch`). The full suite does **not** run locally — it runs in GitHub Actions (`.github/workflows/test.yml`, workflow "Test Suite" / job "Vitest") on every push to `main` and every PR.

Both hooks `set -e`, so a failure in any step blocks the commit/push rather than being masked by the last command's exit code.

Neither hook runs e2e (`pnpm test:e2e`, Playwright) — a full build+preview cycle is too slow for a git hook, so it only runs in CI. For a change that touches reader/library UI behavior (not just styling), run `pnpm test:e2e` locally before pushing rather than relying on CI to catch it first.

Docker runs through Colima on this machine (no Docker Desktop): run `colima start` before any `docker` command. The backend race tests (`backend/handlers/__tests__/races.test.ts`) need a real Postgres and skip without `TEST_DATABASE_URL`; locally: `docker run -d --name librune-pg-test -e POSTGRES_PASSWORD=test -p 5433:5432 postgres:16`, then `TEST_DATABASE_URL=postgres://postgres:test@localhost:5433/postgres pnpm test:run backend/handlers/__tests__/races.test.ts`. CI supplies the database through a service container.

Package manager is pnpm (`packageManager` pinned in package.json) — don't use npm/yarn.

## Architecture

### Layout

- `src/app/` — routing shell only (`router.tsx`, three screens: library/reader/settings). Thin composition, no business logic.
- `src/features/{library,preferences,reader}/` — vertical slices, each with `store/`, `actions/`, `components/`, `types/`. `reader/` additionally owns `engine/` (custom chapter rendering pipeline), `hooks/`, and `utils/`; `preferences/` additionally owns `hooks/` and `constants/`.
- `src/services/{epub,storage,search}/` — framework-agnostic infra. `epub/` parses EPUB files; `storage/` wraps Dexie/IndexedDB; `search/` builds and queries the full-text index.
- `src/components/` — shadcn/ui primitives (`ui/`) plus cross-cutting components (`toast/`, `error-boundary/`, `book-cover/`).

  **`src/components/ui/` is strictly shadcn primitives** — files generated by the shadcn CLI, plus the one Base UI wrapper shadcn has no equivalent for (`stepper-row.tsx`). Nothing hand-written and app-specific goes there, even when it's shared across features. A cross-cutting component the app owns (e.g. `book-cover/`) is a sibling folder under `src/components/`, not a file in `ui/`. This keeps `ui/` regenerable and makes "did we write this or did shadcn?" answerable by path alone.

- `src/shared/` — cross-feature utilities not tied to one layer (`logger/`, `ornaments.ts` — decorative SVGs injected into the reader iframe).
- `src/constants/`, `src/utils/` — pure data tables / generic helpers (`cn.ts`, `routes.ts`, `create-book-id.ts`, `hash.ts`).

Tests are colocated in `__tests__/` next to the code they cover, not centralized.

`store` in a filename means a Zustand store specifically (e.g. `reader-store.ts`) — don't use it for other kinds of modules (e.g. a Dexie-backed data module is `search-index.ts`, not `search-index-store.ts`).

Don't re-export one module's functions through another for convenience (e.g. `services/search/search-service.ts` re-exporting `services/search/search-index.ts`'s functions) — import each function directly from the module that defines it.

### EPUB parsing (no epub.js)

`services/epub/epub.service.ts` unzips with **JSZip** and reads `container.xml`/OPF via native `DOMParser`. `epub-parser.ts` orchestrates `parsers/{opf,chapter,toc}-parser.ts` into a `ParsedBook` (metadata + chapters + toc).

### Reader rendering — windowed iframe engine

`features/reader/engine/` is a hand-built virtualized renderer, not a library:

- `renderer/iframe-renderer.ts` writes book HTML into a single `srcdoc` iframe. The iframe is a separate document, so it does **not** inherit the parent app's CSS custom properties or Google Fonts `<link>` — those tokens are hand-mirrored inside this file from `src/index.css` (light + `prefers-color-scheme: dark`). If you change reading-related tokens in `index.css`, update this file too.
- Stylesheets from the EPUB are sanitized (`expression()`, `javascript:` URLs, `@import` stripped) before being injected into the iframe.
- `windowing/chapter-window.ts` keeps only `MAX_WINDOW_SIZE = 5` chapters mounted at once.
- `scroll/detect-visible-chapter.ts` + `loader/chapter-loader.ts` drive mount/unmount as the user scrolls.
- `hooks/use-reader-engine.ts` is the glue hook wiring load/mount/scroll/progress-save together.

### Search (inverted index, no search library)

`services/search/` is framework-agnostic (no Zustand/React), split by concern:

- `tokenize.ts` — strips tags, lowercases, splits on a Unicode-aware `/[^\p{L}\p{N}]+/u` boundary so non-Latin scripts tokenize correctly. Stop words come from `src/constants/search-stop-words.ts`.
- `search-service.ts` — `buildIndex()` / `ensureIndex()` / `ensureIndexesForBooks()`. Indexing reuses `EpubParser.loadChapter()` per spine index rather than any per-chapter storage layer; there is exactly one path that answers "what is chapter N's text".
- `search-index.ts` — Dexie access (`hasIndex`, `putIndexEntries`, `deleteIndex`, `findMatches`). Named without `-store` on purpose: `store` means Zustand here.
- `search-content.ts` / `search-metadata.ts` — chapter-level and book-level queries, composed by `features/library/actions/search-library.ts`. They stay separate because a metadata hit is a book and a content hit is a chapter; merging them would throw away the chapter jump target.
- `snippet.ts` — ±60 chars around the first match.

One row per unique word **per chapter**, not per occurrence — this keeps the index far smaller (~0.21 rows per word of book text) but means occurrence frequency isn't recoverable, which is why ranking counts _distinct query words matched_ rather than term frequency. Changing that is a schema change, not a scoring tweak.

`putIndexEntries()` writes in batches, so other database work such as saving the reading position gets through while a long book is indexed. An empty-word marker row exists until the last batch is in; `hasIndex()` treats a marked index as missing, and a build whose marker is gone (book deleted, newer build started) stops.

Index lifecycle: built on import, deleted on book removal, and lazily backfilled by `searchLibrary()` for books that predate the feature. **Index failures must never fail the thing around them** — `importBook()` persists the book before indexing, and one unindexable book must not abort a backfill or a search; the lazy backfill retries. Metadata search needs no index and must never be blocked behind one.

### Series & Collections (grouping)

`Grouping`/`GroupingMember` (`services/storage/storage-types.ts`) is one unified schema for both series and collections, discriminated by `type: "series" | "collection"`. Membership lives in a separate `groupingMembers` join table rather than an array field on `StoredBook`, mirroring why `searchIndex` is its own table — a book can belong to many collections. `groupings.ts` is the shared Dexie-access module both grouping types read/write through.

- **Series are read-only and system-detected** — parsed from Calibre's `<meta name="calibre:series">`/`calibre:series_index">` OPF metadata or, failing that, EPUB3 `belongs-to-collection` entries typed `series` (`opf-parser.ts`; Calibre wins when both are present, `set`-typed collections are ignored) and upserted via `upsertSeriesMembership()` on import, matching an existing series case-insensitively by name or creating one. There is no `renameSeries`/`deleteSeries` action — `isCollection(grouping)` is the one guard that keeps a caller from mistaking a series id for a collection's.
- **Collections are user-CRUD** — `features/library/actions/collections.ts` (`createCollection`/`renameCollection`/`deleteCollection`/`addBookToCollection`/`removeBookFromCollection`), each gated through `requireCollection()` so a series id is rejected rather than silently mutated.
- **Reading order** — `GroupingMember.order` carries a series book's `seriesIndex` (from OPF metadata) and a collection book's add-order (assigned sequentially in `addBookToCollection`) — one ordering field, one rule, for both types. Never user-sortable.
- **Delete cascade** — `deleteMembersForBook()` removes every membership row for a deleted book regardless of grouping type, but only auto-deletes the parent grouping when it's an emptied _series_; an emptied collection is kept, since a user-created shelf existing is not conditional on it having books in it.
- **Backfill** — `ensureSeriesGroupings()` derives series membership for pre-existing books from `StoredBook.seriesName`/`seriesIndex` (no re-parsing), mirroring `ensureIndexesForBooks`'s shape.
- **UI** — the Shelves tab (`ROUTES.LIBRARY_SHELVES`) shows a merged series+collection grid (`ShelvesGrid`/`GroupingCard`), backed by `use-shelves-screen.ts`. Series and collection detail screens (`ROUTES.LIBRARY_SERIES`/`ROUTES.LIBRARY_COLLECTION`) are both thin compositions over `use-grouping-books.ts` (shared fetch/order/enrich hook) and `GroupingDetailScreen` — identical shape for both types, since only the header actions (rename/delete for collections, none for series) differ.

### Storage (Dexie / IndexedDB)

`services/storage/db.ts` — DB name `librune-db`, currently schema v6, seven tables: `books` (metadata + optional embedded `progress`/`manualStatus`), `bookFiles` (raw epub Blob), `bookCovers` (cover Blob), `searchIndex` (`++id, word, bookId` — the inverted index above), `chapterText` (cached plain text + TOC label per chapter, for snippet building), `groupings`/`groupingMembers` (series/collections above). `book-repository.ts` / `cover-cache.ts` wrap raw Dexie calls. When adding a new indexed field, add a new `db.version(n).stores(...)` block (see the v3 comment for the pattern — no data migration needed since Dexie only reindexes on next write).

Service worker (`vite-plugin-pwa`, see `vite.config.ts`) precaches only the app shell — EPUB files and covers live in IndexedDB and must **not** be added to `globPatterns` or runtime caching.

### Backup & restore

`services/backup/` owns the archive format only — `backup-archive.ts` (`createArchive`/`readArchive`) reads/writes a ZIP: `manifest.json` (book rows, groupings, a ten-key `PreferencesSnapshot`) + `books/<id>.epub` + `covers/<id>`. Only jszip + type imports — no Dexie/Zustand.

`features/library/actions/` orchestrates: `export-library.ts` gathers storage + a preferences-store snapshot; `import-backup.ts` merges an archive back in (`readBackup` / `applyBackup`), keyed by `StoredBook.fileHash` — unknown books get a fresh `createId()` + a fire-and-forget background `buildIndex`, known books are skipped unless a **chapter-level** reading-progress difference is resolved "use backup" (per book, via `backup-conflict-dialog.tsx`). Series membership is always re-derived through `ensureSeriesGroupings` rather than trusted from the archive; collections are recreated by case-insensitive name. Preferences from a backup apply only on a device with no `librune-preferences` in `localStorage`. `reset-library.ts` (`resetLibrary`) clears all seven tables + OPFS files + cached cover URLs and resets the library/pwa/search-maintenance stores (`hadBooks` → false); preferences and other PWA flags survive. `use-backup.ts` drives the Settings "Backup & Restore" section (Export / Import); `download-blob.ts` (`src/utils/`) triggers the file save.

`searchIndex`/`chapterText` are never in an archive — they rebuild on import. `BACKUP_VERSION` (in `backup-types.ts`) gates import compatibility and is a standalone integer, unrelated to any app version.

### State management

Zustand, one store per feature (`library-store.ts`, `reader-store.ts`), each wrapped in `devtools` middleware. Stores hold ephemeral UI/session state only (loaded chapter indices, current index, loading/error flags) — persisted data always round-trips through the storage service, never lives solely in a store. Store mutation logic lives in `actions/` files next to the store, not inline in components.

### Routing

`react-router-dom`, routes declared as constants in `utils/routes.ts` (`ROUTES.LIBRARY`, `ROUTES.READER`, `ROUTES.SETTINGS`); `/` and unmatched paths redirect to library.

### Testing

Vitest + jsdom. `src/tests/setup.ts` loads `fake-indexeddb/auto` (mocks IndexedDB globally for Dexie) and jest-dom matchers. `src/tests/fixtures/*.epub` are real binary EPUB fixtures covering edge cases (missing metadata, broken spine, nested OPF, invalid file, oversized book) — reuse these instead of constructing new EPUB blobs by hand. `src/tests/utils/` has shared helpers (`reset-test-db.ts`, `reset-store.ts`, `load-fixtures.ts`).

## UI

When a UI primitive doesn't exist yet in `src/components/ui/` (a switch, radio group, slider, etc.), check whether shadcn has it first — `pnpm dlx shadcn@latest search @shadcn <name>` — and run `pnpm dlx shadcn@latest add <name>` to generate it there before reaching for the underlying Base UI package (`@base-ui/react/*`) directly in feature code. Feature components should import from `@/components/ui/*`, not from `@base-ui/react/*` — that's what happened with `button.tsx` and `switch.tsx`, and `radio-group.tsx` should follow the same path. If the generated component's default variant doesn't fit (e.g. shadcn's `RadioGroupItem` is a dot-plus-label pattern, not a full selectable row), extend the same generated file with an additional variant rather than bypassing it — see `RadioGroupRow`/`RadioGroupRowIndicator` alongside `RadioGroupItem` in `radio-group.tsx` for the pattern. Only import a Base UI package directly when shadcn has no equivalent at all (confirmed via `search`) — e.g. `@base-ui/react/number-field` has no shadcn wrapper, so `stepper-row.tsx` composes it directly, hand-styled with `button.tsx`'s existing `buttonVariants`. Any file that needs `@base-ui/react/number-field` belongs in `src/components/ui/` (like `stepper-row.tsx`), never imported straight into a feature component — same reasoning as the shadcn-generated wrappers above, just for the one primitive shadcn doesn't cover.

Design review runs through the `impeccable` plugin (`/impeccable audit`, `colorize`, `layout`, `polish`, `typeset`, etc.) — invoke these for UI polish passes rather than freehanding a design review. Product/design context lives in `.agents/context/PRODUCT.md` and `.agents/context/DESIGN.md`. Every `/impeccable audit` run writes its full report to `docs/AUDIT_REPORT.md` (tracked in git, overwritten each run) — distinct from `UI_REPORT.md`, which is gitignored and regenerated by the pre-commit hook from the mechanical detector on staged files.

Accessibility contract (target conformance level, contrast/focus/motion/target-size minimums, known reader-engine gaps) lives in `.agents/context/ACCESSIBILITY.md` — hand-maintained, unlike DESIGN.md it is never regenerated by `/impeccable document`. Check it before any color, focus, or reader-interaction change; its contrast minimums are guarded in CI by `src/__tests__/token-contrast.test.ts`.

## CSS / Styling

Within a flex/grid container, space children with the container's `gap` utility, not per-child margins (`mt-*`/`mb-*`/`ml-*`/`mr-*`). Margins on individual children make spacing implicit and inconsistent to change; a single `gap-*` on the parent is the one place to look and the one place to edit.

## Sprints

Sprint kickoff and sprint-status-document workflows live in the `sprint-workflow` skill — invoke it when starting a new sprint or writing a sprint status doc.

<!-- code-review-graph MCP tools -->

## MCP Tools: code-review-graph

**IMPORTANT: This project has a knowledge graph. ALWAYS use the
code-review-graph MCP tools BEFORE using Grep/Glob/Read to explore
the codebase.** The graph is faster, cheaper (fewer tokens), and gives
you structural context (callers, dependents, test coverage) that file
scanning cannot.

### When to use graph tools FIRST

- **Exploring code**: `semantic_search_nodes_tool` or `query_graph_tool` instead of Grep
- **Understanding impact**: `get_impact_radius_tool` instead of manually tracing imports
- **Code review**: `detect_changes_tool` + `get_review_context_tool` instead of reading entire files
- **Finding relationships**: `query_graph_tool` with callers_of/callees_of/imports_of/tests_for
- **Architecture questions**: `get_architecture_overview_tool` + `list_communities_tool`

Fall back to Grep/Glob/Read **only** when the graph doesn't cover what you need.

### Key Tools

| Tool                             | Use when                                               |
| -------------------------------- | ------------------------------------------------------ |
| `detect_changes_tool`            | Reviewing code changes — gives risk-scored analysis    |
| `get_review_context_tool`        | Need source snippets for review — token-efficient      |
| `get_impact_radius_tool`         | Understanding blast radius of a change                 |
| `get_affected_flows_tool`        | Finding which execution paths are impacted             |
| `query_graph_tool`               | Tracing callers, callees, imports, tests, dependencies |
| `semantic_search_nodes_tool`     | Finding functions/classes by name or keyword           |
| `get_architecture_overview_tool` | Understanding high-level codebase structure            |
| `refactor_tool`                  | Planning renames, finding dead code                    |

### Workflow

1. The graph auto-updates on file changes (via hooks).
2. Use `detect_changes_tool` for code review.
3. Use `get_affected_flows_tool` to understand impact.
4. Use `query_graph_tool` pattern="tests_for" to check coverage.
