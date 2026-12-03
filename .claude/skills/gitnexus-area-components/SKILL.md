---
name: gitnexus-area-components
description: "Skill for the Components area of LeaderBoard. 11 symbols across 6 files."
---

# Components

11 symbols | 6 files | Cohesion: 47%

## When to Use

- Working with code in `src/`
- Understanding how JudgeInterface, ScorePage, EditParticipantDialog work
- Modifying components-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/components/edit-participant-dialog.tsx` | EditParticipantDialog, removeMember, updateMember |
| `src/components/ui/dialog.tsx` | Dialog, DialogHeader, DialogTitle |
| `src/app/score/[token]/page.tsx` | ScorePage, getEventByToken |
| `src/app/score/[token]/judge-interface.tsx` | JudgeInterface |
| `src/components/participant-card.tsx` | ParticipantCard |
| `src/components/ui/input.tsx` | Input |

## Entry Points

Start here when exploring this area:

- **`JudgeInterface`** (Function) — `src/app/score/[token]/judge-interface.tsx:39`
- **`ScorePage`** (Function) — `src/app/score/[token]/page.tsx:49`
- **`EditParticipantDialog`** (Function) — `src/components/edit-participant-dialog.tsx:32`
- **`removeMember`** (Function) — `src/components/edit-participant-dialog.tsx:63`
- **`updateMember`** (Function) — `src/components/edit-participant-dialog.tsx:50`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `JudgeInterface` | Function | `src/app/score/[token]/judge-interface.tsx` | 39 |
| `ScorePage` | Function | `src/app/score/[token]/page.tsx` | 49 |
| `EditParticipantDialog` | Function | `src/components/edit-participant-dialog.tsx` | 32 |
| `removeMember` | Function | `src/components/edit-participant-dialog.tsx` | 63 |
| `updateMember` | Function | `src/components/edit-participant-dialog.tsx` | 50 |
| `ParticipantCard` | Function | `src/components/participant-card.tsx` | 17 |
| `getEventByToken` | Function | `src/app/score/[token]/page.tsx` | 7 |
| `Dialog` | Function | `src/components/ui/dialog.tsx` | 9 |
| `DialogHeader` | Function | `src/components/ui/dialog.tsx` | 81 |
| `DialogTitle` | Function | `src/components/ui/dialog.tsx` | 118 |
| `Input` | Function | `src/components/ui/input.tsx` | 5 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `ScorePage → Cn` | cross_community | 4 |
| `EditParticipantDialog → Cn` | cross_community | 4 |
| `EditParticipantDialog → DialogPortal` | cross_community | 3 |
| `ScorePage → UseScores` | cross_community | 3 |
| `ScorePage → ShinyText` | cross_community | 3 |
| `ScorePage → BlurFade` | cross_community | 3 |
| `EventManager → Cn` | cross_community | 3 |
| `ParticipantCard → Cn` | cross_community | 3 |

## How to Explore

1. `context({name: "JudgeInterface"})` — see callers and callees
2. `query({search_query: "components"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
