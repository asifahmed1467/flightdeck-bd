'use client';

import Link from 'next/link';
import { useEffect } from 'react';

import { buttonClass } from '@/components/ui/button-styles';
import type { Seat } from '@/contracts/seat-map';
import type { ApiFailure } from '@/features/api/client';
import { rememberReturnPath } from '@/features/auth/return-path';
import { useCountdown } from '@/features/auth/use-countdown';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';

import { sameSeats } from './selection-model';
import { heldSeatNos, type HoldState } from './use-hold';

type Problem = 'offline' | 'signedOut' | 'limit' | 'rateLimited' | 'departed' | 'unavailable' | 'generic';

function problemOf(failure: ApiFailure): Problem | null {
  if (failure.kind === 'offline') return 'offline';
  if (failure.kind === 'unavailable') return 'unavailable';
  switch (failure.code) {
    case 'SEAT_TAKEN':
      return null; // has its own panel
    case 'UNAUTHORIZED':
      return 'signedOut';
    case 'HOLD_LIMIT_REACHED':
      return 'limit';
    case 'RATE_LIMITED':
      return 'rateLimited';
    case 'FLIGHT_DEPARTED':
      return 'departed';
    case 'UPSTREAM_UNAVAILABLE':
      return 'unavailable';
    default:
      return 'generic';
  }
}

/** Selection summary, the hold countdown and the way forward, always in reach. */
export function HoldBar({
  state,
  chosen,
  needed,
  returnPath,
}: {
  state: HoldState;
  chosen: readonly Seat[];
  needed: number;
  returnPath: string;
}) {
  const { t, locale } = useI18n();
  const copy = t.seats.hold;
  const { hold, busy, failure, expired, secondsLeft } = state;
  const [wait, startWait] = useCountdown();
  const seatNos = chosen.map((s) => s.seatNo);
  const complete = seatNos.length === needed;
  const held = hold !== null && complete && sameSeats(seatNos, heldSeatNos(hold));
  const total = held
    ? hold.seats.reduce((sum, s) => sum + s.pricePoisha, 0)
    : chosen.reduce((sum, s) => sum + s.pricePoisha, 0);
  const problem = failure ? problemOf(failure) : null;
  const retryAfter = failure?.kind === 'api' ? (failure.retryAfterSeconds ?? 0) : 0;
  const minutes = localDigits(Math.floor(secondsLeft / 60), locale);
  const seconds = localDigits(String(secondsLeft % 60).padStart(2, '0'), locale);

  useEffect(() => {
    startWait(retryAfter);
  }, [failure, retryAfter, startWait]);

  const primary = `${buttonClass('primary')} disabled:opacity-60`;
  const action = () => void state.create(seatNos);

  return (
    <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] z-20 flex flex-col gap-2 rounded-card border-2 border-primary bg-surface-raised p-3 shadow-lg md:bottom-4">
      {problem ? (
        <div role="alert" data-failure={problem} className="rounded-control border border-warning px-3 py-2">
          <p className="font-semibold">{copy.problems[problem].title}</p>
          <p className="text-small">{copy.problems[problem].body}</p>
          {problem === 'signedOut' ? (
            <Link
              href="/login"
              onClick={() => {
                rememberReturnPath(returnPath);
              }}
              className={`${buttonClass('primary')} mt-2`}
            >
              {t.auth.login.submit}
            </Link>
          ) : null}
          {problem === 'limit' ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void state.releaseAll()}
              className={`${buttonClass('secondary')} mt-2`}
            >
              {copy.releaseOthers}
            </button>
          ) : null}
        </div>
      ) : null}
      {expired ? (
        <p role="alert" className="rounded-control border border-warning px-3 py-2 font-semibold">
          {copy.expired}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span className="font-semibold">
            {seatNos.length === 0
              ? format(copy.choose, { count: localDigits(needed, locale) })
              : format(copy.selected, { seats: seatNos.map((n) => localDigits(n, locale)).join(', ') })}
          </span>
          <span className="text-small text-ink-muted">
            {format(copy.progress, {
              chosen: localDigits(seatNos.length, locale),
              needed: localDigits(needed, locale),
            })}
            {seatNos.length > 0 ? ` · ${formatBDT(total, locale)}` : ''}
          </span>
          {hold ? (
            <span
              role="timer"
              className={`text-small font-semibold ${secondsLeft <= 60 ? 'text-danger' : 'text-primary'}`}
            >
              {format(held ? copy.countdown : copy.countdownOld, { time: `${minutes}:${seconds}` })}
            </span>
          ) : null}
        </div>

        {held ? (
          <Link
            href={`/book/checkout?hold=${hold.holdId}&${returnPath.split('?')[1] ?? ''}`}
            className={primary}
          >
            {copy.continue}
          </Link>
        ) : (
          <button type="button" className={primary} disabled={!complete || busy || wait > 0} onClick={action}>
            {busy
              ? copy.holding
              : wait > 0
                ? format(t.failures.retryIn, { seconds: localDigits(wait, locale) })
                : problem === 'unavailable' || problem === 'offline'
                  ? t.common.retry
                  : hold
                    ? copy.holdNew
                    : copy.action}
          </button>
        )}
      </div>
      {/* Announced once per change of state, not every second. */}
      <p role="status" className="sr-only">
        {held ? copy.held : ''}
        {held && secondsLeft <= 60 ? ` ${copy.lastMinute}` : ''}
      </p>
    </div>
  );
}
