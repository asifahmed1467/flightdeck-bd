'use client';

import { useId } from 'react';

import type { Photo } from '@/config/media';
import type { Seat } from '@/contracts/seat-map';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';

import { MediaPhoto } from './media-photo';
import { reasonText } from './reason-text';
import { classStyles, SeatIcon } from './seat-visuals';

const RING = 2 * Math.PI * 26;

function Ring({ score }: { score: number }) {
  const { locale } = useI18n();
  const tone = score >= 70 ? 'text-success' : score >= 45 ? 'text-warning' : 'text-danger';
  return (
    <span className="relative flex size-16 shrink-0 items-center justify-center">
      <svg viewBox="0 0 64 64" className={`absolute inset-0 -rotate-90 ${tone}`} aria-hidden="true">
        <circle cx={32} cy={32} r={26} fill="none" className="stroke-line" strokeWidth={6} />
        <circle
          cx={32}
          cy={32}
          r={26}
          fill="none"
          stroke="currentColor"
          strokeWidth={6}
          strokeDasharray={`${String((score / 100) * RING)} ${String(RING)}`}
          className="transition-[stroke-dasharray] duration-500"
        />
      </svg>
      <span aria-hidden="true" className="text-title font-semibold">
        {localDigits(score, locale)}
      </span>
    </span>
  );
}

/** Why a seat scores what it does, in plain sentences. */
export function ScoreCard({ seat, photo }: { seat: Seat; photo?: Photo | undefined }) {
  const { t, locale } = useI18n();
  const copy = t.seats.score;
  const headingId = useId();
  const position = (['window', 'middle', 'aisle'] as const).find((p) => seat.features.includes(p));
  const bestEffort = seat.score.reasons.some((r) => r.bestEffort);

  return (
    <section
      id="seat-score"
      aria-labelledby={headingId}
      className="stitch-frame flex flex-col gap-4 rounded-card border border-line bg-surface-raised p-5"
    >
      <header className="flex items-center gap-4">
        <Ring score={seat.score.score} />
        <div className="flex flex-col">
          <h2 id={headingId} className="text-title font-semibold">
            {format(t.seatMap.seat, { seat: localDigits(seat.seatNo, locale) })}
          </h2>
          <span className="sr-only">
            {format(copy.value, { score: localDigits(seat.score.score, locale) })}
          </span>
          <span className="flex items-center gap-2 text-small">
            <span
              aria-hidden="true"
              className={`flex size-6 items-center justify-center rounded border-2 ${classStyles[seat.classCode].border}`}
              style={classStyles[seat.classCode].pattern}
            >
              <SeatIcon classCode={seat.classCode} status="available" />
            </span>
            {t.seatMap.classes[seat.classCode]}
            {position ? ` · ${t.seatMap.positions[position]}` : ''}
            {seat.features.includes('exit') ? ` · ${t.seatMap.exitRow}` : ''}
          </span>
          <span className="font-semibold">{formatBDT(seat.pricePoisha, locale)}</span>
        </div>
      </header>
      <MediaPhoto photo={photo} />
      <div className="flex flex-col gap-2">
        <h3 className="text-small font-semibold">{copy.title}</h3>
        <ul className="flex flex-col gap-2 text-small">
          {seat.score.reasons.map((reason, i) => {
            const sign = reason.points > 0 ? '+' : reason.points < 0 ? '−' : '±';
            const tone =
              reason.points > 0 ? 'text-success' : reason.points < 0 ? 'text-danger' : 'text-ink-muted';
            return (
              <li key={`${reason.key}-${String(i)}`} className="flex items-start gap-3">
                <span className={`w-10 shrink-0 font-semibold ${tone}`}>
                  {sign}
                  {localDigits(Math.abs(reason.points), locale)}
                </span>
                <span>
                  {reasonText(reason, t.seats.reasons, locale)}
                  {reason.bestEffort ? <span aria-hidden="true"> *</span> : null}
                </span>
              </li>
            );
          })}
        </ul>
        {bestEffort ? <p className="text-small text-ink-muted">* {copy.bestEffort}</p> : null}
      </div>
    </section>
  );
}
