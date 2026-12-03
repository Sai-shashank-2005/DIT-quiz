---
name: gitnexus-area-app
description: "Skill for the App area of LeaderBoard. 7 symbols across 5 files."
---

# App

7 symbols | 5 files | Cohesion: 64%

## When to Use

- Working with code in `src/`
- Understanding how Home, BlurFade, CountUp work
- Modifying app-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/app/page.tsx` | Home, HowItWorks, Stats |
| `src/components/leaderboard/leaderboard-views.tsx` | RankPodium |
| `src/components/reactbits/blur-fade.tsx` | BlurFade |
| `src/components/reactbits/count-up.tsx` | CountUp |
| `src/components/reactbits/spotlight-card.tsx` | SpotlightCard |

## Entry Points

Start here when exploring this area:

- **`Home`** (Function) — `src/app/page.tsx:192`
- **`BlurFade`** (Function) — `src/components/reactbits/blur-fade.tsx:11`
- **`CountUp`** (Function) — `src/components/reactbits/count-up.tsx:10`
- **`SpotlightCard`** (Function) — `src/components/reactbits/spotlight-card.tsx:12`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `Home` | Function | `src/app/page.tsx` | 192 |
| `BlurFade` | Function | `src/components/reactbits/blur-fade.tsx` | 11 |
| `CountUp` | Function | `src/components/reactbits/count-up.tsx` | 10 |
| `SpotlightCard` | Function | `src/components/reactbits/spotlight-card.tsx` | 12 |
| `HowItWorks` | Function | `src/app/page.tsx` | 75 |
| `Stats` | Function | `src/app/page.tsx` | 139 |
| `RankPodium` | Function | `src/components/leaderboard/leaderboard-views.tsx` | 18 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `Home → Cn` | cross_community | 4 |
| `IndividualLeaderboard → Cn` | cross_community | 4 |
| `TeamLeaderboard → Cn` | cross_community | 4 |
| `QuizQRPage → BlurFade` | cross_community | 3 |
| `Home → CountUp` | intra_community | 3 |
| `JoinQuizPage → BlurFade` | cross_community | 3 |
| `Home → Magnet` | cross_community | 3 |
| `Home → ShinyText` | cross_community | 3 |
| `IndividualLeaderboard → CountUp` | cross_community | 3 |
| `Home → BlurFade` | cross_community | 3 |

## How to Explore

1. `context({name: "Home"})` — see callers and callees
2. `query({search_query: "app"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
