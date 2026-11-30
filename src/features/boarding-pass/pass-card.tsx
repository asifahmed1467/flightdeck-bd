'use client';

import type { BoardingPassResponse } from '@/contracts/boarding-pass';
import { classStyles, SeatIcon } from '@/features/seat-experience/seat-visuals';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';

import { passText, type PassPassenger } from './pass-fields';
import { QrCode } from './qr';

/** One passenger's pass: it slides out of the "printer" inside a running stitch border. */
export function PassCard({ data, passenger }: { data: BoardingPassResponse; passenger: PassPassenger }) {
  const { t, locale } = useI18n();
  const copy = t.pass;
  const text = passText(data, passenger, locale, t);
  const cabin = classStyles[passenger.classCode];

  return (
    <article
      data-testid="boarding-pass"
      aria-label={`${copy.title}: ${passenger.fullName}`}
      className="relative overflow-hidden rounded-card border border-line bg-surface-raised shadow-lg motion-safe:animate-pass-in"
    >
      <header className="flex flex-col gap-1 bg-primary p-6 text-on-primary">
        <p className="text-small font-semibold">{text.brand}</p>
        <p className="flex items-baseline justify-between gap-3 text-display font-semibold">
          <span>{text.from}</span>
          <span
            aria-hidden="true"
            className="stitch-line animate-stitch-run flex-1 self-center text-thread"
          />
          <span>{text.to}</span>
        </p>
        <p className="flex justify-between gap-3 text-small">
          <span>{text.fromCity}</span>
          <span>{text.toCity}</span>
        </p>
      </header>

      <div
        className={`flex flex-wrap items-center gap-2 border-y-4 ${cabin.border} px-6 py-2`}
        style={cabin.pattern}
      >
        <span className="flex items-center gap-2 rounded-control bg-surface-raised px-2 py-1 font-semibold">
          <SeatIcon classCode={passenger.classCode} status="available" />
          {copy.classes[passenger.classCode]}
        </span>
        {passenger.seatScore ? (
          <span className="rounded-control bg-surface-raised px-2 py-1 text-small font-semibold">
            {format(copy.score, { score: localDigits(passenger.seatScore.score, locale) })}
          </span>
        ) : null}
        {passenger.firstFlight ? (
          <span className="rounded-full bg-accent px-3 py-1 text-small font-semibold text-on-accent motion-safe:animate-seat-stamp">
            {copy.firstFlight}
          </span>
        ) : null}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 p-6">
        {text.fields.map((field, i) => (
          <div key={field.label} className={i === 0 ? 'col-span-2' : ''}>
            <dt className="text-small text-ink-muted">{field.label}</dt>
            <dd className="font-semibold wrap-break-word">{field.value}</dd>
          </div>
        ))}
      </dl>

      <div className="flex justify-center border-t-2 border-dashed border-thread p-6">
        <QrCode value={passenger.qrToken} label={format(copy.qr, { name: passenger.fullName })} />
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-2 rounded-[calc(var(--radius-card)-0.5rem)] border-2 border-dashed border-thread"
      />
    </article>
  );
}
