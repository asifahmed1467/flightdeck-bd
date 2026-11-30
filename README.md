# Nokshi Air: Claude Code starter kit

| File | What it is |
|---|---|
| `PLAN.md` | Full product, architecture, data model, error handling, phases, launch plan |
| `CLAUDE.md` | Rules Claude Code follows on every turn |
| `.claude/agents/platform-engineer.md` | Agent 1: backend, DB, payments, seat locks (Opus 5.5, medium) |
| `.claude/agents/experience-engineer.md` | Agent 2: UI, 3D, animation, seat experience (Opus 5.5, medium) |
| `.claude/settings.json` | Main session on Opus 5.5, medium effort, safe permissions |
| `KICKOFF_PROMPT.md` | Prompt 1 (kickoff) + one prompt per phase |
| `progress/status.json` | Live progress file the agents update after every step |
| `monitor/agent-monitor.html` | Standalone live visualisation of the agents working (not part of the app) |
| `docs/env.example` | Every environment variable you will need |

## Start
1. Create an empty folder, `git init`, copy this kit into it.
2. On Vercel: create the project, then add **Neon Postgres** and **Upstash Redis** from the Marketplace (Storage). Pull env with `vercel env pull .env.local`.
3. Sandbox accounts: SSLCommerz (sandbox), Ably, Resend, Sentry.
4. `claude --model claude-opus-5-5`, paste Prompt 1 from `KICKOFF_PROMPT.md`.
5. In a second terminal: `npx serve . -l 4321`, then open `http://localhost:4321/monitor/agent-monitor.html` next to Claude Code (or on your phone on the same Wi-Fi) to watch the agents live.
