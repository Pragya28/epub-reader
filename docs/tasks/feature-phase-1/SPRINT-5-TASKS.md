# Feature Phase 1 · Sprint 5 — Task List (Gap Analysis vs Codebase)

Generated 2026-12-29 by comparing `central-docs/09 - Feature Phase 1 - Sync & Cross-Device/06 - Implementation/Sprint - 05 Account & Device Management.md` against the current codebase, with findings from `docs/AUDIT_REPORT.md`.

Legend: ✅ done · 🟡 partial · ❌ missing

---

# Baseline (what already exists going in)

- **Server:** `setup`, `register`, `recover`, `invites`, `pull`, `push`. Nothing lists or removes a device, or deletes an account.
- **Blob store:** `signPut`, `signGet`, `etag`. No delete, in the real store, `backend/tests/memory-blob.ts` or `backend/dev/vite-dev-api.ts`.
- **Schema:** deleting a user cascades to `sync_state`, `devices` and the invites it created. `invites.used_by` has no cascade. `users.invited = false` marks the first user, and at most one such row can exist.
- **Auth:** every successful `authenticate()` bumps `last_seen_at` and may rotate the token.
- **Client:** `clearCredentials()` and `resetLibrary()` exist. `invalid_credentials` means "join again". The device count is stored from the last push only.
- **UI:** `CodeDialog` (encryption key and invite), `JoinForm`, `downloadBlob`, `alert-dialog`, `radio-group`. `features/pwa/components/install-banner.tsx` is the existing banner.

## Constraints for this sprint

- Endpoints are `api/<name>.ts` one-line re-exports. The dev server only matches lowercase single words, and Vercel's Hobby plan allows 12 functions; six are used. Group related operations in one endpoint with an action field, as `push` does with `step`: `devices`, `account`, `access`.
- Each database change is one SQL statement (HTTP driver, no interactive transactions). Schema changes are a new numbered migration.
- `src/` takes types only from `contracts/`.
- Never log the key code, token, invite code, request secret or a raw IP address.

---

## Day 1 — Server

1. ✅ **List devices** — label, first seen, last seen, which one is calling, and whether the caller is the first user (the client needs that for tasks 16 and 17). Delivered as `POST /api/devices` with `{ action: "list" }`, oldest device first.
2. ✅ **Reading without counting as activity** — a check in `auth.ts` that accepts the current or previous token and rejects an expired device, but writes nothing: no `last_seen_at` bump, no rotation. Used by the device list and by the access-request list, which the app calls on every open. Delivered as `peek`, passed to `withAuth`; the device list uses it, and the access-request list takes it in task 17.
3. ✅ **Remove a device** — deletes its row, limited to the caller's own user. Removing the calling device is allowed. Delivered as `{ action: "remove", deviceId }` on `/api/devices`. It counts as activity, and answers the same when there was nothing to remove.
4. ✅ **"Removed" error code** — a new `device_removed` code when no row has that device id, in `authenticate()` and `recover`. Rows are deleted only by removal and account deletion, so no tombstone is needed. `invalid_credentials` stays for a token mismatch. An older cached client reads the new code as a generic error. Delivered. Until tasks 8 and 13, the client treats it as "join again", as before.
5. ✅ **Delete account** — add `delete` to `BlobStore` and all three stores. Delete the archive first, so a failure can be retried, then in one statement the invites this user redeemed and the user row. Delivered as `POST /api/account` with `{ action: "delete" }`. Old versions of the archive are task 6.
6. ✅ **The bucket keeps no old copies** — on Backblaze, deleting an object through the S3 API hides it and older versions stay, and each sync's overwrite leaves one behind. Check the bucket's lifecycle setting and the key's delete permission; record both in `docs/infra-migration/blob-storage.md`. The setting is changed in the Backblaze console. Delivered: the bucket keeps only the last version, and the key has `writeFiles` and `deleteFiles`. Still to see on production: an archive deleted by the app is gone after the daily run.
7. ✅ **Tests** — one user can't list or remove anything of another's; a removed device's token and recovery are refused; listing moves neither `last_seen_at` nor the token; deleting an invited user and the first user both succeed and leave no rows or archive. Delivered in `backend/handlers/__tests__/devices.test.ts`, `account.test.ts` and `recover.test.ts`.

### Done Criteria

✅ The three operations work against the real handlers.

---

## Day 2 — Client

8. ❌ **Wrappers and state** — `sync-api.ts` functions, the `device_removed` code and failure, and the first-user flag in the credentials and `sync-store`.
9. ❌ **Device list** — in the Sync section, with "Remove" on each device and this one marked. Loading it refreshes the device count when Settings opens. It doesn't go through `runExclusive`, so it never blocks "Sync now". Old rows from re-joins show with their last-seen date; the count stays "seen in the last 7 days", as `push` reports it.
10. ❌ **Keep or delete the library** — one dialog shared by tasks 11–13. "Delete it" calls `resetLibrary()`. "Keep" warns that the next user set up on this device receives these books on its first sync.
11. ❌ **Stop syncing on this device** — remove on the server, clear credentials, ask keep-or-delete. A failed server call (offline, expired) doesn't stop the local part. Setup and join are then available.
12. ❌ **Delete account** — a confirmation naming what is lost, then keep-or-delete. Needs a connection, and a token that hasn't expired. For the first user it warns that the next person to reach the app can set up without an invite.
13. ❌ **Removed elsewhere** — on `device_removed` from any call, clear credentials and ask keep-or-delete. The dialog appears wherever the user is, since a sync carries on after leaving Settings.
14. ❌ **Key file** — "Download as file" in the encryption key dialog (`CodeDialog` is shared with invites, so the button is optional there), and "Choose key file" in the join form, filling both fields. Plain text with no passphrase, with a warning that anyone holding it can join and read the library. Typing still works.
15. ❌ **Tests** — each path with both answers; switching from one user to another; a key file downloaded from setup and from "Show encryption key", a chosen file filling both fields, and an unrelated file showing an error.

### Done Criteria

❌ Each action can be completed from Settings.

---

## Day 3 — Access Requests

16. ❌ **Direct invites limited to the first user** — `handleInvites` refuses others, and "Invite someone" is hidden for them. Existing invite tests that use an invited user change with it.
17. ❌ **Server** — a migration for `access_requests` and an `access` endpoint: request, status, list, decide. Request and status need no login; list and decide are first-user only. Store only hashes of the secret and the IP address.
    - One request per device id (asking again returns the existing one), 20 pending at most, 3 a day per IP.
    - Approving turns the stored hash into a normal 7-day invite, so `setup` accepts the secret unchanged.
    - A new request first deletes stale rows: pending or declined after 30 days, approved once used or lapsed. Status and list ignore stale rows. No scheduled job.
18. ❌ **Client request** — the invite form says sync is invite-only and offers "Request access", asking for a name. The device creates a secret in the invite-code form and keeps it. The generator in `backend/auth/invite-code.ts` can't be imported from `src/`, so the client has its own.
19. ❌ **Decide** — the first user sees pending requests in Settings with "Approve" and "Decline".
20. ❌ **Banners** — dismissable, at the top of the app. Requester: "Sync access requested", then "Sync access approved" with "Set up sync", or "Sync request declined" once. First user: the number waiting. Checked on opening: the requester only while a request is pending, the first user every time. A failed check shows nothing.
21. ❌ **Tests** — request, approve and set up; request and decline; each limit; a second request from one device; only the first user can list, decide or invite; each kind of stale row is removed and never shown.

### Done Criteria

❌ Someone without an invite can get one and set up sync without any code changing hands.

---

## Day 4 — Verification

22. ❌ **Browser test** — remove a device, switch user, delete an account, request and approve access. The dev database is shared by every test on the server and only one user can be uninvited, so this must not delete or depend on the first user that `e2e/sync.spec.ts` creates, unless the two run in order.
23. ❌ **Docs** — `04 - Client UX & Flow`, `03 - Auth & Security`, `05 - Open Questions & Non-Goals` (it lists user management as a non-goal) and `.agents/context/PRODUCT.md`.
24. ❌ **Accessibility pass** — the new list, dialogs, banners and file picker: keyboard, focus, both themes, high contrast, mobile width. Then `/impeccable audit`.

### Done Criteria

❌ The specs describe what shipped.

---

# Audit reconciliation

The findings come from `docs/AUDIT_REPORT.md` of 2026-12-25 (commit `8a2f7ce`). The high-contrast, short-screen, large-text header and failed-import focus findings are fixed in `4aa09f8`. What remains is listed under Deferred. No audit has covered this sprint's new surfaces; task 24 does.

# Open questions

Each has a default that applies unless decided otherwise.

- **A removed device still holds the encryption key** and can join again — accept, and say so when removing.
- **Deleting the first user** lets the next person set up without an invite and become the first user — allow, with a warning.
- **Stopping sync discards this device's copy of the key** — the confirmation says to save it first, and says so more strongly when it is the only device listed.
- **Removing another person's access** is not included.
- **Nobody is notified outside the app.** A requester has to reopen it in the same browser.
- **The device id and daily limit only slow abuse;** the 20-pending cap is the backstop.

# Deferred / Out of Scope

- **Real-phone check of text size and pinch zoom** — open in `SPRINT-4-AUDIT-FIXES-TASKS.md`.
- **Library draws every book at once** (audit P3) — nothing to do until the library reaches several hundred books.
- **A new encryption key** to lock out a removed device or a leaked key.
- **An upload link issued just before account deletion** works for up to 5 minutes and can leave an archive with no owner.
- **Two-device browser test and full failure-path verification** — Sprint 6.
