---
name: gitnexus-area-actions
description: "Skill for the Actions area of LeaderBoard. 6 symbols across 5 files."
---

# Actions

6 symbols | 5 files | Cohesion: 50%

## When to Use

- Working with code in `src/`
- Understanding how AdminQuizPage, AdminLayout, getSessionUid work
- Modifying actions-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/lib/actions/auth.ts` | getSessionUid, verifySession |
| `src/app/(admin-auth)/admin/quiz/[id]/page.tsx` | AdminQuizPage |
| `src/app/(admin-auth)/layout.tsx` | AdminLayout |
| `src/lib/quiz/server/auth.ts` | getAdminSession |
| `src/lib/quiz/server/quizzes.ts` | getAdminQuizDetail |

## Entry Points

Start here when exploring this area:

- **`AdminQuizPage`** (Function) — `src/app/(admin-auth)/admin/quiz/[id]/page.tsx:8`
- **`AdminLayout`** (Function) — `src/app/(admin-auth)/layout.tsx:3`
- **`getSessionUid`** (Function) — `src/lib/actions/auth.ts:12`
- **`verifySession`** (Function) — `src/lib/actions/auth.ts:7`
- **`getAdminSession`** (Function) — `src/lib/quiz/server/auth.ts:61`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `AdminQuizPage` | Function | `src/app/(admin-auth)/admin/quiz/[id]/page.tsx` | 8 |
| `AdminLayout` | Function | `src/app/(admin-auth)/layout.tsx` | 3 |
| `getSessionUid` | Function | `src/lib/actions/auth.ts` | 12 |
| `verifySession` | Function | `src/lib/actions/auth.ts` | 7 |
| `getAdminSession` | Function | `src/lib/quiz/server/auth.ts` | 61 |
| `getAdminQuizDetail` | Function | `src/lib/quiz/server/quizzes.ts` | 112 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `AdminQuizPage → Cn` | cross_community | 4 |
| `AdminQuizPage → AppError` | cross_community | 4 |
| `GET → AppError` | cross_community | 4 |
| `POST → GetAdminSession` | cross_community | 3 |
| `AdminQuizPage → SerializeTimestamp` | cross_community | 3 |
| `POST → GetAdminSession` | cross_community | 3 |
| `GET → GetAdminSession` | cross_community | 3 |
| `GET → SerializeTimestamp` | cross_community | 3 |
| `POST → GetAdminSession` | cross_community | 3 |
| `PUT → GetAdminSession` | cross_community | 3 |

## How to Explore

1. `context({name: "AdminQuizPage"})` — see callers and callees
2. `query({search_query: "actions"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
