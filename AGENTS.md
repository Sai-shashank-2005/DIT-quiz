<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Project Context & Workflows (Token-Efficient Reference)

- **Stack**: Next.js 16.2.1 (App Router, `next build --webpack` for `next-pwa`), React 19, TypeScript 5, Tailwind CSS 4, shadcn/ui, Firebase (Client SDK + Admin SDK + Local Emulator Suite), Zod 4, Recharts, Vitest, Playwright.
- **Data Model (Firestore)**:
  - `events/{eventId}` — `name`, `date`, `status`, `qrToken`, `adminUid`, `leaderboardMode` (`"hidden" | "live" | "revealed"`), `stages[]` (`{ id, name, enabled, criteria: [{ id, name, maxPoints }] }`).
  - `events/{eventId}/participants/{participantId}` — `name`, `projectTitle`, `type` (`"individual" | "team"`), `members[]`, `projectCategory`, `registrationNumber`, `description`, `summary`.
  - `events/{eventId}/scores/{scoreId}` — `scoreId` = `${judgeName}_${stageId}_${participantId}`; fields `participantId`, `judgeName`, `stageId`, `criteriaScores`, `feedback`, `total`, `noShow?`.
- **Key Routes & Modules**:
  - Public: `/` (`src/app/page.tsx`), `/score/[token]` & `/score/[token]/rate/[participantId]`, `/event/[id]/leaderboard`, `/card/[eventId]/[participantId]` (+ `opengraph-image.tsx`).
  - Admin (cookie `session` checked in `src/app/(admin-auth)/layout.tsx`): `/admin/login`, `/admin/dashboard`, `/admin/event/new`, `/admin/event/[id]`, `/admin/event/[id]/qr`.
  - API: `GET /api/events/[eventId]/export` (`xlsx` export).
  - Core logic: `src/lib/schemas.ts`, `src/lib/aggregate.ts`, `src/lib/actions/{auth,events,scores}.ts`, `src/hooks/use-scores.ts`.
- **Commands**:
  - `npm run dev` | `npm run build` | `npm run lint` | `npm run typecheck`
  - `npm run test` (Vitest; currently no `__tests__/` files after dynamic-stages refactor) | `npm run test:e2e` (Playwright; requires dev server + emulators)
  - `npm run emulators` (Auth `:9099`, Firestore `:8080`, UI `:4000`) | `npm run seed` (`npx tsx scripts/seed.ts`)
  - `npm run nexus:sync` (refresh GitNexus index after edits; `.gitnexusrc` pins `pdg: true`, `.gitnexusignore` excludes `scratch/`)
- **Known Quirks**:
  - `aggregateScores` (`src/lib/aggregate.ts`) currently passes `0` to `assignRibbon(0)` because stage max points live on `event.stages`, not on `Score[]`.
  - `addParticipant` (`src/lib/actions/events.ts`) passes fields like `grade`/`parentEmail`/`table`/`location` into `participantSchema.safeParse`, which strips keys not declared in `src/lib/schemas.ts`, whereas `updateParticipant` writes them directly.
  - `e2e/*.spec.ts` references `../../files/CombinedScienceFair.csv` outside this repo.

<!-- gitnexus:start -->
# GitNexus — Code Intelligence

This project is indexed by GitNexus as **LeaderBoard** (2638 symbols, 4821 relationships, 48 execution flows).

> Index stale? Run `node .gitnexus/run.cjs analyze --index-only` from the project root — it auto-selects an available runner. No `.gitnexus/run.cjs` yet? Bootstrap with `npx`, `bunx`, or `pnpm dlx` — e.g. `bunx gitnexus@latest analyze` (npm 11 npx crash; #1939).

## Always Do

- **MUST run impact before editing.** Use `impact({target: "symbolName", direction: "upstream"})` or `node .gitnexus/run.cjs impact "symbolName" --direction upstream --repo .`; report callers, processes, and risk. Never substitute grep for graph analysis. For unified PDG impact, add `mode: "pdg"` with optional `line: <N>` — it returns statement-level `affectedStatements` over CDG + REACHING_DEF and inter-procedural symbols in `interproceduralByDepth`/`byDepth`; no-layer/degraded PDG results are UNKNOWN-risk notes (`--pdg` layer). CLI equivalent: `node .gitnexus/run.cjs impact "symbolName" --direction upstream --mode pdg --line <N> --repo .`.
- **MUST analyze graph changes before committing.** Use `detect_changes({scope: "all"})` (MCP) or `node .gitnexus/run.cjs detect-changes --scope all --repo .` (CLI fallback). `partial: true` or `truncated: true` is not a clean check — a zero means unseen, not unaffected; re-run it. For regression review: `detect_changes({scope: "compare", base_ref: "main"})` or `node .gitnexus/run.cjs detect-changes --scope compare --base-ref "main" --repo .`.
- MUST warn on HIGH/CRITICAL `risk` pre-edit; never use `riskSharedAxes` to waive a HIGH/CRITICAL `risk` warning. Compare File/symbol: MCP File omits axes; Graph-RAG expands File.
- **MUST treat `risk: UNKNOWN` as unresolved, not as low.** An empty caller set is not evidence the symbol is unused — it can also mean the callers are not resolvable by the index (plain-object property access, dynamic dispatch, cross-language calls). `impact` pairs `UNKNOWN` with a `riskNote` saying so. Confirm with a text search before treating the symbol as safe to change or delete; do not proceed on the strength of a zero.
- **MUST use `query({search_query: "concept"})` for concepts/flows, `context({name: "symbolName"})` for a named symbol, or `impact` for blast radius, on read-only callers, dependencies, imports, or execution flow.** Graph first; text search only for empty/`UNKNOWN`/literals.
- For security review, `explain({target: "fileOrSymbol"})` lists taint findings (source→sink flows; needs `analyze --pdg`).
- For control/data dependence, `pdg_query({mode: "controls", target: "fileOrSymbol"})` answers "under what condition does X run?" (CDG, incl. guard clauses) and `pdg_query({mode: "flows", target, variable})` traces "where does variable Y flow?" (REACHING_DEF). `--pdg` layer.

## Never Do

- NEVER edit a function, class, or method before MCP/CLI impact analysis.
- NEVER ignore HIGH or CRITICAL risk warnings from impact analysis, and never read `UNKNOWN` as an all-clear — it means the walk could not answer, which is the one verdict that requires confirming by other means.
- NEVER rename symbols with find-and-replace — use `rename` which understands the call graph.
- NEVER commit before MCP/CLI graph change analysis.

## Resources

| Resource | Use for |
| --- | --- |
| `gitnexus://repo/LeaderBoard/context` | Codebase overview, check index freshness |
| `gitnexus://repo/LeaderBoard/clusters` | All functional areas |
| `gitnexus://repo/LeaderBoard/processes` | All execution flows |
| `gitnexus://repo/LeaderBoard/process/{name}` | Step-by-step execution trace |

## CLI

| Task | Read this skill file |
| --- | --- |
| Understand architecture / "How does X work?" | `.claude/skills/gitnexus-exploring/SKILL.md` |
| Blast radius / "What breaks if I change X?" | `.claude/skills/gitnexus-impact-analysis/SKILL.md` |
| Trace bugs / "Why is X failing?" | `.claude/skills/gitnexus-debugging/SKILL.md` |
| Rename / extract / split / refactor | `.claude/skills/gitnexus-refactoring/SKILL.md` |
| Tools, resources, schema reference | `.claude/skills/gitnexus-guide/SKILL.md` |
| Index, status, clean, wiki CLI commands | `.claude/skills/gitnexus-cli/SKILL.md` |
| Work in the Ui area (24 symbols) | `.claude/skills/gitnexus-area-ui/SKILL.md` |
| Work in the [participantId] area (23 symbols) | `.claude/skills/gitnexus-area-participantid/SKILL.md` |
| Work in the [id] area (18 symbols) | `.claude/skills/gitnexus-area-id/SKILL.md` |
| Work in the Actions area (17 symbols) | `.claude/skills/gitnexus-area-actions/SKILL.md` |
| Work in the App area (14 symbols) | `.claude/skills/gitnexus-area-app/SKILL.md` |
| Work in the Components area (11 symbols) | `.claude/skills/gitnexus-area-components/SKILL.md` |
| Work in the Reactbits area (7 symbols) | `.claude/skills/gitnexus-area-reactbits/SKILL.md` |
| Work in the E2e area (5 symbols) | `.claude/skills/gitnexus-area-e2e/SKILL.md` |

<!-- gitnexus:end -->
