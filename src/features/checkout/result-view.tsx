'use client';

import Link from 'next/link';

import { FailurePanel } from '@/components/states/failure-panel';
import { StatePanel, type StateTone } from '@/components/states/state-panel';
import { StitchProgress } from '@/components/states/stitch-progress';
import { buttonClass } from '@/components/ui/button-styles';
import { BookingSchema } from '@/contracts/booking';
import { useApiQuery } from '@/features/api/use-api-query';
import { BoardingPass } from '@/features/boarding-pass/boarding-pass';
import { format } from '@/i18n/dictionary';
import { useI18n } from '@/i18n/i18n-provider';

import { problemText } from './problem-text';
import { resultKind, type ResultKind } from './result-model';
import { SignInPanel } from './sign-in-panel';
import { clockText, useDeadline } from './use-deadline';
import { usePay } from './use-pay';
import { usePaymentStatus } from './use-payment-status';

const TONES: Record<Exclude<ResultKind, 'processing' | 'success'>, StateTone> = {
  failed: 'error',
  cancelled: 'empty',
  expired: 'empty',
  review: 'info',
  refunded: 'info',
};

export function ResultView({ pnr }: { pnr: string }) {
  const { t } = useI18n();
  const copy = t.result;
  const { status, failure, stalled, again } = usePaymentStatus(pnr);
  const kind = resultKind(status);

  if (failure?.kind === 'api' && failure.code === 'UNAUTHORIZED') {
    return <SignInPanel returnPath={`/book/result?pnr=${pnr}`} />;
  }
  if (!status && failure) return <FailurePanel failure={failure} onRetry={again} />;

  if (kind === 'success') {
    return (
      <div className="flex flex-col gap-6">
        <header role="status" className="flex flex-col items-center gap-1 text-center">
          <h1 className="text-display font-semibold text-success">{copy.success.title}</h1>
          <p className="text-ink-muted">{copy.success.body}</p>
        </header>
        <BoardingPass pnr={pnr} />
        <Link href="/trips" className={`${buttonClass('secondary')} self-center`}>
          {copy.trips}
        </Link>
      </div>
    );
  }

  if (kind === 'processing') {
    return (
      <div className="flex flex-col gap-4">
        {stalled ? (
          <div role="status">
            <StatePanel tone="info" headingLevel={1} title={copy.slow.title} body={copy.slow.body}>
              <button type="button" className={buttonClass('primary')} onClick={again}>
                {copy.slow.action}
              </button>
              <Link href="/trips" className={buttonClass('secondary')}>
                {copy.trips}
              </Link>
            </StatePanel>
          </div>
        ) : (
          <>
            <StatePanel
              tone={failure?.kind === 'offline' ? 'offline' : 'info'}
              headingLevel={1}
              title={failure?.kind === 'offline' ? t.states.offline.title : copy.processing.title}
              body={failure ? problemText(failure, t) : copy.processing.body}
            />
            <StitchProgress label={copy.processing.title} />
          </>
        )}
        {stalled ? <Retry pnr={pnr} onStarted={again} /> : null}
      </div>
    );
  }

  return (
    <div role="alert" data-result={kind} className="flex flex-col gap-4">
      <StatePanel tone={TONES[kind]} headingLevel={1} title={copy[kind].title} body={copy[kind].body}>
        <Link href="/trips" className={buttonClass('secondary')}>
          {copy.trips}
        </Link>
        <Link href="/book" className={buttonClass('secondary')}>
          {copy.search}
        </Link>
      </StatePanel>
      {kind === 'failed' || kind === 'cancelled' ? <Retry pnr={pnr} onStarted={again} /> : null}
    </div>
  );
}

/** Another payment attempt, offered only while the booking can still be paid. */
function Retry({ pnr, onStarted }: { pnr: string; onStarted: () => void }) {
  const { t, locale } = useI18n();
  const booking = useApiQuery(`/api/bookings/${encodeURIComponent(pnr)}`, BookingSchema);
  const open = booking.data?.status === 'PENDING_PAYMENT' || booking.data?.status === 'HELD';
  const left = useDeadline(open ? booking.data?.payBy : null);
  const { pay, paying, failure } = usePay(onStarted);
  if (booking.failure) return <FailurePanel failure={booking.failure} onRetry={booking.reload} />;
  if (!left) return null;
  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        disabled={paying}
        onClick={() => void pay(pnr)}
        className={`${buttonClass('primary')} disabled:opacity-60`}
      >
        {paying ? t.checkout.paying : t.result.retry}
      </button>
      <p role="timer" className="text-small font-semibold">
        {format(t.result.retryUntil, { time: clockText(left, locale) })}
      </p>
      {failure ? (
        <p role="alert" className="font-semibold">
          {problemText(failure, t)}
        </p>
      ) : null}
    </div>
  );
}
