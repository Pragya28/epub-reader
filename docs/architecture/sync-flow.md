# How sync works

Sync copies your whole library between devices through a server that can't read it. You press a button; the app downloads the shared copy, merges it with this device's library, and uploads the result.

Everything below exists except the parts marked **(planned)**, which Sprint 4 is building: see [SPRINT-4-TASKS.md](../tasks/feature-phase-1/SPRINT-4-TASKS.md).

## 1. The pieces

A button press goes down through the layers; the result comes back up through the store.

```mermaid
flowchart TD
  UI["Settings: Sync section (planned)<br/>buttons, forms, dialogs"]
  Actions["Actions: src/features/sync/actions<br/>what each button does"]
  Store["Store: src/features/sync/store<br/>what the screen shows"]
  Engine["Sync engine: src/services/sync<br/>server calls, encrypt, decrypt"]
  Library["Backup and restore: src/features/library/actions<br/>export, read, merge"]
  Saved[("localStorage<br/>user id, key, token, last synced")]
  Server["Server: api/ and backend/<br/>checks the token, signs URLs"]
  DB[("Postgres<br/>users, devices, invites")]
  Blob[("Blob storage<br/>one encrypted library per user")]

  UI -->|press| Actions
  Store -->|show| UI
  Actions -->|update| Store
  Actions -->|run| Engine
  Actions -.->|"hands over"| Library
  Engine <--> Saved
  Saved -->|refresh| Store
  Engine -->|small requests| Server
  Server --> DB
  Engine <-->|encrypted library| Blob
```

The engine doesn't import the backup and restore code. The sync action passes it in.

## 2. What the user sees

The device is always in exactly one state.

```mermaid
stateDiagram-v2
  state "Not set up" as none
  state "Working" as ok
  state "Expired" as old

  [*] --> none
  none --> ok: Set up or join
  ok --> old: Idle for a week
  old --> ok: Resync
```

- **Sync now** keeps the device in Working.
- **Expired** starts a week after the last sync, or as soon as the server says so.
- **Resync** gets a new token and syncs. If the server no longer knows this device, you join again with the user id and key.

## 3. Starting sync

There are two ways in, and both end with a first sync. Joining starts it by itself; after setup, closing the key dialog starts it.

```mermaid
flowchart TD
  Start{"Already use sync<br/>on another device?"}

  Start -->|No| Setup["setUpNewUser<br/>makes a new encryption key"]
  Setup --> Invite{"Does the server<br/>want an invite?"}
  Invite -->|Yes| Ask["Ask for the invite code"]
  Ask --> Setup
  Invite -->|No| Key["Show the key to save<br/>(planned)"]

  Start -->|Yes| Join["joinExistingUser<br/>user id and key"]
  Join --> Right{"Are both right?"}
  Right -->|No| Again["Say one of them is wrong"]
  Again --> Join

  Key --> First["First sync"]
  Right -->|Yes| First
```

## 4. One sync

`startSync` does the first half and stops, so the user can answer any conflicts. `finish` does the second half.

```mermaid
sequenceDiagram
  actor You
  participant App as Sync action
  participant Engine as Sync engine
  participant Server
  participant Blob as Blob storage

  You->>App: Sync now
  App->>Engine: startSync
  Engine->>Server: pull
  Server-->>Engine: download link, or nothing yet
  opt a shared copy exists
    Engine->>Blob: download
    Blob-->>Engine: encrypted library
    Engine->>Engine: decrypt and compare
  end
  Engine-->>App: conflicts
  opt same book, different chapter
    App->>You: keep this device's place, or take the other?
    You-->>App: choices
  end
  App->>Engine: finish(choices)
  Engine->>Engine: merge, export, encrypt
  Engine->>Server: push, step 1
  Server-->>Engine: upload link
  Engine->>Blob: upload
  Engine->>Server: push, step 2 (confirm)
  Server-->>Engine: last synced, device count
```

If anything fails before the confirm, "last synced" doesn't change, and pressing Sync now again is safe. If some books can't be merged, nothing is uploaded.

## 5. The secrets

| Name           | What it does                               | Does the server get it?                                   |
| -------------- | ------------------------------------------ | --------------------------------------------------------- |
| User id        | Says whose library it is; not secret       | Yes                                                       |
| Encryption key | Locks and unlocks the library              | Never. It gets a one-way proof made from it               |
| Token          | Proves this device may sync; changes often | It creates the token, and stores only a hash              |
| Invite code    | Lets one new person start using sync       | It creates the code, and stores only a hash; lasts 7 days |
