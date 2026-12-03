---
name: gitnexus-area-actions
description: "Skill for the Actions area of LeaderBoard. 17 symbols across 8 files."
---

# Actions

17 symbols | 8 files | Cohesion: 94%

## When to Use

- Working with code in `src/`
- Understanding how handleDelete, handleAdd, undoTimeout work
- Modifying actions-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/lib/actions/events.ts` | addParticipant, addParticipantsBulk, createEvent, deleteEvent, deleteParticipant (+3) |
| `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx` | handleAdd, undoTimeout, handleFileImport |
| `src/app/(admin-auth)/admin/dashboard/dashboard-client.tsx` | handleDelete |
| `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx` | handleSave |
| `src/app/(admin-auth)/admin/event/new/page.tsx` | handleSubmit |
| `src/app/api/events/[eventId]/export/route.ts` | GET |
| `src/components/edit-participant-dialog.tsx` | handleSave |
| `src/lib/actions/auth.ts` | getSessionUid |

## Entry Points

Start here when exploring this area:

- **`handleDelete`** (Function) — `src/app/(admin-auth)/admin/dashboard/dashboard-client.tsx:53`
- **`handleAdd`** (Function) — `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx:69`
- **`undoTimeout`** (Function) — `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx:223`
- **`handleFileImport`** (Function) — `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx:112`
- **`handleSave`** (Function) — `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx:77`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `handleDelete` | Function | `src/app/(admin-auth)/admin/dashboard/dashboard-client.tsx` | 53 |
| `handleAdd` | Function | `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx` | 69 |
| `undoTimeout` | Function | `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx` | 223 |
| `handleFileImport` | Function | `src/app/(admin-auth)/admin/event/[id]/event-manager.tsx` | 112 |
| `handleSave` | Function | `src/app/(admin-auth)/admin/event/[id]/stage-manager.tsx` | 77 |
| `handleSubmit` | Function | `src/app/(admin-auth)/admin/event/new/page.tsx` | 20 |
| `GET` | Function | `src/app/api/events/[eventId]/export/route.ts` | 6 |
| `handleSave` | Function | `src/components/edit-participant-dialog.tsx` | 68 |
| `getSessionUid` | Function | `src/lib/actions/auth.ts` | 30 |
| `addParticipant` | Function | `src/lib/actions/events.ts` | 36 |
| `addParticipantsBulk` | Function | `src/lib/actions/events.ts` | 189 |
| `createEvent` | Function | `src/lib/actions/events.ts` | 7 |
| `deleteEvent` | Function | `src/lib/actions/events.ts` | 154 |
| `deleteParticipant` | Function | `src/lib/actions/events.ts` | 137 |
| `updateEventStages` | Function | `src/lib/actions/events.ts` | 240 |
| `updateLeaderboardMode` | Function | `src/lib/actions/events.ts` | 175 |
| `updateParticipant` | Function | `src/lib/actions/events.ts` | 97 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `HandleDelete → GetSessionUid` | intra_community | 3 |
| `DashboardPage → GetSessionUid` | cross_community | 3 |
| `GET → AssignRibbon` | cross_community | 3 |
| `HandleAdd → GetSessionUid` | intra_community | 3 |
| `UndoTimeout → GetSessionUid` | intra_community | 3 |
| `HandleFileImport → GetSessionUid` | intra_community | 3 |
| `HandleSave → GetSessionUid` | intra_community | 3 |
| `HandleSubmit → GetSessionUid` | intra_community | 3 |
| `HandleSave → GetSessionUid` | intra_community | 3 |

## How to Explore

1. `context({name: "handleDelete"})` — see callers and callees
2. `query({search_query: "actions"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
