---
name: gitnexus-area-hooks
description: "Skill for the Hooks area of LeaderBoard. 20 symbols across 8 files."
---

# Hooks

20 symbols | 8 files | Cohesion: 89%

## When to Use

- Working with code in `src/`
- Understanding how handleSubmit, loadMe, completeJoin work
- Modifying hooks-related functionality

## Key Files

| File | Symbols |
|------|---------|
| `src/hooks/use-server-clock.ts` | handleOnline, handleVisible, initialTimer, interval, sync (+3) |
| `src/hooks/use-quiz-control.ts` | toMs, useCurrentQuestion, unsubscribe, useQuizControl, unsubscribe |
| `src/hooks/use-auth.ts` | ensureAnonymous, getIdToken |
| `src/app/admin/login/page.tsx` | handleSubmit |
| `src/app/play/[quizId]/[runId]/quiz-play-shell.tsx` | loadMe |
| `src/components/quiz/student-join-form.tsx` | completeJoin |
| `src/lib/firebase.ts` | ensureAnonymousStudentAuth |
| `src/lib/quiz/state-machine.ts` | computeRemainingSeconds |

## Entry Points

Start here when exploring this area:

- **`handleSubmit`** (Function) — `src/app/admin/login/page.tsx:24`
- **`loadMe`** (Function) — `src/app/play/[quizId]/[runId]/quiz-play-shell.tsx:57`
- **`completeJoin`** (Function) — `src/components/quiz/student-join-form.tsx:50`
- **`ensureAnonymous`** (Function) — `src/hooks/use-auth.ts:41`
- **`getIdToken`** (Function) — `src/hooks/use-auth.ts:36`

## Key Symbols

| Symbol | Type | File | Line |
|--------|------|------|------|
| `handleSubmit` | Function | `src/app/admin/login/page.tsx` | 24 |
| `loadMe` | Function | `src/app/play/[quizId]/[runId]/quiz-play-shell.tsx` | 57 |
| `completeJoin` | Function | `src/components/quiz/student-join-form.tsx` | 50 |
| `ensureAnonymous` | Function | `src/hooks/use-auth.ts` | 41 |
| `getIdToken` | Function | `src/hooks/use-auth.ts` | 36 |
| `ensureAnonymousStudentAuth` | Function | `src/lib/firebase.ts` | 52 |
| `useCurrentQuestion` | Function | `src/hooks/use-quiz-control.ts` | 89 |
| `unsubscribe` | Function | `src/hooks/use-quiz-control.ts` | 107 |
| `useQuizControl` | Function | `src/hooks/use-quiz-control.ts` | 39 |
| `unsubscribe` | Function | `src/hooks/use-quiz-control.ts` | 50 |
| `handleOnline` | Function | `src/hooks/use-server-clock.ts` | 47 |
| `handleVisible` | Function | `src/hooks/use-server-clock.ts` | 42 |
| `initialTimer` | Function | `src/hooks/use-server-clock.ts` | 35 |
| `interval` | Function | `src/hooks/use-server-clock.ts` | 38 |
| `sync` | Function | `src/hooks/use-server-clock.ts` | 14 |
| `onVis` | Function | `src/hooks/use-server-clock.ts` | 96 |
| `update` | Function | `src/hooks/use-server-clock.ts` | 84 |
| `getEstimatedServerNowMs` | Function | `src/hooks/use-server-clock.ts` | 62 |
| `computeRemainingSeconds` | Function | `src/lib/quiz/state-machine.ts` | 169 |
| `toMs` | Function | `src/hooks/use-quiz-control.ts` | 33 |

## Execution Flows

| Flow | Type | Steps |
|------|------|-------|
| `PlayQuizPage → EnsureAnonymousStudentAuth` | cross_community | 5 |
| `PlayQuizPage → ToMs` | cross_community | 5 |
| `PlayQuizPage → LoadMe` | cross_community | 3 |
| `OnVis → GetEstimatedServerNowMs` | intra_community | 3 |
| `OnVis → ComputeRemainingSeconds` | intra_community | 3 |
| `HandleSubmit → EnsureAnonymousStudentAuth` | intra_community | 3 |
| `CompleteJoin → EnsureAnonymousStudentAuth` | intra_community | 3 |

## How to Explore

1. `context({name: "handleSubmit"})` — see callers and callees
2. `query({search_query: "hooks"})` — find related execution flows
3. Read key files listed above for implementation details
4. `explain({target: "<file or symbol>"})` — persisted taint findings (source→sink data flows), when indexed with `--pdg`
