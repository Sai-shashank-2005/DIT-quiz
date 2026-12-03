---
name: gitnexus-area-leaderboard
description: "Skill for the Leaderboard area of LeaderBoard. 6 symbols across 3 files."
---

# Leaderboard

6 symbols | 3 files | Cohesion: 48%

## When to Use

- Working with code in `src/`
- Understanding how QuizLeaderboardPage, LiveQuizLeaderboard, useLeaderboard work
- Modifying leaderboard-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/components/leaderboard/leaderboard-views.tsx` | IndividualLeaderboard, LiveQuizLeaderboard, TeamLeaderboard |
| `src/hooks/use-leaderboard.ts` | useLeaderboard, unsubscribe |
| `src/app/quiz/[id]/leaderboard/[runId]/page.tsx` | QuizLeaderboardPage |

## Entry Points

Start here when exploring this area:

- **`QuizLeaderboardPage`** (Function) — `src/app/quiz/[id]/leaderboard/[runId]/page.tsx:4`
- **`LiveQuizLeaderboard`** (Function) — `src/components/leaderboard/leaderboard-views.tsx:189`
- **`useLeaderboard`** (Function) — `src/hooks/use-leaderboard.ts:19`
- **`unsubscribe`** (Function) — `src/hooks/use-leaderboard.ts:31`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `QuizLeaderboardPage` | Function | `src/app/quiz/[id]/leaderboard/[runId]/page.tsx` | 4 |
| `LiveQuizLeaderboard` | Function | `src/components/leaderboard/leaderboard-views.tsx` | 189 |
| `useLeaderboard` | Function | `src/hooks/use-leaderboard.ts` | 19 |
| `unsubscribe` | Function | `src/hooks/use-leaderboard.ts` | 31 |
| `IndividualLeaderboard` | Function | `src/components/leaderboard/leaderboard-views.tsx` | 49 |
| `TeamLeaderboard` | Function | `src/components/leaderboard/leaderboard-views.tsx` | 105 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `QuizLeaderboardPage → Unsubscribe` | intra_community | 4 |
| `QuizLeaderboardPage → Cn` | cross_community | 4 |
| `IndividualLeaderboard → Cn` | cross_community | 4 |
| `TeamLeaderboard → Cn` | cross_community | 4 |
| `IndividualLeaderboard → CountUp` | cross_community | 3 |
| `TeamLeaderboard → CountUp` | cross_community | 3 |
| `IndividualLeaderboard → BlurFade` | cross_community | 3 |
| `TeamLeaderboard → BlurFade` | cross_community | 3 |

## How to Explore

1. `context({name: "QuizLeaderboardPage"})` — see callers and callees
2. `query({search_query: "leaderboard"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
