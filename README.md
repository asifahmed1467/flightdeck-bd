# Nokshi Air (flightdeck-bd)

A flight booking web app for Bangladesh domestic routes, built around choosing a seat you can preview. It uses a demo brand and its own demo inventory; it is not affiliated with any airline.

**Live demo:** https://aeroplane-five.vercel.app

## Features

- Search eight airports with a 30-day fare calendar, in English and Bangla, with prices in ৳
- 3D cabin and accessible 2D seat map, Seat Score with reasons, live window view
- Ten-minute seat holds backed by Redis and a database uniqueness constraint
- Checkout, SSLCommerz payment integration, QR boarding pass and shareable story image
- Trips, fleet explorer, route map, profile and offline boarding passes
- White-label branding and liveries from `src/config`

## Stack

Next.js (App Router), TypeScript, Tailwind CSS, React Three Fiber, Drizzle ORM, Neon Postgres, Upstash Redis, Zod, Vitest and Playwright.

## Run locally

Requires Node 24 or newer and pnpm.

```bash
pnpm install
cp .env.example .env.local   # fill in your own values
pnpm db:migrate
pnpm db:seed
pnpm dev
```

To try the app on demo data without a backend, set `NEXT_PUBLIC_API_MOCKING=enabled` in `.env.local`.

## Project status

In development, not ready for real bookings.

- Type check, production build and format check pass.
- Unit tests: 299 of 300 pass. Lint reports 16 errors. The browser tests have not been completed on the current code.
- SSLCommerz, Ably and Resend have not been exercised against the real services.
- Bangla copy needs a native review, and the privacy notice is a draft.

See `docs/production-checklist.md` before deploying, and `PLAN.md` for the full specification.
