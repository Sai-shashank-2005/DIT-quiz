---
name: gitnexus-area-participantid
description: "Skill for the [participantId] area of LeaderBoard. 23 symbols across 18 files."
---

# [participantId]

23 symbols | 18 files | Cohesion: 64%

## When to Use

- Working with code in `src/`
- Understanding how handleExport, OGImage, ScoreCardPage work
- Modifying [participantid]-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/app/score/[token]/rate/[participantId]/scoring-page.tsx` | ScoringPage, getScoreColor, handleScoreChange, handleNoShow, handleSubmit |
| `src/lib/actions/scores.ts` | markNoShow, submitScore |
| `src/app/(admin-auth)/admin/event/[id]/export-button.tsx` | handleExport |
| `src/app/card/[eventId]/[participantId]/opengraph-image.tsx` | OGImage |
| `src/app/card/[eventId]/[participantId]/page.tsx` | ScoreCardPage |
| `src/app/card/[eventId]/[participantId]/score-card-view.tsx` | ScoreCardView |
| `src/app/event/[id]/leaderboard/leaderboard-view.tsx` | LeaderboardView |
| `src/app/event/[id]/leaderboard/page.tsx` | LeaderboardPage |
| `src/app/page.tsx` | Stats |
| `src/components/app-header.tsx` | AppHeader |

## Entry Points

Start here when exploring this area:

- **`handleExport`** (Function) — `src/app/(admin-auth)/admin/event/[id]/export-button.tsx:7`
- **`OGImage`** (Function) — `src/app/card/[eventId]/[participantId]/opengraph-image.tsx:8`
- **`ScoreCardPage`** (Function) — `src/app/card/[eventId]/[participantId]/page.tsx:9`
- **`ScoreCardView`** (Function) — `src/app/card/[eventId]/[participantId]/score-card-view.tsx:37`
- **`LeaderboardView`** (Function) — `src/app/event/[id]/leaderboard/leaderboard-view.tsx:44`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `handleExport` | Function | `src/app/(admin-auth)/admin/event/[id]/export-button.tsx` | 7 |
| `OGImage` | Function | `src/app/card/[eventId]/[participantId]/opengraph-image.tsx` | 8 |
| `ScoreCardPage` | Function | `src/app/card/[eventId]/[participantId]/page.tsx` | 9 |
| `ScoreCardView` | Function | `src/app/card/[eventId]/[participantId]/score-card-view.tsx` | 37 |
| `LeaderboardView` | Function | `src/app/event/[id]/leaderboard/leaderboard-view.tsx` | 44 |
| `LeaderboardPage` | Function | `src/app/event/[id]/leaderboard/page.tsx` | 8 |
| `AppHeader` | Function | `src/components/app-header.tsx` | 15 |
| `CountUp` | Function | `src/components/reactbits/count-up.tsx` | 10 |
| `useScores` | Function | `src/hooks/use-scores.ts` | 7 |
| `aggregateScores` | Function | `src/lib/aggregate.ts` | 29 |
| `assignRibbon` | Function | `src/lib/schemas.ts` | 54 |
| `NewEventPage` | Function | `src/app/(admin-auth)/admin/event/new/page.tsx` | 15 |
| `RatePage` | Function | `src/app/score/[token]/rate/[participantId]/page.tsx` | 8 |
| `ScoringPage` | Function | `src/app/score/[token]/rate/[participantId]/scoring-page.tsx` | 31 |
| `getScoreColor` | Function | `src/app/score/[token]/rate/[participantId]/scoring-page.tsx` | 70 |
| `handleScoreChange` | Function | `src/app/score/[token]/rate/[participantId]/scoring-page.tsx` | 78 |
| `handleNoShow` | Function | `src/app/score/[token]/rate/[participantId]/scoring-page.tsx` | 116 |
| `markNoShow` | Function | `src/lib/actions/scores.ts` | 51 |
| `handleSubmit` | Function | `src/app/score/[token]/rate/[participantId]/scoring-page.tsx` | 86 |
| `submitScore` | Function | `src/lib/actions/scores.ts` | 5 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `LeaderboardPage → AssignRibbon` | intra_community | 4 |
| `QRPage → Cn` | cross_community | 4 |
| `ScoreCardPage → Cn` | cross_community | 4 |
| `LeaderboardPage → Cn` | cross_community | 4 |
| `ScorePage → Cn` | cross_community | 4 |
| `RatePage → Cn` | cross_community | 4 |
| `ScoreCardPage → CountUp` | intra_community | 3 |
| `LeaderboardPage → UseScores` | intra_community | 3 |
| `HandleExport → AssignRibbon` | intra_community | 3 |
| `ScoreCardPage → BlurFade` | cross_community | 3 |

## How to Explore

1. `context({name: "handleExport"})` — see callers and callees
2. `query({search_query: "[participantid]"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
