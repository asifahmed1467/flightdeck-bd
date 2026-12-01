'use client';

import type { Seat } from '@/contracts/seat-map';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';

import { classSummaries } from '../cabin3d/class-summary';

/** The best free seat in another cabin: by the window if possible, then the highest score. */
function pickIn(seats: readonly Seat[], exclude: readonly string[], minors: boolean): Seat | undefined {
  const rank = (s: Seat) => (s.features.includes('window') ? 1000 : 0) + s.score.score;
  return seats
    .filter(
      (s) =>
        s.status === 'available' && !exclude.includes(s.seatNo) && !(minors && s.features.includes('exit')),
    )
    .sort((a, b) => rank(b) - rank(a))[0];
}

/** The panels over the view from the seat: its facts, the other cabins, and the way back. */
export function SeatHud({
  seat,
  seats,
  selected,
  minors,
  pitchInches,
  onSwitch,
  onClose,
}: {
  seat: Seat;
  seats: readonly Seat[];
  selected: readonly string[];
  minors: boolean;
  pitchInches: number;
  /** Absent when the seat may not be changed (it is already held). */
  onSwitch?: ((seatNo: string) => void) | undefined;
  onClose: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.seats.trip.hud;
  const seatName = localDigits(seat.seatNo, locale);
  const price = formatBDT(seat.pricePoisha, locale);
  const others = classSummaries(seats).flatMap((cabin) => {
    if (cabin.classCode === seat.classCode) return [];
    const best = pickIn(
      seats.filter((s) => s.classCode === cabin.classCode),
      selected,
      minors,
    );
    return best ? [{ classCode: cabin.classCode, best }] : [];
  });

  return (
    <>
      <div className="glass-panel absolute top-3 right-3 flex w-44 flex-col gap-2 rounded-2xl p-3 sm:w-56">
        <p className="flex items-baseline justify-between gap-2">
          <span className="text-[1.9rem] leading-none font-black">{seatName}</span>
          <span className="text-right text-[0.7rem] font-semibold text-thread">
            {t.pass.classes[seat.classCode]}
          </span>
        </p>
        <dl className="grid grid-cols-2 gap-2 border-t border-line pt-2 text-[0.7rem] text-ink-muted">
          <div>
            <dt>{copy.pitch}</dt>
            <dd className="text-small font-bold text-ink">
              {format(copy.inches, { value: localDigits(pitchInches, locale) })}
            </dd>
          </div>
          <div>
            <dt>{copy.score}</dt>
            <dd className="text-small font-bold text-ink">{localDigits(seat.score.score, locale)}</dd>
          </div>
        </dl>
        {onSwitch && others.length > 0 ? (
          <div className="hidden flex-col gap-1 border-t border-line pt-2 sm:flex">
            <p className="text-[0.65rem] tracking-widest text-ink-muted uppercase">{copy.other}</p>
            {others.map(({ classCode, best }) => (
              <button
                key={classCode}
                type="button"
                className="flex min-h-9 items-center justify-between gap-2 rounded-lg px-2 text-left text-[0.75rem] hover:bg-primary/20"
                onClick={() => {
                  onSwitch(best.seatNo);
                }}
              >
                <span className="font-semibold">{t.pass.classes[classCode]}</span>
                <span className="font-bold text-thread">{formatBDT(best.pricePoisha, locale)}</span>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div className="glass-panel absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-full py-1.5 pr-1.5 pl-4 whitespace-nowrap">
        <span className="text-small font-bold">{format(copy.summary, { seat: seatName, price })}</span>
        <button
          type="button"
          className="min-h-10 rounded-full bg-accent px-4 text-small font-bold text-on-accent"
          onClick={onClose}
        >
          {copy.seats}
        </button>
      </div>
    </>
  );
}
