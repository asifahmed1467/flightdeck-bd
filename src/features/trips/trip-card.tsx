'use client';

import Link from 'next/link';
import { useState } from 'react';

import { buttonClass } from '@/components/ui/button-styles';
import type { Trip } from '@/contracts/trips';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';
import { formatDhakaDate, formatDhakaTime } from '@/lib/time';

import { CancelPanel } from './cancel-panel';

export function TripCard({ trip, onChanged }: { trip: Trip; onChanged: () => void }) {
  const { t, locale } = useI18n();
  const copy = t.trips;
  const { booking, actions, fareRules, refunds, pendingChange } = trip;
  const { flight, pnr } = booking;
  const [cancelling, setCancelling] = useState(false);
  const seats = booking.passengers.flatMap((p) => p.seatNo ?? []);
  const fee = fareRules.changeFeePoisha;
  const live = booking.status === 'CONFIRMED';

  return (
    <article
      aria-labelledby={`trip-${pnr}`}
      className="stitch-frame flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id={`trip-${pnr}`} className="text-title font-semibold">
          {flight.origin.city[locale]} → {flight.destination.city[locale]}
        </h2>
        <span
          className={`rounded-full border-2 px-3 text-small font-semibold ${
            live ? 'border-success text-success' : 'border-ink-muted text-ink-muted'
          }`}
        >
          {copy.bookingStatus[booking.status]}
        </span>
      </div>
      <p>
        {formatDhakaDate(flight.depAt, locale)} · {formatDhakaTime(flight.depAt, locale)} →{' '}
        {formatDhakaTime(flight.arrAt, locale)} · {localDigits(flight.flightNo, locale)}
      </p>
      <p
        className={`text-small font-semibold ${
          flight.status === 'CANCELLED' || flight.status === 'DELAYED' ? 'text-danger' : 'text-primary'
        }`}
      >
        {copy.flightStatus[flight.status]}
      </p>
      <p className="text-small text-ink-muted">
        {format(t.checkout.reference, { pnr })}
        {seats.length > 0
          ? ` · ${format(copy.seats, { seats: seats.map((s) => localDigits(s, locale)).join(', ') })}`
          : ''}{' '}
        · {formatBDT(booking.price.totalPoisha, locale)}
      </p>
      {live ? (
        <p className="text-small text-ink-muted">
          {fareRules.refundable ? copy.rules.refundable : copy.rules.nonRefundable} ·{' '}
          {fee === null
            ? copy.rules.noChange
            : fee === 0
              ? copy.rules.freeChange
              : format(copy.rules.changeFee, { fee: formatBDT(fee, locale) })}
        </p>
      ) : null}
      {pendingChange ? (
        <p role="status" className="rounded-control border border-warning px-3 py-2 font-semibold">
          {format(copy.pending, { amount: formatBDT(pendingChange.duePoisha, locale) })}
        </p>
      ) : null}
      {refunds.map((refund) => (
        <p key={refund.id} className="text-small font-semibold">
          {format(copy.refund[refund.status], { amount: formatBDT(refund.amountPoisha, locale) })}
        </p>
      ))}

      <div className="flex flex-wrap gap-2">
        {actions.pay ? (
          <Link href={`/book/checkout?pnr=${pnr}`} className={buttonClass('primary')}>
            {copy.pay}
          </Link>
        ) : null}
        {actions.boardingPass ? (
          <Link href={`/trips/${pnr}`} className={buttonClass('primary')}>
            {copy.pass}
          </Link>
        ) : null}
        {actions.change && !pendingChange ? (
          <Link href={`/trips/${pnr}/change`} className={buttonClass('secondary')}>
            {copy.change}
          </Link>
        ) : null}
        {actions.cancel && !cancelling ? (
          <button
            type="button"
            onClick={() => {
              setCancelling(true);
            }}
            className={buttonClass('secondary')}
          >
            {copy.cancel}
          </button>
        ) : null}
      </div>
      {cancelling ? (
        <CancelPanel
          trip={trip}
          onClose={() => {
            setCancelling(false);
          }}
          onDone={onChanged}
        />
      ) : null}
    </article>
  );
}
