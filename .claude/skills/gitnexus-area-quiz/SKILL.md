---
name: gitnexus-area-quiz
description: "Skill for the Quiz area of LeaderBoard. 18 symbols across 7 files."
---

# Quiz

18 symbols | 7 files | Cohesion: 81%

## When to Use

- Working with code in `src/`
- Understanding how buildRunExportWorkbook, escapeFormulaCell, rankIndividuals work
- Modifying quiz-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/lib/quiz/xlsx-parser.ts` | normalizeHeaderName, parseQuizWorkbookBuffer, readCell, resolveCorrectOption, validateXlsxZipBuffer |
| `src/lib/quiz/ranking.ts` | compareTeams, rankIndividuals, rankTeams, teamsHaveEqualMetric |
| `src/lib/quiz/schemas.ts` | buildDefaultTeamNames, normalizeOptionText, questionInputSchema |
| `src/lib/quiz/export-builder.ts` | buildRunExportWorkbook, escapeFormulaCell |
| `src/lib/quiz/server/leaderboard.ts` | publishLeaderboardSnapshot, reconcileStudentStatsFromAnswers |
| `src/lib/quiz/server/results.ts` | getStudentOwnResults |
| `src/lib/quiz/server/quizzes.ts` | createImportPreview |

## Entry Points

Start here when exploring this area:

- **`buildRunExportWorkbook`** (Function) — `src/lib/quiz/export-builder.ts:65`
- **`escapeFormulaCell`** (Function) — `src/lib/quiz/export-builder.ts:12`
- **`rankIndividuals`** (Function) — `src/lib/quiz/ranking.ts:37`
- **`rankTeams`** (Function) — `src/lib/quiz/ranking.ts:105`
- **`buildDefaultTeamNames`** (Function) — `src/lib/quiz/schemas.ts:58`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `buildRunExportWorkbook` | Function | `src/lib/quiz/export-builder.ts` | 65 |
| `escapeFormulaCell` | Function | `src/lib/quiz/export-builder.ts` | 12 |
| `rankIndividuals` | Function | `src/lib/quiz/ranking.ts` | 37 |
| `rankTeams` | Function | `src/lib/quiz/ranking.ts` | 105 |
| `buildDefaultTeamNames` | Function | `src/lib/quiz/schemas.ts` | 58 |
| `publishLeaderboardSnapshot` | Function | `src/lib/quiz/server/leaderboard.ts` | 97 |
| `reconcileStudentStatsFromAnswers` | Function | `src/lib/quiz/server/leaderboard.ts` | 14 |
| `getStudentOwnResults` | Function | `src/lib/quiz/server/results.ts` | 22 |
| `normalizeOptionText` | Function | `src/lib/quiz/schemas.ts` | 86 |
| `questionInputSchema` | Function | `src/lib/quiz/schemas.ts` | 102 |
| `createImportPreview` | Function | `src/lib/quiz/server/quizzes.ts` | 260 |
| `normalizeHeaderName` | Function | `src/lib/quiz/xlsx-parser.ts` | 74 |
| `parseQuizWorkbookBuffer` | Function | `src/lib/quiz/xlsx-parser.ts` | 257 |
| `readCell` | Function | `src/lib/quiz/xlsx-parser.ts` | 459 |
| `validateXlsxZipBuffer` | Function | `src/lib/quiz/xlsx-parser.ts` | 82 |
| `compareTeams` | Function | `src/lib/quiz/ranking.ts` | 76 |
| `teamsHaveEqualMetric` | Function | `src/lib/quiz/ranking.ts` | 94 |
| `resolveCorrectOption` | Function | `src/lib/quiz/xlsx-parser.ts` | 234 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `POST → NormalizeOptionText` | cross_community | 5 |
| `GET → BuildDefaultTeamNames` | cross_community | 5 |
| `GET → CompareTeams` | cross_community | 5 |
| `GET → TeamsHaveEqualMetric` | cross_community | 5 |
| `POST → NormalizeHeaderName` | cross_community | 4 |
| `POST → ValidateXlsxZipBuffer` | cross_community | 4 |
| `GET → EscapeFormulaCell` | cross_community | 4 |
| `GET → BuildDefaultTeamNames` | cross_community | 4 |
| `POST → AppError` | cross_community | 4 |
| `PublishLeaderboardSnapshot → CompareTeams` | intra_community | 3 |

## How to Explore

1. `context({name: "buildRunExportWorkbook"})` — see callers and callees
2. `query({search_query: "quiz"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
