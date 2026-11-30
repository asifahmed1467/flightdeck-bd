# Backup and restore (Neon Postgres)

Postgres is the only system of record. Upstash Redis holds short-lived data (seat locks, rate
limits, caches) and is not backed up: after losing it, holds simply expire and
`UNIQUE(flight_id, seat_no)` still prevents double booking.

Check the current limits and prices for your plan in the Neon documentation; do not assume the
values below without confirming them.

## What protects the data

| Layer | Covers | Action needed |
|---|---|---|
| Point-in-time restore (Neon history) | Mistakes and bad deploys inside the history window | Set the window in the Neon project settings. The default is short; use at least 7 days in production (paid plan). |
| Scheduled snapshots, if your plan offers them | Older restore points | Enable daily snapshots and choose a retention period. |
| Off-site logical dump | Loss of the Neon project or account | Run `pg_dump` daily from a machine or CI job outside Neon and Vercel. |
| Encryption key backup | Reading passenger document numbers | Store `DOC_ENCRYPTION_KEY` in a password manager. A database backup without it cannot be decrypted. |

Targets to agree with the business: lose at most 24 hours of data if only dumps survive (minutes
with point-in-time restore), and be selling again within 4 hours.

## Off-site dump

Use the direct (unpooled) connection string and a `pg_dump` whose major version is at least the
server's. The file holds personal data: encrypt it and restrict access.

```bash
pg_dump "$DATABASE_URL_UNPOOLED" --format=custom --no-owner --file="nokshi-$(date -u +%Y%m%dT%H%MZ).dump"
```

Keep 30 daily and 12 monthly dumps unless your privacy policy requires less.

## Restore

### 1. Stop writes
Prevent new bookings and payments while restoring: take the production deployment offline in the
Vercel dashboard (or restrict access to it). Note the time (UTC) of the incident.

SSLCommerz keeps sending IPNs. Those that fail are recovered afterwards by the reconcile job and
the gateway's merchant panel.

### 2a. Point-in-time restore (preferred)
1. In the Neon console create a new branch from a timestamp just before the incident.
2. Check it (see "Verify") with that branch's connection string.
3. Either restore the production branch to that point with Neon's restore feature, or point
   `DATABASE_URL` and `DATABASE_URL_UNPOOLED` at the new branch and redeploy. With the Marketplace
   integration, confirm that it does not overwrite manually changed values.

### 2b. From a dump
Restore into a new, empty database, never over the damaged one.

```bash
pg_restore --dbname="$NEW_DATABASE_URL_UNPOOLED" --no-owner --exit-on-error nokshi-YYYYMMDDTHHMMZ.dump
```

Then run any migrations newer than the dump (`pnpm db:migrate`, with the new URL set).

### 3. Verify
```sql
-- No seat sold twice (must return no rows).
select flight_id, seat_no, count(*) from seat_assignments group by 1, 2 having count(*) > 1;
-- Confirmed bookings without a validated payment (investigate every row).
select b.pnr from bookings b
where b.status = 'CONFIRMED'
  and not exists (select 1 from payments p where p.booking_id = b.id and p.status = 'VALIDATED');
select count(*) from users;
select max(created_at) from bookings;
select max(at) from audit_logs;
```

### 4. Reconcile money
Payments made after the restore point are missing from the database. Export the gateway's
transactions for that period, compare by `tran_id`, and refund or re-book each unmatched one.
Review `refund_requests` and `booking_changes` too: anything staff completed after the restore
point must not be done twice.

### 5. Reopen
Clear the Redis keys with the prefixes `hold:` and `idem:` (they refer to the old data), restore
access, then run both cron jobs once from the Vercel dashboard.

## Drill
Once a quarter, restore the latest dump into a scratch Neon branch, run the checks above, record
how long it took, and delete the branch.
