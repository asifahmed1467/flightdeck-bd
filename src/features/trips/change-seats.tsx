'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';

import { FailurePanel } from '@/components/states/failure-panel';
import { StatePanel } from '@/components/states/state-panel';
import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import type { Booking } from '@/contracts/booking';
import { HoldSchema } from '@/contracts/hold';
import { SeatMapResponseSchema } from '@/contracts/seat-map';
import {
  ChangeQuoteSchema,
  ChangeResultSchema,
  type ChangeQuote,
  type ChangeQuoteRequest,
  type ChangeResult,
} from '@/contracts/trips';
import { api, type ApiFailure } from '@/features/api/client';
import { useApiQuery } from '@/features/api/use-api-query';
import { refreshPass } from '@/features/boarding-pass/pass-store';
import { PriceSummary } from '@/features/checkout/price-summary';
import { problemText } from '@/features/checkout/problem-text';
import { SeatMap2D } from '@/features/seat-experience/seat-map-2d';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';

type Offer = { holdId: string; request: ChangeQuoteRequest; quote: ChangeQuote };

export function ChangeSeats({
  booking,
  flightId,
  onBack,
}: {
  booking: Booking;
  flightId: string;
  onBack: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.trips.changePage;
  const map = useApiQuery(`/api/flights/${flightId}/seats`, SeatMapResponseSchema);
  const seated = booking.passengers.filter((p) => p.seatNo !== null);
  const [selected, setSelected] = useState<string[]>([]);
  const [offer, setOffer] = useState<Offer | null>(null);
  const [result, setResult] = useState<ChangeResult | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [busy, setBusy] = useState(false);
  const attempt = useRef<{ seats: string; key: string } | null>(null);
  const path = `/api/bookings/${encodeURIComponent(booking.pnr)}`;

  const release = (holdId: string) =>
    api(`/api/holds/${encodeURIComponent(holdId)}`, null, { locale, method: 'DELETE' });

  async function getQuote() {
    setBusy(true);
    setFailure(null);
    const seats = selected.join();
    if (attempt.current?.seats !== seats) attempt.current = { seats, key: crypto.randomUUID() };
    const hold = await api('/api/holds', HoldSchema, {
      locale,
      method: 'POST',
      body: { flightId, seatNos: selected },
      idempotencyKey: attempt.current.key,
    });
    if (!hold.ok) {
      setBusy(false);
      setFailure(hold.failure);
      if (hold.failure.kind === 'api') {
        attempt.current = null;
        if (hold.failure.code === 'SEAT_TAKEN') {
          setSelected([]);
          map.reload();
        }
      }
      return;
    }
    const request: ChangeQuoteRequest = {
      holdId: hold.data.holdId,
      seats: seated.map((p, i) => ({ passengerId: p.id, seatNo: selected[i] ?? '' })),
    };
    const quote = await api(`${path}/change-quote`, ChangeQuoteSchema, {
      locale,
      method: 'POST',
      body: request,
    });
    setBusy(false);
    if (quote.ok) setOffer({ holdId: hold.data.holdId, request, quote: quote.data });
    else setFailure(quote.failure);
  }

  async function submit({ request, quote }: Offer) {
    setBusy(true);
    setFailure(null);
    const answer = await api(path, ChangeResultSchema, {
      locale,
      method: 'PATCH',
      body: { ...request, expectedDuePoisha: quote.duePoisha, expectedRefundPoisha: quote.refundPoisha },
    });
    if (answer.ok) {
      await refreshPass(booking.pnr, locale);
      setResult(answer.data);
    } else {
      setFailure(answer.failure);
      // Expired hold or changed quote: start again from the seats.
      if (
        answer.failure.kind === 'api' &&
        ['HOLD_EXPIRED', 'INVALID_STATE', 'SEAT_TAKEN'].includes(answer.failure.code)
      ) {
        setOffer(null);
        attempt.current = null;
        map.reload();
      }
    }
    setBusy(false);
  }

  function leave() {
    if (offer) void release(offer.holdId);
    onBack();
  }

  if (result) {
    const done = result.status === 'APPLIED' ? copy.applied : copy.requested;
    return (
      <div role="status">
        <StatePanel tone="info" title={done.title} body={done.body}>
          {result.status === 'APPLIED' ? (
            <Link href={`/trips/${booking.pnr}`} className={buttonClass('primary')}>
              {t.trips.pass}
            </Link>
          ) : null}
          <Link href="/trips" className={buttonClass('secondary')}>
            {t.result.trips}
          </Link>
        </StatePanel>
      </div>
    );
  }

  const alert = failure ? (
    <p role="alert" className="rounded-control border border-warning px-3 py-2 font-semibold">
      {problemText(failure, t)}
    </p>
  ) : null;

  if (offer) {
    const { quote } = offer;
    const manual = quote.outcome === 'MANUAL_REVIEW';
    const rows = [
      [copy.fee, quote.feePoisha],
      [copy.difference, quote.fareDifferencePoisha],
      [copy.due, quote.duePoisha],
      [copy.refund, quote.refundPoisha],
    ] as const;
    return (
      <div className="flex flex-col gap-4">
        <h2 className="text-title font-semibold">{copy.newTotal}</h2>
        <PriceSummary lines={quote.newPrice.lines} totalPoisha={quote.newPrice.totalPoisha} />
        <dl className="flex flex-col gap-1 rounded-card border border-line bg-surface-raised p-4">
          {rows.map(([label, amount]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt>{label}</dt>
              <dd className="font-semibold">{formatBDT(amount, locale)}</dd>
            </div>
          ))}
        </dl>
        {manual ? (
          <div className="rounded-control border-2 border-warning p-3">
            <p className="font-semibold">{copy.manualTitle}</p>
            <p className="text-small">{copy.manualBody}</p>
          </div>
        ) : null}
        {alert}
        <button
          type="button"
          disabled={busy}
          onClick={() => void submit(offer)}
          className={`${buttonClass('primary')} disabled:opacity-60`}
        >
          {busy ? copy.sending : manual ? copy.submitRequest : copy.apply}
        </button>
        <button type="button" disabled={busy} onClick={leave} className={buttonClass('secondary')}>
          {copy.back}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-title font-semibold">
        {format(copy.seats, { count: localDigits(seated.length, locale) })}
      </h2>
      {map.failure ? <FailurePanel failure={map.failure} onRetry={map.reload} /> : null}
      {map.loading ? <StitchProgress label={t.seats.loading} /> : null}
      {map.data ? (
        <SeatMap2D
          aircraftType={map.data.aircraftType}
          seats={map.data.seats}
          selected={selected}
          onSelectedChange={setSelected}
          maxSelected={seated.length}
        />
      ) : null}
      <ul className="text-small font-semibold">
        {seated.map((p, i) => (
          <li key={p.id}>
            {format(copy.assign, {
              name: p.fullName,
              seat: selected[i] ? localDigits(selected[i], locale) : '-',
            })}
          </li>
        ))}
      </ul>
      {alert}
      <button
        type="button"
        disabled={busy || selected.length !== seated.length}
        onClick={() => void getQuote()}
        className={`${buttonClass('primary')} disabled:opacity-60`}
      >
        {busy ? copy.quoting : copy.quote}
      </button>
      <button type="button" disabled={busy} onClick={leave} className={buttonClass('secondary')}>
        {copy.back}
      </button>
    </div>
  );
}
