---
name: gitnexus-area-server
description: "Skill for the Server area of LeaderBoard. 66 symbols across 32 files."
---

# Server

66 symbols | 32 files | Cohesion: 76%

## When to Use

- Working with code in `src/`
- Understanding how POST, POST, GET work
- Modifying server-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/lib/quiz/server/quizzes.ts` | createQuiz, commitImportPreview, commitInBatches, deleteQuiz, publishQuizVersion (+5) |
| `src/lib/quiz/server/lobby.ts` | createQuizRun, getJoinMetadataByToken, joinQuizWithToken, patchRosterStudent, rotateRunJoinToken (+2) |
| `src/lib/quiz/server/http.ts` | handleApiError, jsonError, jsonOk, parseJsonBody, zodFieldErrors (+1) |
| `src/lib/quiz/server/auth.ts` | requireAdminSession, requireOriginCheck, requireStudentAuth, setAdminSessionCookie, createAdminSessionCookie |
| `src/app/api/admin/quizzes/[quizId]/route.ts` | DELETE, GET, PATCH |
| `src/lib/quiz/server/rate-limit.ts` | checkLocalRateLimit, enforceRateLimit, getClientIp |
| `src/lib/quiz/server/tokens.ts` | buildJoinUrl, generateJoinToken, hashJoinToken |
| `src/app/api/admin/quizzes/route.ts` | GET, POST |
| `src/app/api/auth/admin/session/route.ts` | DELETE, POST |
| `src/lib/quiz/server/runs.ts` | controlQuizRun, getHostRunDetails |

## Entry Points

Start here when exploring this area:

- **`POST`** (Function) — `src/app/api/admin/quizzes/[quizId]/imports/commit/route.ts:5`
- **`POST`** (Function) — `src/app/api/admin/quizzes/[quizId]/imports/preview/route.ts:5`
- **`GET`** (Function) — `src/app/api/admin/quizzes/[quizId]/imports/template/route.ts:6`
- **`POST`** (Function) — `src/app/api/admin/quizzes/[quizId]/publish/route.ts:5`
- **`PUT`** (Function) — `src/app/api/admin/quizzes/[quizId]/questions/route.ts:5`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `AppError` | Class | `src/lib/quiz/server/http.ts` | 9 |
| `POST` | Function | `src/app/api/admin/quizzes/[quizId]/imports/commit/route.ts` | 5 |
| `POST` | Function | `src/app/api/admin/quizzes/[quizId]/imports/preview/route.ts` | 5 |
| `GET` | Function | `src/app/api/admin/quizzes/[quizId]/imports/template/route.ts` | 6 |
| `POST` | Function | `src/app/api/admin/quizzes/[quizId]/publish/route.ts` | 5 |
| `PUT` | Function | `src/app/api/admin/quizzes/[quizId]/questions/route.ts` | 5 |
| `DELETE` | Function | `src/app/api/admin/quizzes/[quizId]/route.ts` | 39 |
| `GET` | Function | `src/app/api/admin/quizzes/[quizId]/route.ts` | 9 |
| `PATCH` | Function | `src/app/api/admin/quizzes/[quizId]/route.ts` | 23 |
| `POST` | Function | `src/app/api/admin/quizzes/[quizId]/runs/[runId]/control/route.ts` | 5 |
| `GET` | Function | `src/app/api/admin/quizzes/[quizId]/runs/[runId]/export/route.ts` | 5 |
| `PATCH` | Function | `src/app/api/admin/quizzes/[quizId]/runs/[runId]/roster/[uid]/route.ts` | 5 |
| `GET` | Function | `src/app/api/admin/quizzes/[quizId]/runs/[runId]/roster/route.ts` | 4 |
| `POST` | Function | `src/app/api/admin/quizzes/[quizId]/runs/[runId]/rotate-token/route.ts` | 4 |
| `POST` | Function | `src/app/api/admin/quizzes/[quizId]/runs/route.ts` | 5 |
| `GET` | Function | `src/app/api/admin/quizzes/route.ts` | 5 |
| `POST` | Function | `src/app/api/admin/quizzes/route.ts` | 15 |
| `DELETE` | Function | `src/app/api/auth/admin/session/route.ts` | 32 |
| `POST` | Function | `src/app/api/auth/admin/session/route.ts` | 12 |
| `POST` | Function | `src/app/api/quiz/[quizId]/[runId]/answers/route.ts` | 6 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `POST → NormalizeOptionText` | cross_community | 5 |
| `GET → BuildDefaultTeamNames` | cross_community | 5 |
| `GET → CompareTeams` | cross_community | 5 |
| `GET → TeamsHaveEqualMetric` | cross_community | 5 |
| `AdminQuizPage → AppError` | cross_community | 4 |
| `POST → NormalizeHeaderName` | cross_community | 4 |
| `POST → ValidateXlsxZipBuffer` | cross_community | 4 |
| `GET → EscapeFormulaCell` | cross_community | 4 |
| `GET → BuildDefaultTeamNames` | cross_community | 4 |
| `HostRunPage → AppError` | cross_community | 4 |

## How to Explore

1. `context({name: "POST"})` — see callers and callees
2. `query({search_query: "server"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
