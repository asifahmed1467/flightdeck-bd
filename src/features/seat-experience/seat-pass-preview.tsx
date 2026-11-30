'use client';

import { BOARDING_GROUPS, BOARDING_MINUTES } from '@/config/boarding';
import type { FlightDetail } from '@/contracts/flight';
import type { Seat } from '@/contracts/seat-map';
import { brandName, format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';
import { formatDhakaDate, formatDhakaTime } from '@/lib/time';

interface Props {
  /** The chosen seats, in the order they were chosen. */
  seats: readonly Seat[];
  /** Which chosen seat to show (falls back to the last one). */
  focusNo: string | undefined;
  onFocus: (seatNo: string) => void;
  detail: FlightDetail | undefined;
}

/** A small, deterministic barcode: the same seat always prints the same bars. */
function bars(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const out: { x: number; w: number }[] = [];
  let x = 0;
  while (x < 196) {
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    const w = 1 + ((h >>> 3) % 3);
    const gap = 1 + ((h >>> 7) % 3);
    out.push({ x, w });
    x += w + gap;
  }
  return out;
}

/**
 * A boarding pass that prints as soon as a seat is chosen, built like a real
 * one: airline band, big airport codes, the key fields, a tear-off perforation
 * and a barcode. It is a preview: the real pass is issued after payment.
 */
export function SeatPassPreview({ seats, focusNo, onFocus, detail }: Props) {
  const { t, locale } = useI18n();
  const copy = t.seats.pass;
  const found = seats.findIndex((s) => s.seatNo === focusNo);
  const current = found >= 0 ? found : seats.length - 1;
  const seat = seats[current];
  if (!seat) return null;
  const previous = seats[current - 1];
  const next = seats[current + 1];
  const digits = (value: string | number) => localDigits(value, locale);

  const minutes = detail?.blockMinutes ?? 0;
  const boards = detail
    ? formatDhakaTime(new Date(new Date(detail.depAt).getTime() - BOARDING_MINUTES * 60_000), locale)
    : '—';
  const group = BOARDING_GROUPS[seat.classCode];
  const features = seat.features.filter((f) => f !== 'middle' || seat.features.length === 1);
  const flightNo = detail ? digits(detail.flightNo) : '—';

  return (
    <section aria-labelledby="pass-preview" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h2 id="pass-preview" className="font-semibold">
          {copy.title}
        </h2>
        {seats.length > 1 ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="ticket-chip"
              disabled={!previous}
              aria-label={copy.previous}
              onClick={() => {
                if (previous) onFocus(previous.seatNo);
              }}
            >
              ‹ {previous ? digits(previous.seatNo) : ''}
            </button>
            <button
              type="button"
              className="ticket-chip"
              disabled={!next}
              aria-label={copy.next}
              onClick={() => {
                if (next) onFocus(next.seatNo);
              }}
            >
              {next ? digits(next.seatNo) : ''} ›
            </button>
          </div>
        ) : null}
      </div>

      <div className="ticket-shadow">
        <article
          key={seat.seatNo}
          data-testid="seat-pass-preview"
          aria-label={`${copy.boardingPass}: ${digits(seat.seatNo)}`}
          className="ticket-notch ticket-shine relative overflow-hidden rounded-3xl bg-surface-raised text-ink motion-safe:animate-pass-in"
        >
          {/* Airline band. */}
          <header className="ticket-band flex items-center justify-between gap-2 px-5 py-3">
            <span className="flex items-center gap-2 text-small font-bold tracking-wider uppercase">
              <svg viewBox="0 0 24 24" width={20} height={20} aria-hidden="true">
                <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.6" />
                <path d="M5 13.5 19 9l-1.5 3L8 15Z" fill="currentColor" />
              </svg>
              {brandName(locale)}
            </span>
            <span className="flex items-center gap-2 text-small font-semibold">
              <span className="rounded-full bg-ink/10 px-2 py-0.5 text-[0.7rem] tracking-widest uppercase">
                {copy.preview}
              </span>
              {t.pass.classes[seat.classCode]}
            </span>
          </header>

          {/* Route. */}
          <div className="flex flex-col gap-1 px-5 pt-4">
            <div className="flex items-center gap-3">
              <span className="text-[2.6rem] leading-none font-black tracking-tight text-primary-strong">
                {detail?.origin.iata ?? '—'}
              </span>
              <span className="flex flex-1 flex-col items-center gap-1 text-[0.7rem] text-ink-muted">
                <span className="relative flex w-full items-center">
                  <span className="h-px flex-1 border-t-2 border-dotted border-line" />
                  <svg
                    viewBox="0 0 24 24"
                    width={18}
                    height={18}
                    aria-hidden="true"
                    className="mx-1 shrink-0 rotate-90 text-thread"
                  >
                    <path
                      fill="currentColor"
                      d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5Z"
                    />
                  </svg>
                  <span className="h-px flex-1 border-t-2 border-dotted border-line" />
                </span>
                {minutes > 0
                  ? format(copy.duration, {
                      h: digits(Math.floor(minutes / 60)),
                      m: digits(minutes % 60),
                    })
                  : null}
              </span>
              <span className="text-[2.6rem] leading-none font-black tracking-tight text-primary-strong">
                {detail?.destination.iata ?? '—'}
              </span>
            </div>
            {detail ? (
              <div className="flex justify-between gap-3 text-small">
                <span>
                  <span className="block text-ink-muted">{detail.origin.city[locale]}</span>
                  <span className="font-bold">{formatDhakaTime(detail.depAt, locale)}</span>
                </span>
                <span className="text-right">
                  <span className="block text-ink-muted">{detail.destination.city[locale]}</span>
                  <span className="font-bold">{formatDhakaTime(detail.arrAt, locale)}</span>
                </span>
              </div>
            ) : null}
          </div>

          {/* Fields. */}
          <dl className="grid grid-cols-3 gap-x-3 gap-y-3 px-5 pt-4 pb-4">
            <Field label={copy.passenger} value={copy.you} />
            <Field label={copy.flight} value={flightNo} />
            <Field label={copy.date} value={detail ? formatDhakaDate(detail.depAt, locale) : '—'} />
            <Field label={copy.seat} value={digits(seat.seatNo)} strong />
            <Field label={copy.gate} value={detail?.gate ? digits(detail.gate) : copy.gateTba} />
            <Field label={copy.boards} value={boards} />
            <Field label={copy.group} value={group === 'PRIORITY' ? copy.priority : digits(group)} />
            <div className="col-span-2 flex flex-wrap content-end gap-1">
              {features.slice(0, 3).map((f) => (
                <span
                  key={f}
                  className="rounded-full border border-line bg-surface px-2 py-0.5 text-[0.7rem] font-semibold"
                >
                  {copy.features[f]}
                </span>
              ))}
              <span className="rounded-full bg-primary px-2 py-0.5 text-[0.7rem] font-semibold text-on-primary">
                {format(t.seats.score.value, { score: digits(seat.score.score) })}
              </span>
            </div>
          </dl>

          {/* Tear-off line and barcode stub. */}
          <div className="ticket-stub flex h-22 items-center gap-3 border-t-2 border-dashed border-line px-5">
            <svg
              viewBox="0 0 196 40"
              preserveAspectRatio="none"
              className="h-12 flex-1 text-ink"
              aria-hidden="true"
            >
              {bars(`${detail?.flightNo ?? ''}${seat.seatNo}`).map((b) => (
                <rect key={b.x} x={b.x} y={0} width={b.w} height={40} fill="currentColor" />
              ))}
            </svg>
            <span className="text-right">
              <span className="block text-[0.7rem] text-ink-muted">{copy.fare}</span>
              <span className="text-title font-black">{formatBDT(seat.pricePoisha, locale)}</span>
            </span>
          </div>
        </article>
      </div>
      {seats.length > 1 ? (
        <p className="text-center text-small text-ink-muted">
          {format(copy.count, { n: digits(current + 1), total: digits(seats.length) })}
        </p>
      ) : null}
      <p className="text-small text-ink-muted">{copy.note}</p>
    </section>
  );
}

function Field({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.7rem] text-ink-muted">{label}</dt>
      <dd className={`truncate font-bold ${strong ? 'text-title text-accent' : ''}`}>{value}</dd>
    </div>
  );
}
