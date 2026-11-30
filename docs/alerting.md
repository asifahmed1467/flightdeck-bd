# Alerting (Sentry and uptime)

## What is sent today
- Server errors only. `withApi()` reports every 5xx with the tag `request_id`; unhandled request
  errors arrive through `instrumentation.ts`. Failed realtime publishes are tagged `realtime`, and
  failed payment reconciliation is tagged `cron=reconcile-payments`.
- No request bodies, cookies or user info are collected (see `src/server/observability.ts`).
- Not wired: browser errors (`NEXT_PUBLIC_SENTRY_DSN` is read but nothing initialises a browser
  client) and source-map upload (`withSentryConfig` is not used), so stack traces show built code.

Set `SENTRY_DSN` in Production (and Preview if wanted). Events carry `environment` = `VERCEL_ENV`.

## Sentry alert rules
Create these in the Sentry project, filtered to `environment:production`. Start with the
thresholds below and tune them after two weeks of real traffic.

| Alert | Condition | Notify |
|---|---|---|
| New error | A new issue is created | Email or chat |
| Regression | A resolved issue happens again | Email or chat |
| Error spike | More than 20 events in 5 minutes | On-call |
| Gateway failing | More than 3 events mentioning `SSLCommerz` or `payments` in 10 minutes (events carry no route tag, so check the match against a sandbox failure) | On-call |
| Reconcile failing | Any event tagged `cron:reconcile-payments` | On-call |
| Dependency down | More than 10 `UPSTREAM_UNAVAILABLE` events in 5 minutes | On-call |
| Realtime degraded | More than 20 events with a `realtime` tag in 15 minutes | Email |

Add a cron monitor (or an uptime service's "heartbeat") for both cron paths so that a job that
stops running is noticed. The code does not send check-ins; the simplest option is a daily look at
Vercel's cron logs.

## Uptime
Point an external monitor at `GET /api/health` every 1 to 5 minutes and alert on two failures in a
row. It answers 503 when Postgres or Redis cannot be reached (or migration `0003` is missing).

## Things Sentry will not tell you (check daily)
These are business states in the database, not errors.

```sql
-- Money to refund or investigate.
select p.tran_id, p.amount_poisha, p.raw->>'reason' as reason, p.created_at
from payments p where p.status = 'REVIEW' order by p.created_at;

select b.pnr, r.amount_poisha, r.reason, r.created_at
from refund_requests r join bookings b on b.id = r.booking_id
where r.status = 'MANUAL_REVIEW' order by r.created_at;

-- Flight changes waiting for staff because money is due.
select b.pnr, c.due_poisha, c.to_flight_id, c.created_at
from booking_changes c join bookings b on b.id = c.booking_id
where c.status = 'MANUAL_REVIEW' order by c.created_at;

-- Schedule runway: re-run the seed well before this date.
select max(dep_at) from flights;
```
