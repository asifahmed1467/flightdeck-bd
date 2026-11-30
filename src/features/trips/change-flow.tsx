'use client';

import Link from 'next/link';
import { useState } from 'react';

import { FailurePanel } from '@/components/states/failure-panel';
import { StatePanel } from '@/components/states/state-panel';
import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import { addDays } from '@/config/schedule';
import { SearchResponseSchema } from '@/contracts/search';
import { TripsResponseSchema, type Trip } from '@/contracts/trips';
import { useApiQuery } from '@/features/api/use-api-query';
import { TextField } from '@/features/auth/text-field';
import { SignInPanel } from '@/features/checkout/sign-in-panel';
import { lastDate } from '@/features/search/search-model';
import { format } from '@/i18n/dictionary';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';
import { dhakaDateKey, formatDhakaTime } from '@/lib/time';

import { ChangeSeats } from './change-seats';

/** Same route, new date, new flight, new seats, a quote, then the change or a request. */
export function ChangeFlow({ pnr, today }: { pnr: string; today: string }) {
  const { t } = useI18n();
  const copy = t.trips.changePage;
  const query = useApiQuery('/api/trips', TripsResponseSchema);

  if (query.failure) {
    if (query.failure.kind === 'api' && query.failure.code === 'UNAUTHORIZED') {
      return <SignInPanel returnPath="/book" />;
    }
    return <FailurePanel failure={query.failure} onRetry={query.reload} />;
  }
  if (!query.data) return <StitchProgress label={t.trips.loading} className="py-10" />;
  const trip = [...query.data.upcoming, ...query.data.past].find((item) => item.booking.pnr === pnr);
  if (!trip?.actions.change || trip.pendingChange) {
    return (
      <StatePanel tone="empty" title={copy.unavailable.title} body={copy.unavailable.body}>
        <Link href="/trips" className={buttonClass('primary')}>
          {t.result.trips}
        </Link>
      </StatePanel>
    );
  }
  return <PickFlight trip={trip} today={today} />;
}

function PickFlight({ trip, today }: { trip: Trip; today: string }) {
  const { t, locale } = useI18n();
  const copy = t.trips.changePage;
  const { booking } = trip;
  const current = dhakaDateKey(booking.flight.depAt);
  const [date, setDate] = useState(current < today ? addDays(today, 1) : current);
  const [flightId, setFlightId] = useState<string | null>(null);
  const count = (type: string) => booking.passengers.filter((p) => p.type === type).length;
  const search = new URLSearchParams({
    from: booking.flight.origin.iata,
    to: booking.flight.destination.iata,
    date,
    adults: String(count('ADT')),
    children: String(count('CHD')),
    infants: String(count('INF')),
  });
  const results = useApiQuery(
    flightId ? null : `/api/flights/search?${search.toString()}`,
    SearchResponseSchema,
  );

  if (flightId) {
    return (
      <ChangeSeats
        booking={booking}
        flightId={flightId}
        onBack={() => {
          setFlightId(null);
        }}
      />
    );
  }

  const flights = results.data?.flights.filter(
    (f) => f.id !== booking.flight.id && f.lowestFarePoisha !== null && f.status !== 'CANCELLED',
  );
  return (
    <div className="flex flex-col gap-4">
      <p className="font-semibold">
        {booking.flight.origin.city[locale]} → {booking.flight.destination.city[locale]}
      </p>
      <TextField
        id="change-date"
        type="date"
        label={copy.pickDate}
        min={today}
        max={lastDate(today)}
        value={date}
        onChange={(event) => {
          const next = event.target.value;
          if (next >= today && next <= lastDate(today)) setDate(next);
        }}
      />
      <h2 className="text-title font-semibold">{copy.flights}</h2>
      {results.failure ? <FailurePanel failure={results.failure} onRetry={results.reload} /> : null}
      {results.loading ? <StitchProgress label={copy.loading} /> : null}
      {flights?.length === 0 ? (
        <StatePanel tone="empty" title={copy.none.title} body={copy.none.body} />
      ) : null}
      <ul className="flex flex-col gap-2">
        {flights?.map((flight) => (
          <li
            key={flight.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-surface-raised p-4"
          >
            <span className="font-semibold">
              {formatDhakaTime(flight.depAt, locale)} → {formatDhakaTime(flight.arrAt, locale)}
            </span>
            <span className="text-small text-ink-muted">
              {format(copy.from, { price: formatBDT(flight.lowestFarePoisha ?? 0, locale) })}
            </span>
            <button
              type="button"
              className={buttonClass('secondary')}
              onClick={() => {
                setFlightId(flight.id);
              }}
            >
              {copy.choose}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
