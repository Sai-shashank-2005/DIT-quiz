---
name: gitnexus-area-id
description: "Skill for the [id] area of LeaderBoard. 18 symbols across 8 files."
---

# [id]

18 symbols | 8 files | Cohesion: 55%

## When to Use

- Working with code in `src/`
- Understanding how StageManager, addCriteria, removeCriteria work
- Modifying [id]-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx` | StageManager, addCriteria, removeCriteria, removeStage, updateCriteria (+1) |
| `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx` | EventManager, handleDelete, removeMemberSlot, toggleCategory, updateMember |
| `src/app/(admin-auth)/admin/event/[id]/page.tsx` | EventPage, getEvent |
| `src/components/fade-in.tsx` | FadeIn |
| `src/app/(admin-auth)/admin/event/[id]/export-button.tsx` | ExportButton |
| `src/components/rubric-modal.tsx` | RubricModal |
| `src/components/ui/button.tsx` | Button |
| `src/components/ui/dialog.tsx` | DialogFooter |

## Entry Points

Start here when exploring this area:

- **`StageManager`** (Function) — `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx:11`
- **`addCriteria`** (Function) — `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx:35`
- **`removeCriteria`** (Function) — `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx:63`
- **`removeStage`** (Function) — `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx:31`
- **`updateCriteria`** (Function) — `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx:49`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `StageManager` | Function | `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx` | 11 |
| `addCriteria` | Function | `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx` | 35 |
| `removeCriteria` | Function | `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx` | 63 |
| `removeStage` | Function | `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx` | 31 |
| `updateCriteria` | Function | `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx` | 49 |
| `updateStage` | Function | `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx` | 27 |
| `FadeIn` | Function | `src/components/fade-in.tsx` | 4 |
| `ExportButton` | Function | `src/app/(admin-auth)/admin/event/[id]/export-button.tsx` | 6 |
| `EventPage` | Function | `src/app/(admin-auth)/admin/event/[id]/page.tsx` | 55 |
| `RubricModal` | Function | `src/components/rubric-modal.tsx` | 10 |
| `EventManager` | Function | `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx` | 27 |
| `handleDelete` | Function | `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx` | 221 |
| `removeMemberSlot` | Function | `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx` | 255 |
| `toggleCategory` | Function | `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx` | 62 |
| `updateMember` | Function | `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx` | 242 |
| `getEvent` | Function | `src/app/(admin-auth)/admin/event/[id]/page.tsx` | 13 |
| `Button` | Function | `src/components/ui/button.tsx` | 44 |
| `DialogFooter` | Function | `src/components/ui/dialog.tsx` | 91 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `DashboardPage → Cn` | cross_community | 4 |
| `EventPage → Cn` | cross_community | 4 |
| `EditParticipantDialog → Cn` | cross_community | 4 |
| `DashboardPage → FadeIn` | cross_community | 3 |
| `EventManager → Cn` | cross_community | 3 |
| `StageManager → Cn` | cross_community | 3 |
| `CTA → Cn` | cross_community | 3 |
| `RubricModal → Cn` | cross_community | 3 |
| `DialogFooter → Cn` | cross_community | 3 |
| `SheetContent → Cn` | cross_community | 3 |

## How to Explore

1. `context({name: "StageManager"})` — see callers and callees
2. `query({search_query: "[id]"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
