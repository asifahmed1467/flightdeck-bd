'use client';

import Link from 'next/link';
import { useState } from 'react';

import { FailurePanel } from '@/components/states/failure-panel';
import { StatePanel } from '@/components/states/state-panel';
import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import { BookingSchema, type Booking } from '@/contracts/booking';
import { FlightDetailSchema } from '@/contracts/flight';
import { HoldsResponseSchema, type Hold } from '@/contracts/hold';
import type { PassengerCounts } from '@/contracts/search';
import { useApiQuery } from '@/features/api/use-api-query';
import { format } from '@/i18n/dictionary';
import { useI18n } from '@/i18n/i18n-provider';

import { CheckoutForm } from './checkout-form';
import { ReviewStep } from './review-step';
import { SignInPanel } from './sign-in-panel';
import { clockText, useDeadline } from './use-deadline';

/** Remembers which booking a hold became, so a reload lands on payment. */
const storageKey = (holdId: string) => `nokshi.booking.${holdId}`;

function rememberedPnr(holdId: string): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(storageKey(holdId));
  } catch {
    return null;
  }
}

export interface CheckoutFlowProps {
  holdId: string | null;
  /** Resume an unpaid booking, e.g. from Trips. */
  pnr: string | null;
  counts: PassengerCounts;
  returnPath: string;
}

export function CheckoutFlow({ holdId, pnr, counts, returnPath }: CheckoutFlowProps) {
  const { t } = useI18n();
  const [saved, setSaved] = useState(() => pnr ?? (holdId ? rememberedPnr(holdId) : null));
  const [booking, setBooking] = useState<Booking | null>(null);
  const [outcome, setOutcome] = useState<'expired' | 'booked' | null>(null);

  const heading = (
    <header className="flex flex-col gap-2">
      <h1 className="text-display font-semibold">{t.checkout.title}</h1>
      <span aria-hidden="true" className="stitch-line block w-24 text-thread" />
      <p className="text-ink-muted">{t.checkout.intro}</p>
    </header>
  );

  const content = () => {
    if (booking) return <BookingStage booking={booking} onChanged={setBooking} />;
    if (outcome) return <Dead kind={outcome} />;
    if (saved) return <Resume pnr={saved} returnPath={returnPath} onLoaded={setBooking} />;
    if (!holdId) return <Dead kind="noHold" />;
    return (
      <HoldStage
        holdId={holdId}
        counts={counts}
        returnPath={returnPath}
        onOutcome={setOutcome}
        onBooked={(next) => {
          try {
            window.sessionStorage.setItem(storageKey(holdId), next.pnr);
          } catch {
            // Storage blocked: Trips still lists the booking.
          }
          setSaved(next.pnr);
          setBooking(next);
          window.scrollTo({ top: 0 });
        }}
      />
    );
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      {heading}
      {content()}
    </div>
  );
}

function Dead({ kind }: { kind: 'noHold' | 'expired' | 'booked' | 'closed' }) {
  const { t } = useI18n();
  const copy = t.checkout[kind];
  return (
    <div role="alert">
      <StatePanel tone={kind === 'expired' ? 'error' : 'empty'} title={copy.title} body={copy.body}>
        {kind === 'booked' ? (
          <Link href="/trips" className={buttonClass('primary')}>
            {t.result.trips}
          </Link>
        ) : null}
        <Link href="/book" className={buttonClass(kind === 'booked' ? 'secondary' : 'primary')}>
          {t.checkout.back}
        </Link>
      </StatePanel>
    </div>
  );
}

function Countdown({ seconds }: { seconds: number }) {
  const { t, locale } = useI18n();
  return (
    <p
      role="timer"
      className={`sticky top-16 z-20 rounded-control border-2 bg-surface-raised px-3 py-2 text-center font-semibold ${
        seconds <= 60 ? 'border-danger text-danger' : 'border-primary text-primary'
      }`}
    >
      {format(t.checkout.countdown, { time: clockText(seconds, locale) })}
    </p>
  );
}

function BookingStage({ booking, onChanged }: { booking: Booking; onChanged: (next: Booking) => void }) {
  const { t } = useI18n();
  const left = useDeadline(booking.payBy);
  if (booking.status === 'CONFIRMED') {
    return (
      <StatePanel tone="info" title={t.checkout.confirmed.title} body={t.checkout.confirmed.body}>
        <Link href={`/trips/${booking.pnr}`} className={buttonClass('primary')}>
          {t.checkout.confirmed.action}
        </Link>
      </StatePanel>
    );
  }
  if (booking.status === 'CANCELLED' || booking.status === 'EXPIRED') return <Dead kind="closed" />;
  if (left === 0) return <Dead kind="expired" />;
  return (
    <>
      {left === null ? null : <Countdown seconds={left} />}
      <ReviewStep booking={booking} onChanged={onChanged} />
    </>
  );
}

function Resume({
  pnr,
  returnPath,
  onLoaded,
}: {
  pnr: string;
  returnPath: string;
  onLoaded: (booking: Booking) => void;
}) {
  const { t } = useI18n();
  const query = useApiQuery(`/api/bookings/${encodeURIComponent(pnr)}`, BookingSchema);
  if (query.data) {
    return <BookingStage booking={query.data} onChanged={onLoaded} />;
  }
  if (query.failure) {
    if (query.failure.kind === 'api' && query.failure.code === 'UNAUTHORIZED') {
      return <SignInPanel returnPath={returnPath} />;
    }
    return <FailurePanel failure={query.failure} onRetry={query.reload} />;
  }
  return <StitchProgress label={t.checkout.loading} />;
}

function HoldStage({
  holdId,
  counts,
  returnPath,
  onBooked,
  onOutcome,
}: {
  holdId: string;
  counts: PassengerCounts;
  returnPath: string;
  onBooked: (booking: Booking) => void;
  onOutcome: (outcome: 'expired' | 'booked') => void;
}) {
  const { t } = useI18n();
  const holds = useApiQuery('/api/holds', HoldsResponseSchema);
  if (holds.failure) {
    if (holds.failure.kind === 'api' && holds.failure.code === 'UNAUTHORIZED') {
      return <SignInPanel returnPath={returnPath} />;
    }
    return <FailurePanel failure={holds.failure} onRetry={holds.reload} />;
  }
  if (!holds.data) return <StitchProgress label={t.checkout.loading} />;
  const hold = holds.data.holds.find((h) => h.holdId === holdId);
  if (!hold) return <Dead kind="expired" />;
  return <HeldForm hold={hold} counts={counts} onBooked={onBooked} onOutcome={onOutcome} />;
}

function HeldForm({
  hold,
  counts,
  onBooked,
  onOutcome,
}: {
  hold: Hold;
  counts: PassengerCounts;
  onBooked: (booking: Booking) => void;
  onOutcome: (outcome: 'expired' | 'booked') => void;
}) {
  const { t, locale } = useI18n();
  const flight = useApiQuery(`/api/flights/${hold.flightId}`, FlightDetailSchema);
  const left = useDeadline(hold.expiresAt);
  if (left === 0) return <Dead kind="expired" />;
  if (flight.failure) return <FailurePanel failure={flight.failure} onRetry={flight.reload} />;
  if (!flight.data) return <StitchProgress label={t.checkout.loading} />;
  return (
    <>
      {left === null ? null : <Countdown seconds={left} />}
      <p className="font-semibold">
        {flight.data.origin.city[locale]} → {flight.data.destination.city[locale]}
      </p>
      <CheckoutForm
        key={`${hold.holdId} ${locale}`}
        hold={hold}
        flight={flight.data}
        counts={counts}
        onBooked={onBooked}
        onExpired={() => {
          onOutcome('expired');
        }}
        onAlreadyBooked={() => {
          onOutcome('booked');
        }}
      />
      <Link
        href={`/book/seats/${hold.flightId}`}
        className={`${buttonClass('secondary')} self-start`}
      >
        {t.checkout.backToSeats}
      </Link>
    </>
  );
}
