'use client';

import { useEffect, useRef } from 'react';

import type { Seat } from '@/contracts/seat-map';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';

import { classStyles, SeatIcon } from './seat-visuals';

/** "Someone got there first": the seat is stamped out and 3 similar ones are offered. */
export function TakenPanel({
  seatNos,
  alternatives,
  onChoose,
  onClose,
}: {
  seatNos: readonly string[];
  alternatives: readonly Seat[];
  onChoose: (seatNo: string) => void;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.seats.taken;
  const panel = useRef<HTMLDivElement>(null);
  const names = seatNos.map((no) => localDigits(no, locale)).join(', ');

  useEffect(() => {
    panel.current?.focus();
  }, [names]);

  return (
    <div
      ref={panel}
      role="alert"
      tabIndex={-1}
      data-testid="seat-taken"
      className="flex flex-col gap-3 rounded-card border-2 border-danger bg-surface-raised p-4 motion-safe:animate-seat-shake"
    >
      <div className="flex items-center gap-4">
        <span
          aria-hidden="true"
          className="relative flex size-14 shrink-0 items-center justify-center rounded-t-2xl rounded-b-md bg-line"
        >
          <svg
            viewBox="0 0 16 16"
            width={40}
            height={40}
            className="text-danger motion-safe:animate-seat-stamp"
            stroke="currentColor"
            strokeWidth={2.5}
            strokeLinecap="round"
          >
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
          </svg>
        </span>
        <div>
          <p className="font-semibold">{format(copy.title, { seats: names })}</p>
          <p className="text-small text-ink-muted">{alternatives.length > 0 ? copy.body : copy.none}</p>
        </div>
      </div>
      <ul className="grid gap-2 sm:grid-cols-3">
        {alternatives.map((seat) => (
          <li key={seat.seatNo}>
            <button
              type="button"
              onClick={() => {
                onChoose(seat.seatNo);
              }}
              className={`flex min-h-16 w-full items-center gap-3 rounded-control border-2 bg-surface-raised px-3 py-2 text-left ${classStyles[seat.classCode].border}`}
            >
              <SeatIcon classCode={seat.classCode} status="available" />
              <span className="flex flex-col">
                <span className="font-semibold">
                  {format(t.seatMap.seat, { seat: localDigits(seat.seatNo, locale) })}
                </span>
                <span className="text-small">
                  {format(t.seats.score.value, { score: localDigits(seat.score.score, locale) })} ·{' '}
                  {formatBDT(seat.pricePoisha, locale)}
                </span>
                <span className="text-small text-ink-muted">{t.seatMap.classes[seat.classCode]}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onClose}
        className="min-h-11 self-start font-semibold text-primary underline"
      >
        {copy.dismiss}
      </button>
    </div>
  );
}
