# ASIF AIR — Master Plan

> The product was renamed from the original demo brand "Nokshi Air" to **ASIF AIR**. `src/config/brand.ts` is authoritative.
**Bangladesh domestic flight booking with a seat-first 3D experience**
Prices in BDT (৳) · Asia/Dhaka timezone · Bangla + English · Deployed on Vercel

---

## 0. Read this first: the brand decision (important for a commercial product)

You asked to use **Biman Bangladesh Airlines** for the 3D plane and animations. For a product you plan to **sell**, do not ship Biman's name, logo, Balaka (stork) mark or livery without written permission from Biman. Their trademarks belong to them. Using them without a licence can get your site taken down and kill the sale.

The recommended approach is also a better business model:

1. **Build it white-label.** Every brand element (name, colours, logo, livery texture, fleet, routes) lives in one config file: `src/config/brand.ts` plus `/public/brand/*`.
2. **Demo it as "Nokshi Air"**, an original brand named after *nokshi kantha*, the embroidered quilt of Bengal. The seat fabric, boarding pass and loading screens use original nokshi stitch patterns. It feels deeply Bangladeshi and belongs to you.
3. **Sell it** to Biman, US-Bangla, Novoair, Air Astra or large travel agencies. Swap `brand.ts` and the livery texture, and the product becomes theirs in a day. Each of these carriers is a potential buyer.

Fleet realism (public data, Nov 2026): domestic Bangladesh flying uses mainly **Dash 8-400 (Q400) turboprops**, **ATR 72-600s** and **Boeing 737-800s**. Biman flies 5 Dash 8-400s and 4 737-800s. We model three generic, unbranded 3D aircraft types (no airline logos, names or real liveries):

| Code | Class of aircraft | Cabin |
|---|---|---|
| **TP-78** | Dash 8-400-class turboprop | 2-2, all economy |
| **TP-72** | ATR 72-600-class turboprop | 2-2, all economy |
| **JET-189** | 737-800-class narrowbody | 3-3, with a 2-row business cabin |

Layouts: TP-78 is 19 rows × 4 plus a 2-seat row 20 (78); TP-72 is 18 rows × 4 (72); JET-189 is 2 business rows in 2-2 plus rows 3–31 in 3-3 (182). Seat capacity is always computed from the layout, never hard-coded. `JET-189` is a type code only: never display "189" to users. Each aircraft takes a **livery** (texture + primary and secondary colours) from `src/config/liveries/`. The product ships three original nokshi-style demo liveries; real airline liveries may only be added with written permission from that airline. Do not use any airline's copyrighted 3D model files.

> **Note:** Taking real bookings for a real airline also requires that airline's inventory API or GDS/NDC access, a payment merchant account (trade licence, bank account) and CAAB compliance. Until a carrier signs, the product runs with **its own demo inventory** (fully working, but with simulated flights).

---

## 1. Product vision

> "You don't pick a seat. You *preview your flight.*"

Other booking sites show a grey grid. Nokshi Air shows **the real plane, a seat score, and the view from your window before you pay.** The seat experience is the product. Everything else gets you there quickly and sends you off with a beautiful boarding pass you want to share.

### Navigation (bottom tab bar on mobile, top nav on desktop)
| Tab | Purpose |
|---|---|
| **Book** | Search (From/To, date, passengers), fare calendar, results, then the seat experience, payment and boarding pass |
| **Trips** | Upcoming and past trips, live flight status, boarding passes (offline-capable), change or cancel |
| **Fleet** | Explorable 3D aircraft: orbit, cutaway cabin, specs, "where's the quietest seat" |
| **Routes** | Animated map of Bangladesh with all routes, flight times and "what you'll see" per route |
| **Profile** | Account, saved passengers (NID/passport optional), seat preferences, language, Sky Miles |
| *(hidden)* **Help** | FAQ, baggage rules, live chat later |

### Domestic network (seed data)
DAC Dhaka · CGP Chattogram · CXB Cox's Bazar · ZYL Sylhet · JSR Jashore · RJH Rajshahi · SPD Saidpur · BZL Barishal
Trunk routes (JET-189): DAC–CGP, DAC–CXB. All others: TP-78 or TP-72.

### Cabin classes (all prices in BDT; sample fares, set by admin)
| Class | Where | Includes | Sample DAC–CXB |
|---|---|---|---|
| **Economy Lite** | rear rows | 7 kg cabin bag only, no change | ৳4,999 |
| **Economy Standard** | middle | 20 kg checked bag, change with a fee | ৳6,499 |
| **Economy Posh** | front economy | 34" pitch, 30 kg, priority boarding, free change, snack box | ৳8,999 |
| **Business** | JET-189 rows 1–2 (2-2) | 40 kg, lounge, flat fee change, meal | ৳15,999 |

Dynamic pricing: base fare × demand multiplier (load factor, days-to-departure, Eid or holiday calendar). Taxes are shown separately (domestic travel tax, airport fees as line items, configured in the admin panel, never hard-coded).

---

## 2. Signature features (the "viral aura")

1. **Cinematic 3D login and home.** A real-time 3D aircraft (React Three Fiber) flies through volumetric clouds over a stylised Bangladesh river delta at golden hour. The camera follows the mouse or the phone's gyro (with permission). The time of day matches Dhaka's real local time (dawn, noon, sunset or night sky).
2. **Fuselage fly-through seat selection.** Tap "Choose seat": the camera flies into the aircraft, the roof peels away (cutaway shader), and the cabin appears seat by seat with a stagger animation. Seats are colour-coded by class; taken seats are dimmed; seats other passengers are holding right now pulse (real time).
3. **Seat Score™ (0–100).** Every seat gets a score with reasons:
   - view (wing or propeller blocking the view, window alignment),
   - noise (the propeller rows on TP-78 and TP-72 are loud; on JET-189, the wing and engine rows and the rear),
   - legroom (exit row, bulkhead, Posh pitch),
   - comfort (near the lavatory or galley, recline limited),
   - **sun side**, computed from the flight's bearing and departure time ("Morning sun on the left side on DAC→CXB"),
   - **landmark side** ("Bay of Bengal view on the right approaching Cox's Bazar", "tea gardens on the left descending into Sylhet", "Kanchenjunga, front-right, on clear winter mornings to Saidpur"). These are labelled as best-effort, because the flight path can vary.
   A "Best seat for me" button ranks seats using the user's saved preferences.
4. **Live window preview.** Select a window seat and the screen becomes an oval aircraft window. It shows the actual sky for that departure time, parallax clouds moving in the correct direction for that side of the plane, the wing tip or spinning propeller if your row has one, and a pull-down window shade. Optional soft engine hum (off by default, starts on a tap).
5. **Boarding pass that people screenshot.** An animated boarding pass with a nokshi-stitch border, PNR, gate, seat, class colour, QR code (signed token) and an "Add to Wallet" style card. **"Share as Story"** creates a 9:16 image: "I'm flying DAC→CXB, seat 7F, Seat Score 92" plus your window view. This is the growth loop.
6. **Fly with friends.** Hold a seat block and share a link. Friends pick seats next to you within 10 minutes and pay separately.
7. **Fare calendar heat strip.** Prices for 30 days in one swipeable strip, with Eid and holiday rush flagged.
8. **Bangla first.** Full Bangla UI (Hind Siliguri), Bangla numerals optional, ৳ formatting with lakh separators (৳1,25,000).
9. **Works on budget Android.** Automatic quality tiers; low-end phones get a gorgeous 2.5D fallback, never a broken page.
10. **Your first flight.** First-time flyers get a gentle "what to expect" walkthrough (check-in time, security, boarding) and a "My first flight" badge on the pass. Many domestic flyers are new to flying; this earns real word of mouth.

---

## 3. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript (strict)** | SSR/SEO, route handlers, first-class on Vercel |
| Styling | Tailwind CSS + CSS variables tokens + shadcn/ui primitives | speed with consistency |
| 3D | **three.js via React Three Fiber + drei**, postprocessing | declarative 3D, ecosystem |
| Motion | GSAP (camera timelines) + Framer Motion (UI) | cinematic + UI transitions |
| Models | Original low-poly aircraft made in Blender, exported as **glTF + Draco/Meshopt, KTX2 textures** | small downloads (< 2.5 MB hero) |
| Database | **Neon Postgres via the Vercel Marketplace** (Vercel's own "Vercel Postgres" is discontinued; the Marketplace integration injects `DATABASE_URL`) | serverless Postgres, branching |
| ORM | Drizzle ORM + drizzle-kit migrations | typed SQL, fast cold starts |
| Cache / locks | **Upstash Redis (Vercel Marketplace)** | seat holds with TTL, rate limiting |
| Realtime | Ably (or Pusher) channels per flight | Vercel functions can't hold websockets |
| Auth | Auth.js or Better Auth (email + password, Google, phone OTP later), Argon2id hashing | secure sessions |
| Payments | **SSLCommerz** (covers bKash, Nagad, Rocket, cards) behind a `PaymentProvider` interface; direct bKash later | the standard in Bangladesh |
| Email/SMS | Resend (email), a Bangladeshi SMS gateway behind an interface | ticket delivery |
| Files | Vercel Blob (generated boarding pass images) | |
| Validation | Zod everywhere (env, inputs, API responses) | |
| Observability | Sentry + Vercel Analytics + Speed Insights | |
| Testing | Vitest (unit), Playwright (E2E, mobile viewports incl. 440×956), k6 (seat-lock load test) | |

---

## 4. Architecture

```
app/
  (marketing)/            landing, about
  (auth)/login, signup    3D hero + forms
  (app)/book, trips, fleet, routes, profile
  api/
    auth/*
    flights/search        GET  ?from&to&date&pax
    flights/[id]/seats    GET  seat map + availability + scores
    holds                 POST create hold (idempotency key) · DELETE release
    bookings              POST create from hold · GET list
    bookings/[pnr]        GET · PATCH change · DELETE cancel
    payments/init         POST → SSLCommerz session
    payments/ipn          POST webhook (validated, idempotent)
    boarding-pass/[pnr]   GET pass data + signed QR
    cron/release-holds    GET (Vercel Cron) · cron/reconcile-payments
src/
  config/brand.ts         ALL branding (white-label)
  contracts/              shared Zod schemas + TS types (the agents' contract)
  server/                 db, repositories, services, errors, payment providers
  features/seat-experience/  3D scene, seat map, Seat Score, window view
  features/boarding-pass/
  lib/                    money (poisha ints), dates (Asia/Dhaka), i18n
```

### Data model (Postgres)
- `users` (id, email, phone, name_en, name_bn, password_hash, locale, prefs jsonb, created_at)
- `airports` (iata PK, name_en, name_bn, city, lat, lng, tz)
- `aircraft_types` (code PK, name, layout jsonb: rows, columns, aisles, wing_rows, prop_rows, exit_rows, galley, lav)
- `aircraft` (tail PK, type_code FK)
- `routes` (id, origin FK, dest FK, distance_km, bearing_deg, block_minutes, landmarks jsonb)
- `flights` (id, flight_no, route_id, aircraft_tail, dep_at timestamptz, arr_at, status enum, gate)
- `fare_classes` (code PK: LITE/STD/POSH/BIZ, name_en, name_bn, baggage_kg, rules jsonb)
- `flight_fares` (flight_id, class_code, base_poisha bigint, inventory int, PK(flight_id,class_code))
- `seats` (flight_id, seat_no, class_code, features text[], score int, score_reasons jsonb, PK(flight_id, seat_no))
- `bookings` (id, pnr UNIQUE, user_id, status enum: HELD/PENDING_PAYMENT/CONFIRMED/CANCELLED/EXPIRED, total_poisha, currency 'BDT', idempotency_key UNIQUE, created_at)
- `passengers` (id, booking_id, full_name, type ADT/CHD/INF, dob, doc_type, doc_no_encrypted)
- `seat_assignments` (flight_id, seat_no, booking_id, passenger_id, **UNIQUE(flight_id, seat_no)**) ← the final guard against double booking
- `payments` (id, booking_id, provider, tran_id UNIQUE, val_id, amount_poisha, status, raw jsonb)
- `payment_events` (id, provider_event_id UNIQUE, payload, processed_at) ← webhook idempotency
- `audit_logs` (actor, action, entity, entity_id, data, at)

**Money is always an integer of poisha** (৳1 = 100 poisha). Never use floats for money.

### Seat hold flow (no double booking, ever)
1. User taps a seat. `POST /api/holds` with `Idempotency-Key`.
2. Redis `SET hold:{flight}:{seat} {holdId} NX EX 600` (10 minutes). If it fails, return `409 SEAT_TAKEN` and the UI animates the seat to "taken".
3. Publish `seat.held` to the flight's Ably channel, so other users see it pulse.
4. Booking + payment init inside a DB transaction; `seat_assignments` UNIQUE constraint is the final guard.
5. Payment IPN validated with SSLCommerz's validation API, then booking CONFIRMED and the seat finalised (`seat.booked` event).
6. Expired holds released by TTL, plus `cron/release-holds` for DB-side cleanup; `seat.released` event.

---

## 5. Exception handling & reliability (production rules)

**Error model.** One `AppError` class with a `code` (e.g. `SEAT_TAKEN`, `HOLD_EXPIRED`, `PAYMENT_FAILED`, `PAYMENT_AMOUNT_MISMATCH`, `FLIGHT_DEPARTED`, `VALIDATION`, `RATE_LIMITED`, `UNAUTHORIZED`, `NOT_FOUND`, `UPSTREAM_UNAVAILABLE`, `INTERNAL`), an HTTP status, a safe message in English and Bangla, and `details`. Every route handler is wrapped by `withApi()`, which turns any thrown error into the same JSON shape: `{ error: { code, message, requestId } }`. Unknown errors become `INTERNAL`, are logged to Sentry with the `requestId`, and never leak stack traces.

| Risk | Handling |
|---|---|
| Two users click the same seat | Redis NX lock + DB UNIQUE; loser gets `SEAT_TAKEN` with a friendly animation and 3 nearby suggestions with similar scores |
| Hold expires during payment | 10-minute visible countdown; at expiry, IPN that arrives late triggers an auto-refund path or re-hold if the seat is still free |
| Payment webhook arrives twice / out of order | `payment_events.provider_event_id` UNIQUE; state machine allows only legal transitions |
| Amount tampering | Server recomputes the price; IPN amount must equal `total_poisha`, else `PAYMENT_AMOUNT_MISMATCH` + flag for review |
| User closes tab after paying | Success page polls booking status; reconcile cron queries SSLCommerz for PENDING payments older than 15 minutes |
| Double-submit / retry | `Idempotency-Key` on holds, bookings and payment init |
| DB or Redis down | Retries with jitter (max 3); circuit breaker; search keeps working from cache; booking shows a clear "try again" state |
| WebGL unsupported / context lost / low-end GPU | Capability detection → quality tier High / Medium / Low / 2.5D SVG fallback; `webglcontextlost` handler swaps to fallback without a reload |
| Slow network (2G/3G) | Hero model is progressive (low-poly first); seat map works before the 3D model loads |
| Offline at the airport | Boarding passes cached by a service worker (PWA) |
| Abuse | Upstash rate limits (login 5/min, holds 20/min per user), bot protection on signup, max 9 passengers per booking, max 2 active holds per user |
| Bad input | Zod on every boundary; `env.ts` validates env at boot and fails fast |
| Timezones | Store UTC, display Asia/Dhaka; date pickers never show past departures |
| UI crashes | React error boundaries per feature; the 3D scene crashing never takes down checkout |

**Security:** HTTPS only, secure httpOnly cookies, CSRF protection on mutations, CSP headers, Argon2id passwords, document numbers encrypted at rest (AES-GCM with a key in env), signed QR tokens (HMAC) for boarding passes, least-privilege DB role, no secrets in client bundles, audit logs for admin actions, privacy notice under Bangladesh data-protection law.

---

## 6. Performance & accessibility budgets
- LCP < 2.5 s on a mid Android over 4G; JS on first route < 180 KB gzipped (3D loaded lazily).
- Hero glTF < 2.5 MB; cabin model < 1.5 MB; 60 fps on iPhone 18 Pro Max, ≥ 30 fps on mid Android (adaptive DPR).
- `prefers-reduced-motion`: replace fly-throughs with fades; all info available without animation.
- Every seat focusable by keyboard with a screen-reader label ("Seat 7F, window, Economy Posh, score 92, ৳8,999"); colour is never the only signal (icons + patterns).
- WCAG 2.2 AA contrast; 44 px touch targets; Bangla font loading with `font-display: swap`.

---

## 7. The build: 2 agents, both Claude Opus 5.5 at medium effort

The main Claude Code session is the **orchestrator** (also Opus 5.5, medium). It plans, assigns, reviews and merges. It delegates to exactly two custom subagents:

| Agent | Owns | Never touches |
|---|---|---|
| **`platform-engineer`** | DB schema + migrations + seed, auth, all `/api` routes, seat-hold engine, payments, realtime publishing, errors, security, cron, tests for server, Vercel config | 3D scenes, visual components |
| **`experience-engineer`** | design tokens, all pages & components, 3D (R3F), animations, Seat Score UI, window view, boarding pass, i18n, accessibility, performance tiers, Playwright UI tests | DB schema, server business logic |

**The contract:** `src/contracts/` (Zod schemas + types for every API) is written by `platform-engineer` in Phase 1 and frozen. Changes need the orchestrator's approval. `experience-engineer` builds against MSW mocks generated from the same contracts, so both agents work in parallel from day one.

### Phases (each ends with a review gate by the orchestrator)
| Phase | platform-engineer | experience-engineer | Gate |
|---|---|---|---|
| **0 Setup** | Next.js app, TS strict, lint, Vitest, env validation, Drizzle + Neon, Upstash, Sentry | Tailwind tokens, fonts (Bangla + Latin), layout shell, nav tabs | `pnpm build` passes; monitor shows live status |
| **1 Foundation** | schema, migrations, seed (airports, aircraft types, routes, 60 days of flights), auth, contracts | login/signup pages with 3D hero v1, quality tiers, 2.5D fallback | sign up → log in → home works |
| **2 Search** | search API, fares, dynamic pricing, fare calendar API | search form, fare calendar strip, results list, skeletons, empty and error states | search DAC→CXB returns flights |
| **3 Seats (hero)** | seat map API, Seat Score engine (sun side, landmarks, prop/wing), hold engine, Ably events, load test | fly-through cabin, seat map 3D + 2D, Seat Score card, "best seat for me", live holds, window preview | two browsers: same seat → one wins |
| **4 Pay & pass** | bookings, SSLCommerz sandbox, IPN, reconcile cron, boarding pass + signed QR, email | checkout, countdown, payment result states, animated boarding pass, Share as Story image | sandbox payment → confirmed pass |
| **5 Rest of app** | trips, change/cancel rules, profile APIs, fleet/routes data | Trips, Fleet 3D explorer, Routes map, Profile, Bangla translation pass | all tabs complete |
| **6 Harden** | security headers, rate limits, audit, backups, chaos tests | Lighthouse ≥ 90 mobile, a11y audit, reduced motion, offline PWA | E2E suite green |
| **7 Launch** | production env on Vercel, domain, monitoring alerts | landing page, OG images, demo video capture | go-live checklist |

### Live agent-work visualisation (separate from the product)
Both agents and the orchestrator update **`progress/status.json`** after every step: task state, percent, files touched and a `log[]` line (read / write / edit / bash / test / gate / blocked). The standalone **`monitor/agent-monitor.html`** (not part of the Next.js app, never deployed) polls that file every 2 s. It shows the two agents as aircraft flying a route through the 8 phase waypoints, plus a live activity feed, task boards and gate results. Serve it with `npx serve . -l 4321`. It is mobile-first, so it fits an iPhone 18 Pro Max screen (440 CSS px wide) as well as a laptop next to the terminal. If it can't find the file, it runs a realistic simulation.

---

## 8. Launch & growth plan
- **Pre-launch (2 weeks):** 20-second screen recording of "tap a window seat → clouds", posted to TikTok, Reels, Facebook groups (travel BD, Cox's Bazar tourism). Caption: "Booked my seat after seeing the view first."
- **Launch week:** "Share your Seat Score" contest (highest score story wins a free DAC–CXB ticket, if a carrier partner sponsors it).
- **Built-in loop:** every Share-as-Story image carries the link and a "Preview your seat" CTA.
- **Seasonal hooks:** Eid rush fare alerts, winter "Kanchenjunga from the window" route page for Saidpur, monsoon "cloud surfing" campaign.
- **Sales pitch to airlines:** demo video + live link + metrics (conversion uplift from seat preview, ancillary revenue from Posh upgrades). Price as setup fee + monthly licence or per-booking fee.

---

## 9. Definition of done (production)
- [ ] No double booking under a 200-concurrent-user k6 test on one flight
- [ ] Payment sandbox: success, fail, cancel, duplicate IPN, late IPN, amount mismatch all handled
- [ ] Lighthouse mobile: Performance ≥ 85 (3D page), ≥ 95 (other pages); Accessibility ≥ 95
- [ ] Works on iPhone 18 Pro Max (Safari), mid Android (Chrome), desktop; 2.5D fallback tested with WebGL disabled
- [ ] Full Bangla translation reviewed by a native speaker
- [ ] Sentry alerting, Vercel cron jobs, DB backups configured
- [ ] Brand fully swappable via `src/config/brand.ts`
