---
name: gitnexus-area-e2e
description: "Skill for the E2e area of LeaderBoard. 5 symbols across 2 files."
---

# E2e

5 symbols | 2 files | Cohesion: 100%

## When to Use

- Working with code in `e2e/`
- Understanding how adminLogin, createEvent, createEventWithParticipant work
- Modifying e2e-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `e2e/stem-score.spec.ts` | adminLogin, createEvent, createEventWithParticipant |
| `e2e/csv-import.spec.ts` | adminLogin, createEventAndImport |

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `adminLogin` | Function | `e2e/stem-score.spec.ts` | 6 |
| `createEvent` | Function | `e2e/stem-score.spec.ts` | 13 |
| `createEventWithParticipant` | Function | `e2e/stem-score.spec.ts` | 27 |
| `adminLogin` | Function | `e2e/csv-import.spec.ts` | 5 |
| `createEventAndImport` | Function | `e2e/csv-import.spec.ts` | 12 |

## How to Explore

1. `context({name: "adminLogin"})` — see callers and callees
2. `query({search_query: "e2e"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
