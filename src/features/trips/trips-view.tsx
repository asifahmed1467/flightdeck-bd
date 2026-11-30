'use client';

import Link from 'next/link';
import { useState } from 'react';

import { FailurePanel } from '@/components/states/failure-panel';
import { StatePanel } from '@/components/states/state-panel';
import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import { TripsResponseSchema } from '@/contracts/trips';
import { useApiQuery } from '@/features/api/use-api-query';
import { savedPassPnrs } from '@/features/boarding-pass/pass-store';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';

import { TripCard } from './trip-card';

export function TripsView() {
  const { t, locale } = useI18n();
  const copy = t.trips;
  const query = useApiQuery('/api/trips', TripsResponseSchema);
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [cancelled, setCancelled] = useState(false);
  const { data, failure } = query;

  if (failure?.kind === 'api' && failure.code === 'UNAUTHORIZED') {
    return (
      <StatePanel tone="empty" title={copy.signedOut.title} body={copy.signedOut.body}>
        <Link href="/login" className={buttonClass('primary')}>
          {t.auth.login.submit}
        </Link>
      </StatePanel>
    );
  }
  if (failure) {
    const passes = savedPassPnrs();
    return (
      <div className="flex flex-col gap-4">
        <FailurePanel failure={failure} onRetry={query.reload} />
        {passes.length > 0 ? (
          <section className="flex flex-col gap-2">
            <h2 className="font-semibold">{copy.saved}</h2>
            <div className="flex flex-wrap gap-2">
              {passes.map((pnr) => (
                <Link key={pnr} href={`/trips/${pnr}`} className={buttonClass('secondary')}>
                  {pnr}
                </Link>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    );
  }
  if (!data) return <StitchProgress label={copy.loading} className="py-10" />;

  const list = data[tab];
  const empty = tab === 'upcoming' ? copy.emptyUpcoming : copy.emptyPast;
  return (
    <div className="flex flex-col gap-4">
      <p role="status" className={cancelled ? 'font-semibold text-success' : 'sr-only'}>
        {cancelled ? copy.cancelPanel.done : ''}
      </p>
      <div role="group" aria-label={copy.tabs} className="flex gap-2">
        {(['upcoming', 'past'] as const).map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tab === name}
            onClick={() => {
              setTab(name);
            }}
            className={buttonClass(tab === name ? 'primary' : 'secondary')}
          >
            {copy[name]} ({localDigits(data[name].length, locale)})
          </button>
        ))}
      </div>
      {list.length === 0 ? (
        <StatePanel tone="empty" title={empty.title} body={empty.body}>
          <Link href="/book" className={buttonClass('primary')}>
            {t.common.goToBook}
          </Link>
        </StatePanel>
      ) : (
        list.map((trip) => (
          <TripCard
            key={trip.booking.pnr}
            trip={trip}
            onChanged={() => {
              setCancelled(true);
              query.reload();
            }}
          />
        ))
      )}
    </div>
  );
}
