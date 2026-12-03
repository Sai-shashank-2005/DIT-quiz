---
name: gitnexus-area-reactbits
description: "Skill for the Reactbits area of LeaderBoard. 7 symbols across 1 files."
---

# Reactbits

7 symbols | 1 files | Cohesion: 100%

## When to Use

- Working with code in `src/`
- Understanding how GooeyNav, createParticle, getXY work
- Modifying reactbits-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/components/reactbits/gooey-nav.tsx` | GooeyNav, createParticle, getXY, handleClick, makeParticles (+2) |

## Entry Points

Start here when exploring this area:

- **`GooeyNav`** (Function) — `src/components/reactbits/gooey-nav.tsx:21`
- **`createParticle`** (Function) — `src/components/reactbits/gooey-nav.tsx:49`
- **`getXY`** (Function) — `src/components/reactbits/gooey-nav.tsx:39`
- **`handleClick`** (Function) — `src/components/reactbits/gooey-nav.tsx:123`
- **`makeParticles`** (Function) — `src/components/reactbits/gooey-nav.tsx:66`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `GooeyNav` | Function | `src/components/reactbits/gooey-nav.tsx` | 21 |
| `createParticle` | Function | `src/components/reactbits/gooey-nav.tsx` | 49 |
| `getXY` | Function | `src/components/reactbits/gooey-nav.tsx` | 39 |
| `handleClick` | Function | `src/components/reactbits/gooey-nav.tsx` | 123 |
| `makeParticles` | Function | `src/components/reactbits/gooey-nav.tsx` | 66 |
| `noise` | Function | `src/components/reactbits/gooey-nav.tsx` | 37 |
| `updateEffectPosition` | Function | `src/components/reactbits/gooey-nav.tsx` | 107 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `GooeyNav → Noise` | intra_community | 6 |
| `GooeyNav → UpdateEffectPosition` | intra_community | 3 |

## How to Explore

1. `context({name: "GooeyNav"})` — see callers and callees
2. `query({search_query: "reactbits"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
