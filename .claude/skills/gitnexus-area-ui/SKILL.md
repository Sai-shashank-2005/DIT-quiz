---
name: gitnexus-area-ui
description: "Skill for the Ui area of LeaderBoard. 24 symbols across 8 files."
---

# Ui

24 symbols | 8 files | Cohesion: 55%

## When to Use

- Working with code in `src/`
- Understanding how cn, DashboardClient, DashboardPage work
- Modifying ui-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/components/ui/card.tsx` | CardAction, CardContent, CardFooter, Card, CardDescription (+2) |
| `src/components/ui/sheet.tsx` | SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetOverlay (+2) |
| `src/components/ui/dialog.tsx` | DialogContent, DialogOverlay, DialogPortal, DialogDescription |
| `src/app/(admin-auth)/admin/dashboard/page.tsx` | DashboardPage, getAdminEvents |
| `src/components/ui/separator.tsx` | Separator |
| `src/lib/utils.ts` | cn |
| `src/app/(admin-auth)/admin/dashboard/dashboard-client.tsx` | DashboardClient |
| `src/components/ui/badge.tsx` | Badge |

## Entry Points

Start here when exploring this area:

- **`cn`** (Function) — `src/lib/utils.ts:3`
- **`DashboardClient`** (Function) — `src/app/(admin-auth)/admin/dashboard/dashboard-client.tsx:36`
- **`DashboardPage`** (Function) — `src/app/(admin-auth)/admin/dashboard/page.tsx:51`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `cn` | Function | `src/lib/utils.ts` | 3 |
| `DashboardClient` | Function | `src/app/(admin-auth)/admin/dashboard/dashboard-client.tsx` | 36 |
| `DashboardPage` | Function | `src/app/(admin-auth)/admin/dashboard/page.tsx` | 51 |
| `CardAction` | Function | `src/components/ui/card.tsx` | 58 |
| `CardContent` | Function | `src/components/ui/card.tsx` | 71 |
| `CardFooter` | Function | `src/components/ui/card.tsx` | 81 |
| `DialogContent` | Function | `src/components/ui/dialog.tsx` | 41 |
| `DialogOverlay` | Function | `src/components/ui/dialog.tsx` | 25 |
| `DialogPortal` | Function | `src/components/ui/dialog.tsx` | 17 |
| `Separator` | Function | `src/components/ui/separator.tsx` | 6 |
| `SheetContent` | Function | `src/components/ui/sheet.tsx` | 38 |
| `SheetDescription` | Function | `src/components/ui/sheet.tsx` | 114 |
| `SheetFooter` | Function | `src/components/ui/sheet.tsx` | 91 |
| `SheetHeader` | Function | `src/components/ui/sheet.tsx` | 81 |
| `SheetOverlay` | Function | `src/components/ui/sheet.tsx` | 25 |
| `SheetPortal` | Function | `src/components/ui/sheet.tsx` | 21 |
| `SheetTitle` | Function | `src/components/ui/sheet.tsx` | 101 |
| `getAdminEvents` | Function | `src/app/(admin-auth)/admin/dashboard/page.tsx` | 15 |
| `Badge` | Function | `src/components/ui/badge.tsx` | 29 |
| `Card` | Function | `src/components/ui/card.tsx` | 4 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `DashboardPage → Cn` | cross_community | 4 |
| `EventPage → Cn` | cross_community | 4 |
| `QRPage → Cn` | cross_community | 4 |
| `ScoreCardPage → Cn` | cross_community | 4 |
| `LeaderboardPage → Cn` | cross_community | 4 |
| `Home → Cn` | cross_community | 4 |
| `ScorePage → Cn` | cross_community | 4 |
| `RatePage → Cn` | cross_community | 4 |
| `EditParticipantDialog → Cn` | cross_community | 4 |
| `DashboardPage → FadeIn` | cross_community | 3 |

## How to Explore

1. `context({name: "cn"})` — see callers and callees
2. `query({search_query: "ui"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
