# Sprint status index

One line per sprint, so "is sprint N done" is answerable without opening
`central-docs/`. Each phase's `SPRINT-*-TASKS.md` is the source of truth
for what "done" means for that sprint (Done Criteria at the end of each
day's section) — this file only rolls that up, one table per phase.

## Development Phase

| Sprint | Focus                              | Status      | Task list                                                  |
| ------ | ---------------------------------- | ----------- | ---------------------------------------------------------- |
| 3      | Reader performance & stability     | ✅ Complete | [SPRINT-03-TASKS.md](development-phase/SPRINT-03-TASKS.md) |
| 4      | Library system                     | ✅ Complete | [SPRINT-04-TASKS.md](development-phase/SPRINT-04-TASKS.md) |
| 5      | Theming & typography               | ✅ Complete | [SPRINT-05-TASKS.md](development-phase/SPRINT-05-TASKS.md) |
| 6      | Search                             | ✅ Complete | [SPRINT-06-TASKS.md](development-phase/SPRINT-06-TASKS.md) |
| 7      | Library organization & collections | ✅ Complete | [SPRINT-07-TASKS.md](development-phase/SPRINT-07-TASKS.md) |
| 8      | Production polish                  | ✅ Complete | [SPRINT-08-TASKS.md](development-phase/SPRINT-08-TASKS.md) |

Sprints 1-2 predate this repo's `SPRINT-NN-TASKS.md` convention; see
`central-docs/06 - Implementation/Sprint - 02B – Implementation Status.md`.

## Feature Phase 1 — Sync & Cross-Device

Sprint numbering restarts at 1 within this phase; task lists land under
`feature-phase-1/` as sprints are kicked off (see
`central-docs/09 - Feature Phase 1 - Sync & Cross-Device/06 - Implementation/`).

| Sprint | Focus                          | Status              | Task list                                                                      |
| ------ | ------------------------------ | ------------------- | ------------------------------------------------------------------------------ |
| 1      | Backend foundation             | ✅ Complete         | [SPRINT-1-TASKS.md](feature-phase-1/SPRINT-1-TASKS.md)                         |
| 2      | Encryption & archive transport | ✅ Complete         | [SPRINT-2-TASKS.md](feature-phase-1/SPRINT-2-TASKS.md)                         |
| 3      | Client sync engine             | ✅ Complete         | [SPRINT-3-TASKS.md](feature-phase-1/SPRINT-3-TASKS.md)                         |
| 4      | Sync feature & Settings UI     | ✅ Complete         | [SPRINT-4-TASKS.md](feature-phase-1/SPRINT-4-TASKS.md)                         |
| 4      | Audit fixes                    | 🟡 Phone check left | [SPRINT-4-AUDIT-FIXES-TASKS.md](feature-phase-1/SPRINT-4-AUDIT-FIXES-TASKS.md) |
| 5      | Account & device management    | ⬜ Not started      | [SPRINT-5-TASKS.md](feature-phase-1/SPRINT-5-TASKS.md)                         |

---

Update the relevant table's Status column whenever a sprint's last day is
marked done — see `sprint-workflow`'s "Completing a task" step.
