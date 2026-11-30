'use client';

import { FailurePanel } from '@/components/states/failure-panel';
import { StatePanel } from '@/components/states/state-panel';
import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import { addDays } from '@/config/schedule';
import { SearchResponseSchema } from '@/contracts/search';
import { useApiQuery } from '@/features/api/use-api-query';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { dhakaDayStartUtc, formatDhakaDate } from '@/lib/time';

import { FlightCard } from './flight-card';
import { lastDate, searchQuery, type SearchForm } from './search-model';

const block = 'rounded-control bg-surface-sunken motion-safe:animate-pulse';

function Skeleton({ label }: { label: string }) {
  return (
    <div className="flex flex-col gap-4">
      <StitchProgress label={label} />
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          aria-hidden="true"
          className="flex flex-col gap-4 rounded-card border border-line bg-surface-raised p-4"
        >
          <div className={`${block} h-4 w-32`} />
          <div className={`${block} h-10`} />
          <div className="grid gap-2 sm:grid-cols-2">
            <div className={`${block} h-28`} />
            <div className={`${block} h-28`} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function Results({
  form,
  today,
  onPick,
}: {
  form: SearchForm;
  today: string;
  onPick: (date: string) => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.search.results;
  const query = useApiQuery(`/api/flights/search?${searchQuery(form)}`, SearchResponseSchema);

  if (query.loading) return <Skeleton label={copy.loading} />;
  if (query.failure) return <FailurePanel failure={query.failure} onRetry={query.reload} />;
  if (!query.data) return null;

  const { flights, fareClasses } = query.data;

  if (flights.length === 0) {
    return (
      <div role="status">
        <StatePanel tone="empty" title={copy.emptyTitle} body={copy.emptyBody}>
          {form.date > today ? (
            <button
              type="button"
              className={buttonClass('secondary')}
              onClick={() => {
                onPick(addDays(form.date, -1));
              }}
            >
              {copy.previousDay}
            </button>
          ) : null}
          {form.date < lastDate(today) ? (
            <button
              type="button"
              className={buttonClass('primary')}
              onClick={() => {
                onPick(addDays(form.date, 1));
              }}
            >
              {copy.nextDayAction}
            </button>
          ) : null}
        </StatePanel>
      </div>
    );
  }

  const heading = format(copy.heading, {
    from: t.search.cities[form.from],
    to: t.search.cities[form.to],
    date: formatDhakaDate(dhakaDayStartUtc(form.date), locale),
  });

  return (
    <section aria-label={heading} className="flex flex-col gap-4">
      <header>
        <h2 className="text-title font-semibold">{heading}</h2>
        <p role="status" className="text-small text-ink-muted">
          {format(copy.count, { count: localDigits(flights.length, locale) })} · {copy.timesNote}
        </p>
      </header>
      <ul className="flex flex-col gap-4">
        {flights.map((flight) => (
          <li key={flight.id}>
            <FlightCard flight={flight} fareClasses={fareClasses} passengers={form} />
          </li>
        ))}
      </ul>
    </section>
  );
}
