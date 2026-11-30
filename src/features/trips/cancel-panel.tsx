'use client';

import { useCallback, useEffect, useState } from 'react';

import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import { BookingSchema } from '@/contracts/booking';
import { CancelQuoteSchema, CancelResultSchema, type CancelQuote, type Trip } from '@/contracts/trips';
import { api, type ApiFailure } from '@/features/api/client';
import { refreshPass } from '@/features/boarding-pass/pass-store';
import { problemText } from '@/features/checkout/problem-text';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';

/** Unpaid bookings are simply released; paid ones show the refund first. */
export function CancelPanel({
  trip,
  onClose,
  onDone,
}: {
  trip: Trip;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.trips.cancelPanel;
  const { pnr, status } = trip.booking;
  const paid = status === 'CONFIRMED';
  const path = `/api/bookings/${encodeURIComponent(pnr)}`;
  const [quote, setQuote] = useState<CancelQuote | null>(null);
  const [failure, setFailure] = useState<ApiFailure | null>(null);
  const [changed, setChanged] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadQuote = useCallback(async () => {
    const result = await api(`${path}/cancel`, CancelQuoteSchema, { locale });
    if (result.ok) setQuote(result.data);
    else setFailure(result.failure);
  }, [path, locale]);

  useEffect(() => {
    if (!paid) return;
    let live = true;
    void api(`${path}/cancel`, CancelQuoteSchema, { locale }).then((result) => {
      if (!live) return;
      if (result.ok) setQuote(result.data);
      else setFailure(result.failure);
    });
    return () => {
      live = false;
    };
  }, [paid, path, locale]);

  async function confirm() {
    setBusy(true);
    setFailure(null);
    setChanged(false);
    const result =
      paid && quote
        ? await api(`${path}/cancel`, CancelResultSchema, {
            locale,
            method: 'POST',
            body: { expectedRefundPoisha: quote.refundPoisha },
          })
        : await api(path, BookingSchema, { locale, method: 'DELETE' });
    if (result.ok) {
      await refreshPass(pnr, locale);
      onDone();
      return;
    }
    setBusy(false);
    // The quote may be stale: fetch it again and ask once more.
    if (paid && result.failure.kind === 'api' && result.failure.code === 'INVALID_STATE') {
      setChanged(true);
      setQuote(null);
      await loadQuote();
      return;
    }
    setFailure(result.failure);
  }

  return (
    <div
      role="group"
      aria-label={t.trips.cancel}
      className="flex flex-col gap-3 rounded-control border-2 border-warning p-3"
    >
      {!paid ? <p className="font-semibold">{copy.unpaid}</p> : null}
      {paid && !quote && !failure ? <StitchProgress label={copy.loading} /> : null}
      {quote ? (
        <>
          <dl className="flex flex-col gap-1">
            <div className="flex justify-between gap-3 font-semibold">
              <dt>{copy.refund}</dt>
              <dd>{formatBDT(quote.refundPoisha, locale)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>{copy.forfeit}</dt>
              <dd>{formatBDT(quote.forfeitedPoisha, locale)}</dd>
            </div>
          </dl>
          {quote.flightCancelled ? <p className="text-small">{copy.airline}</p> : null}
          {quote.refundPoisha > 0 ? <p className="text-small text-ink-muted">{copy.review}</p> : null}
        </>
      ) : null}
      {changed ? (
        <p role="alert" className="font-semibold">
          {copy.quoteChanged}
        </p>
      ) : null}
      {failure ? (
        <p role="alert" className="font-semibold">
          {problemText(failure, t)}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy || (paid && !quote)}
          onClick={() => void confirm()}
          className={`${buttonClass('secondary')} disabled:opacity-60`}
        >
          {busy ? copy.working : copy.confirm}
        </button>
        <button type="button" disabled={busy} onClick={onClose} className={buttonClass('primary')}>
          {copy.keep}
        </button>
      </div>
    </div>
  );
}
