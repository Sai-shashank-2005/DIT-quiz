---
name: gitnexus-area-ui
description: "Skill for the Ui area of LeaderBoard. 61 symbols across 30 files."
---

# Ui

61 symbols | 30 files | Cohesion: 77%

## When to Use

- Working with code in `src/`
- Understanding how DashboardClient, DashboardPage, QuizWorkspace work
- Modifying ui-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/components/ui/dialog.tsx` | Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader (+3) |
| `src/components/ui/card.tsx` | Card, CardContent, CardHeader, CardTitle, CardAction (+2) |
| `src/components/ui/sheet.tsx` | SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetOverlay (+2) |
| `src/components/admin/question-manager.tsx` | QuestionManager, move, remove, updateAt, updateOption |
| `src/app/(admin-auth)/admin/quiz/[id]/quiz-workspace.tsx` | QuizWorkspace, handlePublish, refreshDetail |
| `src/components/admin/question-import.tsx` | QuestionImportDialog, handleCommit, resetState |
| `src/components/quiz/question-view.tsx` | QuestionView, getStableRequestId, handleSubmit |
| `src/hooks/use-auth.ts` | useAuth, unsubscribe |
| `src/hooks/use-server-clock.ts` | useCountdown, useServerClock |
| `src/app/(admin-auth)/admin/dashboard/dashboard-client.tsx` | DashboardClient |

## Entry Points

Start here when exploring this area:

- **`DashboardClient`** (Function) — `src/app/(admin-auth)/admin/dashboard/dashboard-client.tsx:26`
- **`DashboardPage`** (Function) — `src/app/(admin-auth)/admin/dashboard/page.tsx:11`
- **`QuizWorkspace`** (Function) — `src/app/(admin-auth)/admin/quiz/[id]/quiz-workspace.tsx:38`
- **`handlePublish`** (Function) — `src/app/(admin-auth)/admin/quiz/[id]/quiz-workspace.tsx:70`
- **`refreshDetail`** (Function) — `src/app/(admin-auth)/admin/quiz/[id]/quiz-workspace.tsx:53`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `DashboardClient` | Function | `src/app/(admin-auth)/admin/dashboard/dashboard-client.tsx` | 26 |
| `DashboardPage` | Function | `src/app/(admin-auth)/admin/dashboard/page.tsx` | 11 |
| `QuizWorkspace` | Function | `src/app/(admin-auth)/admin/quiz/[id]/quiz-workspace.tsx` | 38 |
| `handlePublish` | Function | `src/app/(admin-auth)/admin/quiz/[id]/quiz-workspace.tsx` | 70 |
| `refreshDetail` | Function | `src/app/(admin-auth)/admin/quiz/[id]/quiz-workspace.tsx` | 53 |
| `HostRunConsole` | Function | `src/app/(admin-auth)/admin/quiz/[id]/run/[runId]/host-run-console.tsx` | 62 |
| `NewQuizPage` | Function | `src/app/(admin-auth)/admin/quiz/new/page.tsx` | 12 |
| `AdminLoginPage` | Function | `src/app/admin/login/page.tsx` | 15 |
| `JoinQuizPage` | Function | `src/app/join/[token]/page.tsx` | 7 |
| `PlayQuizPage` | Function | `src/app/play/[quizId]/[runId]/page.tsx` | 4 |
| `QuizPlayShell` | Function | `src/app/play/[quizId]/[runId]/quiz-play-shell.tsx` | 44 |
| `PersonalResultsPage` | Function | `src/app/play/[quizId]/[runId]/results/page.tsx` | 27 |
| `QuestionImportDialog` | Function | `src/components/admin/question-import.tsx` | 37 |
| `handleCommit` | Function | `src/components/admin/question-import.tsx` | 113 |
| `resetState` | Function | `src/components/admin/question-import.tsx` | 53 |
| `QuestionManager` | Function | `src/components/admin/question-manager.tsx` | 45 |
| `move` | Function | `src/components/admin/question-manager.tsx` | 78 |
| `remove` | Function | `src/components/admin/question-manager.tsx` | 90 |
| `updateAt` | Function | `src/components/admin/question-manager.tsx` | 58 |
| `updateOption` | Function | `src/components/admin/question-manager.tsx` | 65 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `PlayQuizPage → EnsureAnonymousStudentAuth` | cross_community | 5 |
| `PlayQuizPage → ToMs` | cross_community | 5 |
| `AdminQuizPage → Cn` | cross_community | 4 |
| `PlayQuizPage → Unsubscribe` | intra_community | 4 |
| `QuizQRPage → Cn` | cross_community | 4 |
| `JoinQuizPage → Cn` | cross_community | 4 |
| `Home → Cn` | cross_community | 4 |
| `QuizLeaderboardPage → Cn` | cross_community | 4 |
| `QuestionImportDialog → Cn` | cross_community | 4 |
| `IndividualLeaderboard → Cn` | cross_community | 4 |

## How to Explore

1. `context({name: "DashboardClient"})` — see callers and callees
2. `query({search_query: "ui"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
