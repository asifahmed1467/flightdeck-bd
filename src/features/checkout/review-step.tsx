'use client';

import { useState } from 'react';

import { buttonClass } from '@/components/ui/button-styles';
import { BookingSchema, type Booking } from '@/contracts/booking';
import { api, type ApiFailure } from '@/features/api/client';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';
import { formatDhakaDateTime } from '@/lib/time';

import { PriceSummary } from './price-summary';
import { problemText } from './problem-text';
import { usePay } from './use-pay';

/** The saved, unpaid booking: check it, pay it or cancel it. */
export function ReviewStep({ booking, onChanged }: { booking: Booking; onChanged: (next: Booking) => void }) {
  const { t, locale } = useI18n();
  const copy = t.checkout;
  const { pay, paying, failure } = usePay();
  const [asking, setAsking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelFailure, setCancelFailure] = useState<ApiFailure | null>(null);
  const problem = cancelFailure ?? failure;

  async function cancel() {
    setCancelling(true);
    setCancelFailure(null);
    const result = await api(`/api/bookings/${booking.pnr}`, BookingSchema, { locale, method: 'DELETE' });
    setCancelling(false);
    setAsking(false);
    if (result.ok) onChanged(result.data);
    else setCancelFailure(result.failure);
  }

  return (
    <section aria-labelledby="review-heading" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="review-heading" className="text-title font-semibold">
          {copy.reviewHeading}
        </h2>
        <p className="font-semibold">
          {booking.flight.origin.city[locale]} → {booking.flight.destination.city[locale]} ·{' '}
          {formatDhakaDateTime(booking.flight.depAt, locale)}
        </p>
        <p className="text-small text-ink-muted">{format(copy.reference, { pnr: booking.pnr })}</p>
      </div>
      <ul className="flex flex-col gap-2 rounded-card border border-line bg-surface-raised p-4">
        {booking.passengers.map((p) => (
          <li key={p.id} className="flex flex-wrap justify-between gap-2">
            <span>
              {p.fullName}
              {p.documentMasked ? (
                <span className="text-small text-ink-muted"> · {p.documentMasked}</span>
              ) : null}
            </span>
            <span className="text-small font-semibold">
              {p.seatNo ? format(copy.seatShort, { seat: localDigits(p.seatNo, locale) }) : copy.noSeat}
            </span>
          </li>
        ))}
      </ul>
      <PriceSummary lines={booking.price.lines} totalPoisha={booking.price.totalPoisha} />
      {problem ? (
        <p role="alert" className="rounded-control border border-warning px-3 py-2 font-semibold">
          {problemText(problem, t)}
        </p>
      ) : null}
      <button
        type="button"
        disabled={paying || cancelling}
        onClick={() => void pay(booking.pnr)}
        className={`${buttonClass('primary')} disabled:opacity-60`}
      >
        {paying ? copy.paying : format(copy.pay, { amount: formatBDT(booking.price.totalPoisha, locale) })}
      </button>
      <p className="text-small text-ink-muted">{copy.payNote}</p>
      {asking ? (
        <div role="group" aria-label={copy.cancelConfirm} className="flex flex-col gap-2">
          <p className="font-semibold">{copy.cancelConfirm}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={cancelling}
              onClick={() => void cancel()}
              className={buttonClass('secondary')}
            >
              {cancelling ? copy.cancelling : copy.cancelYes}
            </button>
            <button
              type="button"
              disabled={cancelling}
              onClick={() => {
                setAsking(false);
              }}
              className={buttonClass('primary')}
            >
              {copy.cancelNo}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={paying}
          onClick={() => {
            setAsking(true);
          }}
          className={`${buttonClass('secondary')} self-start`}
        >
          {copy.cancel}
        </button>
      )}
    </section>
  );
}
