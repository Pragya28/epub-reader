# Feature Phase 1 · Sprint 4 — Task List (Gap Analysis vs Codebase)

Generated 2026-12-14 by comparing `central-docs/09 - Feature Phase 1 - Sync & Cross-Device/06 - Implementation/Sprint - 04 Sync Feature & Settings UI.md` (plus `03 - Auth & Security.md`, `04 - Client UX & Flow.md`, `07 - Decisions.md`) against the current codebase, with findings from `docs/AUDIT_REPORT.md`.

Legend: ✅ done · 🟡 partial · ❌ missing

---

# Baseline (what already exists going in)

- **Sync engine is complete (Sprint 3).** `src/services/sync/`: `setupSync`, `joinSync`, `startSync`/`finish(resolutions)`, `recoverSync`, `invites()`, `syncFailureOf`. Nothing in the app calls it.
- **Credentials persist.** User id, key code, token, `lastSyncedAt` and `deviceCount` are in `localStorage` and survive "Delete all".
- **Restore logic fits the engine.** `exportLibrary`, `readBackup` and `applyBackup` in `features/library/actions/` match its `SyncLibrary` interface.
- **Conflict dialog exists.** `BackupConflictDialog` takes the same conflict shape, but its wording says "backup".
- **Settings has Export and Import.** `useBackup` drives both; neither handles encryption.
- **Encryption takes a 32-byte key only.** Nothing turns a passphrase into a key.
- **Primitives exist.** `alert-dialog`, `button`, `input`, `checkbox`, toasts, and the Settings header/card/row pattern.

## Constraints for this sprint

- The feature lives in `src/features/sync/` (`store/`, `actions/`, `components/`), separate from Preferences.
- `src/` takes types only from `contracts/`, so the 7-day expiry is a local constant.
- `localStorage` stays the source of truth for credentials; the store mirrors it for rendering.
- Never log the key code, token, invite code or passphrase. The error log can be copied and shared from Settings.
- States, flow and messages follow `04 - Client UX & Flow.md`.

---

## Day 1 — Sync State & Actions

1. ✅ **`sync-store.ts`** — state (`unregistered` / `healthy` / `expired`), user id, last-synced time, device count, in-progress flag and pending conflicts, filled from `readCredentials()`.
   - Expired when a sync fails with `expired`, or when `lastSyncedAt` is more than 7 days old. The second rule survives a reload. It can be early, which is harmless: `recoverSync` accepts a token that still works.
   - A device that is set up but has never synced is `healthy` with "Not synced yet".
   - Delivered in `src/features/sync/store/`. `statusOf(credentials, now)` holds the rule; `refresh()` re-reads `localStorage` after each action, and `markExpired()` records a failure until the next refresh.
2. ✅ **Set up and join actions** — wrap `setupSync` and `joinSync`.
   - Setup is tried without an invite code; `invite_required` makes the form ask for one.
   - Setup returns the key code for the dialog. The first sync runs after the dialog is closed; join syncs straight away.
   - The server requires a device label and the UX has no field for one, so derive it from the browser and platform.
   - Delivered as `setUpNewUser` (returns `null` when an invite is needed) and `joinExistingUser` in `actions/join-sync.ts`. `run-exclusive.ts` allows one operation at a time. Setup refuses to replace stored credentials, and a malformed user id is reported as `registration_rejected`. Joining runs the first sync itself; after setup, the key dialog starts it (task 9).
3. ✅ **Sync and recover actions** — wrap `startSync` and `recoverSync` with the library functions.
   - Conflicts go to the store; the action resumes with the user's choices. Cancelling drops the sync with nothing written or pushed.
   - Only one sync runs at a time, and it carries on if the user leaves Settings.
   - Call `loadLibrary()` after any merge, including one that ends in `PartialMergeError` or a failed push, because books may already have been added.
   - Delivered as `syncNow`, `resync` and `answerConflicts` in `actions/run-sync.ts`. The action waits for `answerConflicts(choices)`; `answerConflicts(null)` cancels.
4. ✅ **Invite action** — returns the code and expiry from `invites()`. The code is not stored. Delivered as `createInvite` in `actions/create-invite.ts`. `runExclusive` marks the device expired for every action, not only a sync.
5. ✅ **Failure messages** — one message for each case. Delivered as `failureMessage(error)` in `src/features/sync/utils/`; it returns `null` for `expired`.

| Case                               | What the user is told                                               |
| ---------------------------------- | ------------------------------------------------------------------- |
| `network`                          | The connection dropped; try again                                   |
| `expired`                          | No error; the section switches to Resync                            |
| `rejoin`                           | Join this device again with the user id and key (user id filled in) |
| `key_mismatch`                     | The key doesn't match; get it from another registered device        |
| `unreadable`                       | The synced copy can't be read; the app may need updating            |
| `partial_merge`                    | Some books couldn't be restored, so nothing was uploaded            |
| `server`, or anything unrecognised | Something went wrong; try again                                     |
| `invite_invalid`                   | The invite code isn't valid                                         |
| `registration_rejected`            | The user id or key is wrong, without saying which                   |
| `KeyCodeError`                     | The typo message it already carries                                 |

6. ✅ **Tests** — every path in the UX flow diagram, state after a reload, each row above, cancelling a conflict, and a second sync press while one is running. `src/features/sync/__tests__/sync-flow.test.ts` runs the real actions, store, engine and encryption against a fake server; the rest sit beside the code they cover.

### Done Criteria

✅ The sync state machine is fully driven by actions, correct with no UI attached yet.

---

## Day 2 — Settings UI

7. ✅ **`sync-section.tsx`** — its own Settings section, rendered by `settings-screen.tsx`.
   - **Not set up:** "Set up sync" and "I already use sync on another device".
   - **Healthy:** last synced time and device count, "Sync now", user id with a copy button, "Show encryption key", "Invite someone".
   - **Expired:** "sync hasn't worked since [time]" and "Resync".
   - Delivered in `src/features/sync/components/`, above Backup & Restore. "Sync now", "Resync" and copying the user id work.
8. ✅ **Setup and join forms** — invite code field only when required; user id and encryption key fields for joining. Labelled inputs, with errors shown beside the field and announced.
   - Delivered as `InviteForm` and `JoinForm` in `components/sync-forms.tsx`, opened inside the section. A failure that isn't about one field shows below both. The join form also opens, user id filled in, when a sync fails with `rejoin`.
   - `joinExistingUser` takes an `onJoined` callback, so a refused join shows in the form and a failed first sync shows as a toast.
9. ✅ **Encryption key dialog** — the key, a copy button and the warning that it can't be recovered. Closes only through an explicit "I've saved it" button, not Escape or an outside click.
   - "Show encryption key" opens the same dialog on a synced device, reading the stored key, with an ordinary close button. This covers a tab closed before the key was saved, and adding a device later.
   - Delivered as `EncryptionKeyDialog`. After setup, "I've saved it" starts the first sync. The copy result shows inside the dialog, because screen readers can't reach a toast while a dialog is open.
10. ✅ **Invite dialog** — the code, a copy button and the date it lapses. Delivered as `InviteDialog`; it and `EncryptionKeyDialog` share `CodeDialog`, which holds the copy button and its result.
11. ✅ **Conflict dialog** — `BackupConflictDialog` is reused for sync, which passes `takeLabel` ("Use the synced position"); restore keeps "Use backup's".
12. ✅ **Block overlapping work** — disable Export, Import and "Delete all" during a sync, and "Sync now" during those.
    - Export, Import and "Delete all" also block each other. Setup, joining and "Resync" are blocked like "Sync now", since each leads to a sync. "Delete all" blocks the rest by being a modal dialog.
    - `backup-store.ts` holds the export and import state, so it survives leaving Settings.
    - With sync set up, the "Delete all" confirmation says the next sync brings the library back.
13. ✅ **Audit fixes in `settings-screen.tsx`** — version line contrast (P1: 3.12:1 light, 3.74:1 dark, needs 4.5:1) and names for the two progress bars (P2). The version line uses `text-muted-foreground` at full opacity (8.94:1 light, 8.37:1 dark); the bars are named "Storage space used" and "Search index rebuild".
14. ✅ **Tests** — one rendering test per state; both key dialog copy results (copied, clipboard refused) and its warning; each copy button has a distinct accessible name, since Diagnostics already has a "Copy". The copy button names are checked in `settings-screen.test.tsx`; the rest sit beside the sync components.

### Done Criteria

✅ Settings correctly reflects all three states and the key dialog behaves as specified.

---

## Day 3 — Manual Export/Import Encryption

15. ✅ **Passphrase encryption** — in `services/backup/`, wrapping the existing `encryptArchive`/`decryptArchive`. Delivered as `encryptWithPassphrase`, `decryptWithPassphrase` and `isPassphraseEncrypted` in `passphrase-encryption.ts`.
    - Derive the key with the browser's built-in PBKDF2-SHA-256 and a random salt per file. No new package.
    - File layout: a Librune marker, format version, salt, then the existing envelope. The marker is how import tells an encrypted backup from a plain ZIP or an unrelated file. The sync archive format is unchanged.
16. ✅ **Export option** — an "Encrypt with a passphrase" checkbox on the Export row, with a suggested passphrase the user can copy or replace, a confirm field, and a warning that a forgotten passphrase can't be recovered. Off by default; unencrypted export is unchanged. Delivered as `ExportForm` in `features/library/components/`; encrypted files are named `.librune`.
17. ✅ **Import prompt** — a marked file opens a passphrase prompt, then follows the normal restore, conflicts included. A wrong passphrase shows its own message and keeps the prompt open. The file picker accepts the encrypted extension. Delivered as `PassphraseDialog` in `features/library/components/`. The message also mentions a damaged file, since decryption fails the same way for both.
18. ✅ **Tests** — encrypted round trip restores the library; a wrong passphrase is distinct from "not a Librune backup"; plain backups still import; truncated and unrelated files still give the existing error. The full path runs in `use-backup-round-trip.test.ts`. An encrypted file cut short after its header reports a wrong passphrase, because decryption can't tell the two apart.

### Done Criteria

✅ Manual backups can optionally be encrypted, independent of whether sync is ever turned on.

---

## Day 4 — Integration

19. ✅ **Browser test against the real handlers** — `e2e/sync.spec.ts`. The dev server serves `/api` from the real handlers over an in-process database and in-memory storage (`backend/dev/vite-dev-api.ts`). That database is shared by every test on the server and only its first setup needs no invite code, so the test runs at desktop size only. `POST /dev-expire/<device id>`, on the dev server only, ages the device row.
    - Covers: set up, save the key, sync, reach expiry (by ageing the device row), recover. The library is emptied before recovering, so the book can only come back from the synced copy.
    - One device only. The two-device test is Sprint 6 Day 1.
20. ✅ **Live check on production** — after merge and deploy, since preview deployments have no database or storage and `vite dev` uses stand-ins for both. Run in two different browsers on one computer.
    - Set up and sync from a real browser page. This is the first real use of the storage CORS rule, including reading `ETag`.
    - Confirm `deviceCount` appears after a sync.
    - Production has no users after the Sprint 2 check, so this creates the first, uninvited one. Use the account you intend to keep.
21. ✅ **Accessibility and design pass** — keyboard and focus order through each form and dialog, both themes, mobile width; then re-run `/impeccable audit`. Findings and what was not covered are in `docs/AUDIT_REPORT.md`.
22. ✅ **Invite link** — the invite dialog copies a link, `/invite#invite=<code>`, or the code. The link opens Settings with the setup form filled in; setting up still takes a press.
    - `invite-screen.tsx` moves the code out of the address. Being after the `#`, it isn't sent to the server either.
    - On a device that already syncs, the link opens Settings and says so.
    - On an iPhone a link opens in Safari, which doesn't share data with the installed app, so the code stays available to enter there.

### Done Criteria

✅ A user can turn sync on, sync a real device, and recover from expiry — entirely through the app UI. Recovery from expiry is covered by the browser test (task 19), not on production.

---

# Audit reconciliation

`/impeccable audit` on 2026-12-14 covered Settings and the backup dialogs: 19/20, one P1 and one P2. Both are in task 13. The pages were not rendered; task 21 covers that.

# Open questions

Each has a default that applies unless you say otherwise.

- **Encrypted file extension** — default `.librune`, because the file is no longer a ZIP. Needs checking in the iOS file picker.
- **Passphrase rules** — any non-empty passphrase, with one suggested and no strength meter.
- **"Delete all" while sync is set up** — the next sync brings the library back. The confirmation text says so when sync is on.

# Deferred / Out of Scope

- **Two-device browser test and full failure-path verification** — Sprint 6 Days 1–2.
- **Documentation updates** — Sprint 6 Day 3. `.agents/context/PRODUCT.md` already covers sync.
- **Turning sync off, removing a device, and deleting an account** — Sprint 5.
- **Key file** for joining a device — Sprint 5.
- **Regenerating the encryption key** — for a leaked key. Needs a server endpoint to replace the registration proof, and a way to remove devices, to be useful.
- **Lost `setup` response** — leaves a user no device holds. If it happens to the first user, setup then asks for an invite nobody can create, and the database needs a manual fix.
- **Books deleted on one device return on the next sync** — the merge only adds.
- **Preview deployment variables and CORS origins** — the live check uses production.
