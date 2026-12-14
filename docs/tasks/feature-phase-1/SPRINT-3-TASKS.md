# Feature Phase 1 · Sprint 3 — Task List (Gap Analysis vs Codebase)

Generated 2026-12-11 by comparing `central-docs/09 - Feature Phase 1 - Sync & Cross-Device/06 - Implementation/Sprint - 3 Client Sync Engine.md` (plus `02 - Architecture.md`, `03 - Auth & Security.md`, `04 - Client UX & Flow.md`) against the current codebase.

Legend: ✅ done · 🟡 partial · ❌ missing

---

# Baseline (what already exists going in)

- **Backend surface is complete (Sprints 1–2).** `setup`, `register`, `recover`, `invites`, `pull`, `push`, with zod contracts and D10 error codes in `contracts/`.
- **Encryption is complete.** `backup-encryption.ts` (`encryptArchive`/`decryptArchive`, `WrongKeyError`, `DecryptionError`), `encryption-key-code.ts`, `registration-proof.ts`.
- **Archive and merge exist.** `exportLibrary()` builds the archive; `readBackup()` returns data plus progress conflicts; `applyBackup(data, resolutions)` merges. All three live in `features/library/actions/`.
- **Nothing on the client calls the backend.** There is no `src/services/sync/`, no device identifier and no stored credential.

## Constraints for this sprint

- Sync code lives in `src/services/sync/`, framework-agnostic. It does not import from `features/`, so `exportLibrary`/`readBackup`/`applyBackup` are passed in by the caller.
- `src/` takes types only from `contracts/` (`import type`), so zod stays out of the bundle (D6).
- No UI. Everything is exercised by tests.
- Device identifier, user id, encryption key code, token and last-synced time are stored in `localStorage`, so there is no Dexie schema change and `resetLibrary()` leaves sync set up.

---

## Day 1 — Device Identity & API Client

1. ✅ **`sync-credentials.ts`** — read, write and clear the stored values above. The device id is created once with `createId()` and reused; it can be regenerated for `device_exists`. Delivered in `src/services/sync/`, with the device id under its own key so clearing credentials keeps it.
2. ✅ **`sync-api.ts`** — one wrapper per endpoint: `setup`, `register`, `recover`, `invites`, `pull`, `push` (request and confirm). Sends `Authorization: Bearer` and `X-Device-Id` on authenticated calls, and saves a returned `token` before doing anything else.
3. ✅ **Typed errors** — a D10 error body becomes an error carrying its code; an unknown code or unreadable body becomes `server_error`; a rejected `fetch` is a distinct network error. Delivered as `ApiError` and `NetworkError` in `sync-errors.ts`.
4. ✅ **Archive transfer** — `PUT` to the upload URL returning the `ETag` header verbatim (quotes included), and `GET` from the download URL. A non-OK status or a dropped body is a network error. Delivered as `uploadArchive`/`downloadArchive` in `sync-api.ts`; a missing `ETag` header is also a network error.
5. ✅ **Tests** — device id survives a simulated reload; every wrapper against mocked responses, including the "nothing yet" pull, a rotated token, each error shape and a network failure. Archive transfer is covered too.

### Done Criteria

✅ The client can identify itself and call every backend endpoint correctly.

---

## Day 2 — Sync Orchestration

6. ✅ **Join functions** — `setupSync` (generate key, derive proof, call `setup`, store credentials, return the key code) and `joinSync` (decode the key code, derive proof, call `register`, store credentials). `device_exists` regenerates the device id and retries once. Delivered in `sync-join.ts`; the key code is stored in its normalised form.
7. ✅ **Two-phase sync** — conflicts need the user's answer in the middle, so the engine pauses there:
   - pull → download → decrypt → `readBackup` → return the conflicts;
   - apply the caller's resolutions with `applyBackup` → `exportLibrary` → encrypt → request upload → upload → confirm → store `lastSyncedAt`. Delivered as `startSync` in `sync-run.ts`: it returns the conflicts and a `finish(resolutions)` that merges and pushes.
8. ✅ **No push after an incomplete merge** — if `applyBackup` reports `failed > 0`, stop before pushing. Pushing then would overwrite the remote copy with a library that is missing those books. `finish` throws `PartialMergeError`.
9. ✅ **Device count** — `04 - Client UX & Flow` shows "across [count] devices", and Sprint 4's store needs the number, but no endpoint returns it. Add `deviceCount` to the push-confirm response (contract, handler, `db.ts` query, tests) and store it with `lastSyncedAt`. Counts devices seen within the 7-day idle window.
10. ✅ **Tests** — nothing pushed yet goes straight to push; a conflict comes back in the `ProgressConflict` shape and both resolutions are honoured; a token rotated by `pull` is used by the following `push`; a partial merge does not push. Mocked API responses with the real merge logic. The real merge cases are in `features/library/actions/__tests__/sync-merge.test.ts`, with encryption passed through.
11. ✅ **Integration test** — extend `tests/integration/` so two client libraries sync through the real handlers and the in-memory blob fake. Delivered in `sync-client.test.ts`, with each device's library stood in by a list of titles.

### Done Criteria

✅ A complete sync round trip works end to end against mocked API responses and the real, unmodified merge logic.

---

## Day 3 — Hardening

12. ✅ **Distinct outcomes** — the engine reports each of these separately, so Sprint 4 can pick a message by switching on one value: Delivered as `syncFailureOf` in `sync-outcome.ts`; it returns null for join errors and local faults.

| Outcome         | Source                                                          |
| --------------- | --------------------------------------------------------------- |
| Network failure | `fetch` rejects, or a transfer is not OK                        |
| Expired         | `token_expired`                                                 |
| Re-join needed  | `invalid_credentials`                                           |
| Key mismatch    | `WrongKeyError`                                                 |
| Unreadable data | `DecryptionError`, `BackupFormatError` (includes newer version) |
| Partial merge   | `applyBackup` reports `failed > 0`                              |
| Server error    | `server_error` or an unknown code                               |

13. ✅ **`recoverSync`** — calls `recover` for an expired device; success stores the new token, `not_expired` continues with a normal sync, `invalid_credentials` reports re-join needed. `recoverSync` in `sync-run.ts` recovers and then starts a sync; re-join is the thrown `invalid_credentials`.
14. ✅ **Failure safety** — after any failure before confirm, `lastSyncedAt` is unchanged and the next attempt succeeds; a pull that cannot be read never falls through to a push. The engine already behaved this way; tests in `sync-run.test.ts` cover each step.
15. ✅ **Tests** — one per row above, plus one per path in `04 - Client UX & Flow`'s "what happens when things go wrong" list. Delivered in `sync-failures.test.ts`.

### Done Criteria

✅ Every documented failure mode is distinguishable by the code calling this engine.

---

# Audit reconciliation

Skipped for Sprint 3 — no UI surfaces. The phase's first `/impeccable audit` runs with Sprint 4.

# Open questions

- **Two devices syncing at the same moment** — the later push overwrites the earlier one. The earlier device still has its changes locally and sends them on its next sync. Confirm this is acceptable for a manual, one-person sync.
- **Deletions** — the merge only adds, so a book deleted on one device returns on its next sync. This follows from reusing the restore merge unchanged.

# Deferred / Out of Scope

- **Sync store, Settings UI, key dialog, conflict dialog wiring** — Sprint 4.
- **Passphrase encryption for manual export/import** — Sprint 4.
- **CORS from a real browser page** — needs a UI to trigger a transfer; Sprint 4 Day 4.
- **Shared error catch for `setup`/`register`/`recover`** — the client already maps an unreadable 500 to `server_error`.
- **Preview deployment env vars and CORS origins** — not needed by this sprint's tests.
