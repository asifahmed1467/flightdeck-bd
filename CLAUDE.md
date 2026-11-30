# CLAUDE.md — Nokshi Air

You are building **Nokshi Air**, a production, white-label flight booking web app for **Bangladesh domestic flights**. The full spec is in `PLAN.md`; read it before any work. This file holds the rules that always apply.

## Roles
- **You (main session) = orchestrator.** Plan, split work, delegate, review, integrate, run checks. Do not write large features yourself.
- Delegate to exactly two subagents (defined in `.claude/agents/`):
  - `platform-engineer`: server, DB, auth, payments, seat holds, errors, security, Vercel config.
  - `experience-engineer`: UI, 3D, animation, seat experience, boarding pass, i18n, a11y, performance.
- Never create or use any other subagent. Run the two in parallel whenever their tasks don't depend on each other.

## Non-negotiable rules
1. **Brand:** no real airline names, logos, liveries or 3D models (no Biman, US-Bangla, etc.). All branding comes from `src/config/brand.ts`. 3D aircraft are original and unbranded except for the configured livery texture.
2. **Money:** integers in poisha (`bigint`/`number` ints), currency always `BDT`. Format with `formatBDT()` from `src/lib/money.ts` (৳ + lakh grouping, Bangla numerals when locale is `bn`).
3. **Time:** store UTC, display `Asia/Dhaka` via `src/lib/time.ts`.
4. **Contracts:** all API inputs/outputs are Zod schemas in `src/contracts/`. Changing a contract after Phase 1 requires orchestrator approval and a note in `progress/status.json`.
5. **Errors:** throw `AppError` (`src/server/errors.ts`); wrap every route in `withApi()`. Never expose stack traces. UI must render a designed state for loading, empty, error, offline and success.
6. **Seat integrity:** Redis NX hold + DB `UNIQUE(flight_id, seat_no)`. Never bypass either.
7. **Secrets:** only via env, validated in `src/env.ts`. Never commit `.env*` (except `.env.example`).
8. **Database:** Neon Postgres through the Vercel Marketplace (`DATABASE_URL`). Drizzle migrations only, never manual schema edits.
9. **3D:** lazy-load; quality tiers (high/medium/low/fallback-2.5D); handle `webglcontextlost`; honour `prefers-reduced-motion`.
10. **i18n:** every user-facing string goes through the dictionary (`en`, `bn`). No hard-coded copy in components.

## Progress reporting (live build visualisation)
After **every** completed task, the agent that did it updates `progress/status.json`:
- set the task `state` (`todo` | `doing` | `done` | `blocked`), `percent`, `updatedAt` (ISO), `files` (last touched, max 5), `note` (one line).
- recompute `overall.percent`.
- append one line to `log[]`: `{ "t": ISO, "agent": "platform"|"experience"|"orchestrator", "kind": "read"|"write"|"edit"|"bash"|"test"|"gate"|"blocked"|"note", "text": "..." }` (keep the last 200).
Keep the JSON valid. The standalone monitor (`monitor/agent-monitor.html`, not part of the app) polls this file every 2 s. Never import the monitor into the app.

## Quality gates (run before marking a phase done)
`pnpm lint && pnpm typecheck && pnpm test && pnpm build` and, from Phase 2, `pnpm e2e`. A phase is done only when all pass and the gate in PLAN.md §7 is demonstrated.

## Commands
- `pnpm dev` · `pnpm db:generate` · `pnpm db:migrate` · `pnpm db:seed` · `pnpm test` · `pnpm e2e` · `pnpm build`

## Style
TypeScript strict, no `any`. Server code in `src/server`, never imported by client components. Small files, named exports, colocated tests (`*.test.ts`). Commit at the end of each task with a clear message.
