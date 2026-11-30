'use client';

import { useEffect, useRef } from 'react';

import { FareCalendarResponseSchema, type FareCalendarDay } from '@/contracts/search';
import { useApiQuery } from '@/features/api/use-api-query';
import { format } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';
import { useI18n } from '@/i18n/i18n-provider';
import { formatBDT } from '@/lib/money';
import { dhakaDayStartUtc, formatDhakaDate } from '@/lib/time';

import { STRIP_DAYS, stripStart, type SearchForm } from './search-model';

/** Price level = bar height and a word, not only colour. */
const bars: Record<FareCalendarDay['level'], string> = {
  low: 'h-1.5 bg-success',
  normal: 'h-3 bg-thread',
  high: 'h-5 bg-accent',
  none: 'h-px bg-line',
};

function Day({ day, selected, onPick }: { day: FareCalendarDay; selected: boolean; onPick: () => void }) {
  const { t, locale } = useI18n();
  const copy = t.search.strip;
  const date = formatDhakaDate(dhakaDayStartUtc(day.date), locale);
  const price = day.lowestFarePoisha === null ? null : formatBDT(day.lowestFarePoisha, locale);
  const holiday = day.holiday?.[locale];
  const label = [
    date,
    price ?? copy.none,
    copy.levels[day.level],
    holiday ? format(copy.holiday, { name: holiday }) : null,
  ]
    .filter(Boolean)
    .join(', ');
  // "Mon, 30 Nov 2026" -> weekday, then day and month.
  const [weekday = '', rest = ''] = date.split(',');

  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={label}
      title={holiday}
      onClick={onPick}
      className="flex min-h-28 w-24 flex-col items-center justify-between rounded-control border-2 border-line bg-surface-raised px-1 py-1.5 aria-pressed:border-primary aria-pressed:bg-surface-sunken"
    >
      <span aria-hidden="true" className="flex flex-col text-small text-ink-muted">
        <span>{weekday}</span>
        <span>{rest.trim().split(' ').slice(0, 2).join(' ')}</span>
      </span>
      <span aria-hidden="true" className="text-small font-semibold">
        {price ?? '—'}
      </span>
      <span aria-hidden="true" className="flex h-5 items-end gap-1">
        <span className={`w-8 rounded-full ${bars[day.level]}`} />
        {holiday ? (
          <svg viewBox="0 0 16 16" width={16} height={16} className="text-accent" fill="currentColor">
            <path d="M4 1h1.5v14H4zM6 2h8l-2.5 3L14 8H6Z" />
          </svg>
        ) : null}
      </span>
    </button>
  );
}

export function FareStrip({
  form,
  today,
  onPick,
}: {
  form: SearchForm;
  today: string;
  onPick: (date: string) => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.search.strip;
  const start = stripStart(form.date, today);
  const query = useApiQuery(
    `/api/flights/calendar?from=${form.from}&to=${form.to}&start=${start}&days=${String(STRIP_DAYS)}`,
    FareCalendarResponseSchema,
  );
  const list = useRef<HTMLUListElement>(null);
  const loaded = query.data !== undefined;
  const holidays = [...new Set(query.data?.days.flatMap((d) => d.holiday?.[locale] ?? []))];

  // Bring the chosen day into view without scrolling the page.
  useEffect(() => {
    const box = list.current;
    const node = box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && node) box.scrollLeft = node.offsetLeft - box.clientWidth / 2 + node.clientWidth / 2;
  }, [form.date, loaded]);

  return (
    <section aria-label={copy.title} className="flex flex-col gap-2">
      <h2 className="font-semibold">{copy.title}</h2>
      {query.failure ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-control border border-warning bg-surface-raised px-4 py-2"
        >
          <p className="text-small">
            {query.failure.kind === 'offline' ? t.failures.offline.title : copy.failed}
          </p>
          <button
            type="button"
            onClick={query.reload}
            className="min-h-11 font-semibold text-primary underline"
          >
            {t.common.retry}
          </button>
        </div>
      ) : (
        <ul ref={list} aria-busy={query.loading} className="relative flex snap-x gap-2 overflow-x-auto p-1">
          {query.loading
            ? Array.from({ length: 8 }, (_, i) => (
                <li
                  key={i}
                  aria-hidden="true"
                  className="h-28 w-24 shrink-0 rounded-control bg-surface-sunken motion-safe:animate-pulse"
                />
              ))
            : query.data?.days.map((day) => (
                <li key={day.date} className="shrink-0 snap-start">
                  <Day
                    day={day}
                    selected={day.date === form.date}
                    onPick={() => {
                      onPick(day.date);
                    }}
                  />
                </li>
              ))}
        </ul>
      )}
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-small text-ink-muted">
        <span className="sr-only">{format(copy.count, { days: localDigits(STRIP_DAYS, locale) })}</span>
        {(['low', 'normal', 'high'] as const).map((level) => (
          <span key={level} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`w-5 rounded-full ${bars[level]}`} />
            {copy.levels[level]}
          </span>
        ))}
        {holidays.length > 0 ? (
          <span>
            {copy.rush} {holidays.join(', ')}
          </span>
        ) : null}
      </p>
    </section>
  );
}
