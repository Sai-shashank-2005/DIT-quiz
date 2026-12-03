---
name: gitnexus-area-runid
description: "Skill for the [runId] area of LeaderBoard. 5 symbols across 1 files."
---

# [runId]

5 symbols | 1 files | Cohesion: 73%

## When to Use

- Working with code in `src/`
- Understanding how interval, handleRemoveStudent, handleTeamChange work
- Modifying [runid]-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx` | interval, handleRemoveStudent, handleTeamChange, refresh, sendControl |

## Entry Points

Start here when exploring this area:

- **`interval`** (Function) — `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx:110`
- **`handleRemoveStudent`** (Function) — `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx:176`
- **`handleTeamChange`** (Function) — `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx:152`
- **`refresh`** (Function) — `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx:86`
- **`sendControl`** (Function) — `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx:116`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `interval` | Function | `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx` | 110 |
| `handleRemoveStudent` | Function | `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx` | 176 |
| `handleTeamChange` | Function | `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx` | 152 |
| `refresh` | Function | `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx` | 86 |
| `sendControl` | Function | `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx` | 116 |

## How to Explore

1. `context({name: "interval"})` — see callers and callees
2. `query({search_query: "[runid]"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
