# Production checklist (Vercel)

Work through this top to bottom. Nothing here has been run against a real service yet.

## 1. Environment variables
Names and rules are validated in `src/env.ts`. A missing variable never takes pages down: the
feature that needs it answers `UPSTREAM_UNAVAILABLE` (or is silently off where noted). Set them in
the Vercel project settings, separately for Production and Preview. Never reuse production secrets
or the production database in Preview.

| Variable | Needed for | Required | Source and notes |
|---|---|---|---|
| `DATABASE_URL` | Everything stored: accounts, search, bookings, payments | Yes | Neon (Marketplace). Pooled connection string. |
| `DATABASE_URL_UNPOOLED` | `pnpm db:migrate` | For migrations | Neon (Marketplace). Direct connection. |
| `KV_REST_API_URL` | Seat holds, rate limits, cache. Login, signup, holds, booking and payment writes fail without it. | Yes | Upstash Redis (Marketplace). |
| `KV_REST_API_TOKEN` | Same | Yes | Upstash. Use the read-write token, not the read-only one. |
| `QR_SIGNING_SECRET` | Boarding pass QR codes | Yes | `openssl rand -base64 32` (at least 32 characters). Changing it invalidates issued QR codes. |
| `DOC_ENCRYPTION_KEY` | Passenger document numbers (bookings and saved passengers) | Yes | `openssl rand -base64 32` (exactly 32 bytes). **Back it up.** Losing or changing it makes stored numbers unreadable; there is no rotation tool. |
| `CRON_SECRET` | Both cron jobs; operator view of `/api/health` | Yes | At least 16 characters. Vercel Cron sends it as a bearer token. |
| `SSLCZ_STORE_ID` | Payments | Yes to sell | SSLCommerz merchant panel. |
| `SSLCZ_STORE_PASSWORD` | Payments | Yes to sell | SSLCommerz. |
| `SSLCZ_IS_LIVE` | Chooses sandbox or live gateway | Yes in production (`true`) | Defaults to `false` (sandbox). Keep `false` everywhere else. |
| `APP_URL` | Gateway return and IPN URLs | Recommended | `https://your-domain` without a path. Falls back to Vercel's own address. |
| `RESEND_API_KEY` | Confirmation email | Yes to send email | Resend. Without it no email is sent and nothing fails. |
| `EMAIL_FROM` | Sender address | With Resend | `Name <tickets@your-domain>` on a verified domain. |
| `ABLY_API_KEY` | Live seat updates | Optional | Ably, `appId.keyId:secret`. Without it the seat map polls. |
| `SENTRY_DSN` | Server error reporting | Strongly recommended | Sentry project DSN. |
| `NEXT_PUBLIC_SENTRY_DSN` | Adds a self-hosted Sentry origin to the CSP | Optional | Browser reporting is not wired yet. |
| `NEXT_PUBLIC_API_MOCKING` | Serves the API from mocks | **Must be unset in Production** | The build fails if it is `enabled` there. |
| `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Nothing yet | No | Reserved. Sessions are random tokens in Postgres; Google sign-in is not built. |
| `VERCEL_ENV`, `VERCEL_URL`, `VERCEL_PROJECT_PRODUCTION_URL` | URLs, Sentry environment | Set by Vercel | Keep "automatically expose system environment variables" on. |

`NEXT_PUBLIC_*` values are fixed at build time: redeploy after changing one.

## 2. Services
### Neon and Upstash (Vercel Marketplace)
- [ ] Add Neon from the Marketplace; confirm `DATABASE_URL` and `DATABASE_URL_UNPOOLED` exist.
- [ ] Add Upstash Redis; confirm `KV_REST_API_URL` and `KV_REST_API_TOKEN` exist (rename or copy
      them if the integration uses another prefix).
- [ ] Put the database, Redis and the Vercel function region close together (and close to
      Bangladesh, for example Singapore).
- [ ] Use separate databases and Redis instances for Preview.
- [ ] Redis eviction off: seat locks must not be evicted under memory pressure.
- [ ] Set up backups: `docs/backup-and-restore.md`.

### Ably
- [ ] Create an app and an API key with publish and subscribe on `flight:*` only. The browser only
      receives short-lived subscribe tokens from `/api/realtime/token`.

### SSLCommerz
- [ ] Test the whole flow in the sandbox first. The integration follows the published guide and has
      **not been verified against the sandbox**: success, fail, cancel, duplicate IPN, late IPN and
      amount mismatch all need a real run.
- [ ] Complete merchant onboarding for live credentials.
- [ ] Register the IPN URL `https://your-domain/api/payments/ipn` in the merchant panel.
- [ ] Ask whether outgoing IP allow-listing applies to the validation API (Vercel has no fixed
      outgoing address by default).
- [ ] Set `SSLCZ_IS_LIVE=true` in Production only, then make one small real payment and refund it.

### Resend
- [ ] Verify the sending domain (SPF, DKIM, DMARC), create a sending-only key, set `EMAIL_FROM`.

### Sentry
- [ ] Create the project, set `SENTRY_DSN`, add the rules in `docs/alerting.md`.

## 3. Database: migrations and data
Order matters. Migrate **before** deploying code that needs the new schema; all migrations so far
are additive, so the previous release keeps working.

1. `0000_left_roxanne_simpson`
2. `0001_empty_scarlet_spider`
3. `0002_careless_komodo`
4. `0003_lowly_raza` (saved passengers, refunds, flight changes, per-passenger fare)

- [ ] From a trusted machine, with the production `DATABASE_URL_UNPOOLED` in the shell:
      `pnpm db:migrate`. Note that the tooling also reads `.env.local`; check which database you are
      pointing at.
- [ ] First launch only: `pnpm db:seed` (demo catalogue, fees, holidays and 60 days of flights).
      Review fares, fees and holiday dates before selling; they are sample values.
- [ ] Flights are not extended automatically. Re-run `pnpm db:seed` weekly (it adds missing days;
      it also overwrites airports, aircraft and routes with the values in the code).
- [ ] Never edit the schema by hand.

## 4. Cron jobs and plan limits
`vercel.json` runs each once a day: release holds at 18:00 UTC (midnight in Dhaka), reconcile
payments at 18:30 UTC.

- Hobby plan: cron jobs can run at most **once a day** and at an imprecise time within the hour,
  functions have short time limits, and the plan is **not licensed for commercial use**. Check the
  current limits in the Vercel documentation.
- Holds and unpaid bookings stay correct on a daily schedule: Redis locks expire by themselves and
  stale bookings are also expired when seats, holds or bookings are read.
- A lost IPN is only recovered by the reconcile job. **For real sales use a paid plan** and
  schedule it every 5 to 15 minutes (`*/10 * * * *`), and release holds every few minutes.
- [ ] After deploying, trigger both jobs from the dashboard and check they answer 200.

## 5. Security
- [ ] Load every page with the browser console open: no Content-Security-Policy violations
      (`proxy.ts`, `src/server/security/headers.ts`). Include the 3D views, window view, payment
      redirect, live seat updates and the share image.
- [ ] Vercel preview toolbar scripts are blocked by the CSP; disable the toolbar or accept that.
- [ ] HSTS includes subdomains: confirm every subdomain serves HTTPS.
- [ ] Enable Vercel's firewall or bot protection for signup, login and search.
- [ ] Restrict who can read the production environment variables and database.
- [ ] Optional: revoke `UPDATE` and `DELETE` on `audit_logs` from the application's database role.
- [ ] Publish privacy, refund and baggage policies; set how long personal data is kept.

## 6. Operations that are manual today
- Refunds: nothing is paid back automatically. Work through `refund_requests` and payments in
  `REVIEW` (queries in `docs/alerting.md`), then update their status.
- Flight changes with money due: stored in `booking_changes` as `MANUAL_REVIEW`. There is no staff
  tool, and the passenger's new seats are held for only 10 minutes. Until online payment of the
  difference is built, decide how support completes these (or hide that path in the UI).
- Cancelling a flight (setting its status) has no admin screen and sends no notification.

## 7. Before launch
- [ ] `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e`
- [ ] k6 seat contention test against a staging database (`scripts/k6/`); never production.
- [ ] `GET /api/health` answers 200; with the cron secret, every needed group shows `true`:
      `curl -H "Authorization: Bearer $CRON_SECRET" https://your-domain/api/health`
- [ ] Uptime monitor and alerts in place.
- [ ] Restore drill done once.
- [ ] Rollback plan: redeploy the previous Vercel deployment (migrations stay; they are additive).
