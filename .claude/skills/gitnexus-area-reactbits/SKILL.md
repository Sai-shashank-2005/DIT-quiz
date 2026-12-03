---
name: gitnexus-area-reactbits
description: "Skill for the Reactbits area of LeaderBoard. 14 symbols across 7 files."
---

# Reactbits

14 symbols | 7 files | Cohesion: 74%

## When to Use

- Working with code in `src/`
- Understanding how QuizQRPage, QuizQRSheet, Magnet work
- Modifying reactbits-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/components/reactbits/gooey-nav.tsx` | GooeyNav, handleClick, makeParticles, updateEffectPosition, createParticle (+2) |
| `src/app/page.tsx` | Footer, Hero |
| `src/app/(admin-auth)/admin/quiz/[id]/qr/page.tsx` | QuizQRPage |
| `src/app/(admin-auth)/admin/quiz/[id]/qr/qr-sheet.tsx` | QuizQRSheet |
| `src/components/reactbits/magnet.tsx` | Magnet |
| `src/components/reactbits/shiny-text.tsx` | ShinyText |
| `src/components/reactbits/split-text.tsx` | SplitText |

## Entry Points

Start here when exploring this area:

- **`QuizQRPage`** (Function) — `src/app/(admin-auth)/admin/quiz/[id]/qr/page.tsx:7`
- **`QuizQRSheet`** (Function) — `src/app/(admin-auth)/admin/quiz/[id]/qr/qr-sheet.tsx:23`
- **`Magnet`** (Function) — `src/components/reactbits/magnet.tsx:11`
- **`ShinyText`** (Function) — `src/components/reactbits/shiny-text.tsx:9`
- **`SplitText`** (Function) — `src/components/reactbits/split-text.tsx:10`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `QuizQRPage` | Function | `src/app/(admin-auth)/admin/quiz/[id]/qr/page.tsx` | 7 |
| `QuizQRSheet` | Function | `src/app/(admin-auth)/admin/quiz/[id]/qr/qr-sheet.tsx` | 23 |
| `Magnet` | Function | `src/components/reactbits/magnet.tsx` | 11 |
| `ShinyText` | Function | `src/components/reactbits/shiny-text.tsx` | 9 |
| `SplitText` | Function | `src/components/reactbits/split-text.tsx` | 10 |
| `GooeyNav` | Function | `src/components/reactbits/gooey-nav.tsx` | 52 |
| `handleClick` | Function | `src/components/reactbits/gooey-nav.tsx` | 125 |
| `makeParticles` | Function | `src/components/reactbits/gooey-nav.tsx` | 68 |
| `updateEffectPosition` | Function | `src/components/reactbits/gooey-nav.tsx` | 109 |
| `Footer` | Function | `src/app/page.tsx` | 178 |
| `Hero` | Function | `src/app/page.tsx` | 11 |
| `createParticle` | Function | `src/components/reactbits/gooey-nav.tsx` | 33 |
| `getXY` | Function | `src/components/reactbits/gooey-nav.tsx` | 23 |
| `noise` | Function | `src/components/reactbits/gooey-nav.tsx` | 21 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `GooeyNav → Noise` | intra_community | 6 |
| `QuizQRPage → Cn` | cross_community | 4 |
| `Home → Cn` | cross_community | 4 |
| `QuizQRPage → BlurFade` | cross_community | 3 |
| `QuizQRPage → Magnet` | intra_community | 3 |
| `JoinQuizPage → ShinyText` | cross_community | 3 |
| `GooeyNav → UpdateEffectPosition` | intra_community | 3 |
| `Home → Magnet` | cross_community | 3 |
| `Home → ShinyText` | cross_community | 3 |
| `Home → BlurFade` | cross_community | 3 |

## How to Explore

1. `context({name: "QuizQRPage"})` — see callers and callees
2. `query({search_query: "reactbits"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
