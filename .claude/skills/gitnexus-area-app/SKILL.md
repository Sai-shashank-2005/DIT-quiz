---
name: gitnexus-area-app
description: "Skill for the App area of LeaderBoard. 14 symbols across 9 files."
---

# App

14 symbols | 9 files | Cohesion: 67%

## When to Use

- Working with code in `src/`
- Understanding how QRPage, QRSheet, AdminLoginPage work
- Modifying app-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/app/page.tsx` | CTA, Features, Footer, Hero, Home (+1) |
| `src/app/(admin-auth)/admin/event/[id]/qr/page.tsx` | QRPage |
| `src/app/(admin-auth)/admin/event/[id]/qr/qr-sheet.tsx` | QRSheet |
| `src/app/admin/login/page.tsx` | AdminLoginPage |
| `src/components/reactbits/blur-fade.tsx` | BlurFade |
| `src/components/reactbits/magnet.tsx` | Magnet |
| `src/components/reactbits/shiny-text.tsx` | ShinyText |
| `src/components/reactbits/split-text.tsx` | SplitText |
| `src/components/reactbits/spotlight-card.tsx` | SpotlightCard |

## Entry Points

Start here when exploring this area:

- **`QRPage`** (Function) — `src/app/(admin-auth)/admin/event/[id]/qr/page.tsx:8`
- **`QRSheet`** (Function) — `src/app/(admin-auth)/admin/event/[id]/qr/qr-sheet.tsx:21`
- **`AdminLoginPage`** (Function) — `src/app/admin/login/page.tsx:14`
- **`Home`** (Function) — `src/app/page.tsx:754`
- **`BlurFade`** (Function) — `src/components/reactbits/blur-fade.tsx:11`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `QRPage` | Function | `src/app/(admin-auth)/admin/event/[id]/qr/page.tsx` | 8 |
| `QRSheet` | Function | `src/app/(admin-auth)/admin/event/[id]/qr/qr-sheet.tsx` | 21 |
| `AdminLoginPage` | Function | `src/app/admin/login/page.tsx` | 14 |
| `Home` | Function | `src/app/page.tsx` | 754 |
| `BlurFade` | Function | `src/components/reactbits/blur-fade.tsx` | 11 |
| `Magnet` | Function | `src/components/reactbits/magnet.tsx` | 11 |
| `ShinyText` | Function | `src/components/reactbits/shiny-text.tsx` | 9 |
| `SplitText` | Function | `src/components/reactbits/split-text.tsx` | 10 |
| `SpotlightCard` | Function | `src/components/reactbits/spotlight-card.tsx` | 12 |
| `CTA` | Function | `src/app/page.tsx` | 681 |
| `Features` | Function | `src/app/page.tsx` | 521 |
| `Footer` | Function | `src/app/page.tsx` | 739 |
| `Hero` | Function | `src/app/page.tsx` | 270 |
| `HowItWorks` | Function | `src/app/page.tsx` | 350 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `QRPage → Cn` | cross_community | 4 |
| `Home → Cn` | cross_community | 4 |
| `QRPage → BlurFade` | intra_community | 3 |
| `QRPage → Magnet` | intra_community | 3 |
| `Home → ShinyText` | intra_community | 3 |
| `ScoreCardPage → BlurFade` | cross_community | 3 |
| `Home → Magnet` | intra_community | 3 |
| `Home → CountUp` | cross_community | 3 |
| `ScorePage → ShinyText` | cross_community | 3 |
| `Home → BlurFade` | intra_community | 3 |

## How to Explore

1. `context({name: "QRPage"})` — see callers and callees
2. `query({search_query: "app"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
