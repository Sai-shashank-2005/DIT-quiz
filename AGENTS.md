<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

## Project Context & Workflows (Token-Efficient Reference)

- **Stack**: Next.js 16.2.1 (App Router, `next build --webpack`; `next-pwa` disabled for MVP safety), React 19, TypeScript 5, Tailwind CSS 4, shadcn/ui, Firebase (Client SDK + Admin SDK + Local Emulator Suite), `server-only`, Zod 4, `xlsx`, Vitest, Playwright.
- **Data Model (Firestore — deny-by-default rules)**:
  - Private (server-only): `quizzes/{quizId}`, `versions/{versionId}/questions/{questionId}`, `quizJoinTokens/{tokenHash}`, `runs/{runId}`, `students/{uid}`, `rounds/{roundId}/answers/{uid}`, `studentStats/{uid}`, `audit/{logId}`.
  - Projections (client `onSnapshot`): `quizViews/{runId}` (+ `current/question` while `question_open` for active enrolled students), `quizPublicBoards/{runId}` (readable only when `mode in ['live', 'final']`).
- **Key Routes & Modules**:
  - Public: `/` (`src/app/page.tsx`), `/join/[token]`, `/play/[quizId]/[runId]` (+ `/results`), `/quiz/[id]/leaderboard/[runId]`.
  - Admin (`quiz_admin_session` Firebase session cookie + `admin: true` claim): `/admin/login`, `/admin/dashboard`, `/admin/quiz/new`, `/admin/quiz/[id]`, `/admin/quiz/[id]/qr`, `/admin/quiz/[id]/run/[runId]`.
  - API: `/api/auth/admin/session`, `/api/admin/quizzes/**`, `/api/quiz/join`, `/api/quiz/[quizId]/[runId]/{me,answers,results}`, `/api/time`.
  - Core logic: `src/lib/quiz/{schemas,ranking,state-machine,xlsx-parser,export-builder}.ts`, `src/lib/quiz/server/{auth,http,rate-limit,quizzes,tokens,lobby,runs,submit-answer,leaderboard,results,export}.ts`.
- **Commands**:
  - `npm run dev` | `npm run build` | `npm run lint` | `npm run typecheck`
  - `npm run test` (Vitest unit tests) | `npm run test:rules` (Firestore emulator rules tests) | `npm run test:e2e` (Playwright)
  - `npm run emulators` | `npm run seed` (`tsx scripts/seed-quiz.ts`) | `npm run nexus:sync`

<!-- gitnexus:start -->
# GitNexus — Code Intelligence

This project is indexed by GitNexus as **LeaderBoard** (4181 symbols, 9874 relationships, 159 execution flows).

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
| Work in the Server area (66 symbols) | `.claude/skills/gitnexus-area-server/SKILL.md` |
| Work in the Ui area (61 symbols) | `.claude/skills/gitnexus-area-ui/SKILL.md` |
| Work in the Hooks area (20 symbols) | `.claude/skills/gitnexus-area-hooks/SKILL.md` |
| Work in the Quiz area (18 symbols) | `.claude/skills/gitnexus-area-quiz/SKILL.md` |
| Work in the Reactbits area (14 symbols) | `.claude/skills/gitnexus-area-reactbits/SKILL.md` |
| Work in the App area (7 symbols) | `.claude/skills/gitnexus-area-app/SKILL.md` |
| Work in the Actions area (6 symbols) | `.claude/skills/gitnexus-area-actions/SKILL.md` |
| Work in the Leaderboard area (6 symbols) | `.claude/skills/gitnexus-area-leaderboard/SKILL.md` |
| Work in the [runId] area (5 symbols) | `.claude/skills/gitnexus-area-runid/SKILL.md` |
| Work in the Dashboard area (3 symbols) | `.claude/skills/gitnexus-area-dashboard/SKILL.md` |

<!-- gitnexus:end -->
