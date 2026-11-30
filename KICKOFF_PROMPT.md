# Kickoff prompts for Claude Code

Start Claude Code in the project folder (with this kit copied in) on Opus 5.5 at medium effort:

```bash
claude --model claude-opus-5-5
# then inside Claude Code:  /effort medium   (settings.json already sets this)
```

In a second terminal, start the live monitor (it is separate from the app):

```bash
npx serve . -l 4321
# open http://localhost:4321/monitor/agent-monitor.html  (works on your iPhone too, on the same Wi-Fi: http://<laptop-ip>:4321/monitor/agent-monitor.html)
```

Paste **Prompt 1** first. Paste each phase prompt after the previous gate passes.

---

## Prompt 1: Orchestrator kickoff (paste once)

```
You are the orchestrator for Nokshi Air. Read CLAUDE.md and PLAN.md completely before doing anything.

Ground rules:
- You may use exactly two subagents: platform-engineer and experience-engineer (.claude/agents/). Both run on claude-opus-5-5 at medium effort. Do not create or call any other subagent.
- Work phase by phase as in PLAN.md §7. For each phase: break it into tasks, write them into progress/status.json (state "todo", owner "platform" or "experience"), then delegate. Run the two subagents in parallel whenever tasks don't depend on each other.
- After both finish a phase: run pnpm lint, typecheck, test, build (and e2e from Phase 2). Fix or send back failures. Demonstrate the phase gate. Then give me a short report: what works, what's next, anything that needs my decision (secrets, accounts, business rules). Stop and wait for "continue".
- Never use real airline names, logos, liveries or 3D models. Brand comes from src/config/brand.ts.
- Before writing code that touches a library API you are not sure about (R3F, drei, Drizzle, Neon, Upstash, Ably, SSLCommerz, Auth.js), check its current docs.

Start with Phase 0 now:
- platform-engineer: create the Next.js App Router + TypeScript strict project with pnpm, ESLint, Prettier, Vitest, src/env.ts (Zod), Drizzle configured for Neon (DATABASE_URL), Upstash Redis client, Sentry stubs, .env.example listing every variable, AppError + withApi() skeleton.
- experience-engineer (in parallel, once the app skeleton exists): Tailwind + design tokens from src/config/brand.ts, fonts (Hind Siliguri + Latin), i18n dictionaries (en, bn), app shell with bottom tab bar (Book, Trips, Fleet, Routes, Profile).

progress/status.json already exists. Keep it valid JSON. Every agent (and you) must update its tasks AND append a line to log[] after every meaningful step (read, write, edit, bash, test, gate, blocked), because I watch it live in monitor/agent-monitor.html. Do not modify the monitor folder and never import it into the app.
```

---

## Prompt 2: Phase 1 Foundation
```
Continue with Phase 1 (Foundation) from PLAN.md §7.
platform-engineer: contracts in src/contracts + MSW mocks in src/mocks FIRST (announce when done), then the schema from PLAN.md §4, migrations, seed (8 airports EN/BN, two original aircraft types with full layouts, routes with bearing + landmarks, 60 days of flights, fares in poisha), and auth (email+password with Argon2id, sessions, rate-limited login, signup validation in EN/BN).
experience-engineer: once mocks exist, build signup and login with the cinematic 3D hero (plane through clouds, sky by Dhaka local time, pointer/gyro parallax), the QualityProvider with high/medium/low/2.5D fallback, webglcontextlost recovery and reduced-motion support. Forms must work before 3D loads.
Gate: sign up → log in → land on Book tab, on 440×956 and 360×800 viewports, with WebGL both on and disabled.
```

## Prompt 3: Phase 2 Search
```
Continue with Phase 2 (Search).
platform-engineer: GET /api/flights/search, dynamic pricing (load factor, days to departure, holiday calendar from a config table), fare calendar endpoint (30 days, lowest fare per day), caching in Redis with short TTL.
experience-engineer: airport picker (EN/BN, swap button), date picker (no past dates), passengers stepper (max 9, infants ≤ adults), fare heat strip, results with class prices in ৳ (lakh grouping), skeleton, empty, error and offline states.
Gate: DAC→CXB tomorrow shows flights with four classes on Jet 189 and three on Q-Turbo 78.
```

## Prompt 4: Phase 3 Seat experience (the hero; take extra care)
```
Continue with Phase 3 (Seats). This is the product's signature; quality over speed.
platform-engineer: seat map endpoint with availability + Seat Score (pure, unit-tested engine: view/wing/prop, noise, legroom, comfort, sun side from solar azimuth vs heading, landmark side from route data), hold engine (Redis NX EX 600, max 2 holds/user, idempotency), Ably events seat.held/released/booked, k6 script proving zero double bookings at 200 concurrent users.
experience-engineer: camera fly-in to the cabin with cutaway roof, staggered seat reveal, class colours + patterns + icons, live hold pulses, Seat Score card with reasons, "Best seat for me", accessible 2D grid toggle, SEAT_TAKEN animation with 3 similar alternatives, and the live window view (oval window, sky for departure time, clouds moving the correct direction for left/right side, wing or propeller for that row, draggable shade, optional engine hum after a tap).
Gate: two browsers race for the same seat → exactly one wins and the other sees the animation within 1 s; window view correct for a left seat and a right seat.
```

## Prompt 5: Phase 4 Payment & boarding pass
```
Continue with Phase 4.
platform-engineer: bookings state machine, PaymentProvider interface + SSLCommerz sandbox (bKash/Nagad/cards), IPN with validation API + amount check + idempotency, reconcile cron and hold-release cron in vercel.json, boarding pass endpoint with HMAC-signed QR, confirmation email via Resend.
experience-engineer: checkout with passenger forms and hold countdown, payment states (processing/success/failed/cancelled/expired), animated nokshi boarding pass, Share-as-Story 9:16 PNG generator, success page polling.
Gate: sandbox payments for success, fail, cancel, duplicate IPN, late IPN, and amount mismatch all behave as PLAN.md §5 says.
```

## Prompt 6: Phase 5 Rest of the app
```
Continue with Phase 5: Trips (upcoming/past, status, change/cancel per fare rules), Fleet (3D explorer with cutaway + specs + quietest seat), Routes (animated Bangladesh map with landmarks per route), Profile (saved passengers, seat preferences, language, Bangla numerals toggle). Full Bangla translation pass.
```

## Prompt 7: Phase 6–7 Harden & launch
```
Continue with Phases 6 and 7: security headers/CSP, rate limits, audit logs, backup notes, Lighthouse and axe budgets from PLAN.md §6, offline PWA for boarding passes, Playwright suite on all three viewports, landing page with OG images, production env checklist for Vercel (Neon + Upstash via Marketplace, Ably, SSLCommerz live keys, Resend, Sentry, cron). Finish with the Definition of Done checklist in PLAN.md §9, each item marked with evidence.
```

---

## Useful one-liners during the build
- "Show me progress/status.json as a table." 
- "Send experience-engineer back to fix: <issue>. Keep the contract unchanged."
- "Pause. Summarise every decision you need from me."
