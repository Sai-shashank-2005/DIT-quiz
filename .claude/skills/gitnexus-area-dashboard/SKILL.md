---
name: gitnexus-area-dashboard
description: "Skill for the Dashboard area of LeaderBoard. 3 symbols across 3 files."
---

# Dashboard

3 symbols | 3 files | Cohesion: 80%

## When to Use

- Working with code in `src/`
- Understanding how handleLogout, clearSession, clearAdminSessionCookie work
- Modifying dashboard-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/app/(admin-auth)/admin/dashboard/page.tsx` | handleLogout |
| `src/lib/actions/auth.ts` | clearSession |
| `src/lib/quiz/server/auth.ts` | clearAdminSessionCookie |

## Entry Points

Start here when exploring this area:

- **`handleLogout`** (Function) — `src/app/(admin-auth)/admin/dashboard/page.tsx:19`
- **`clearSession`** (Function) — `src/lib/actions/auth.ts:17`
- **`clearAdminSessionCookie`** (Function) — `src/lib/quiz/server/auth.ts:56`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `handleLogout` | Function | `src/app/(admin-auth)/admin/dashboard/page.tsx` | 19 |
| `clearSession` | Function | `src/lib/actions/auth.ts` | 17 |
| `clearAdminSessionCookie` | Function | `src/lib/quiz/server/auth.ts` | 56 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `HandleLogout → ClearAdminSessionCookie` | intra_community | 3 |

## How to Explore

1. `context({name: "handleLogout"})` — see callers and callees
2. `query({search_query: "dashboard"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
