'use client';

import type { SyntheticEvent } from 'react';

import { buttonClass } from '@/components/ui/button-styles';
import { useI18n } from '@/i18n/i18n-provider';
import { dhakaDayStartUtc, formatDhakaDate } from '@/lib/time';

import { AirportPicker } from './airport-picker';
import { PassengerStepper } from './passenger-stepper';
import { clampDate, lastDate, withAirport, type SearchForm } from './search-model';

export function SearchFormView({
  form,
  today,
  onChange,
  onSubmit,
}: {
  form: SearchForm;
  today: string;
  onChange: (form: SearchForm) => void;
  onSubmit: () => void;
}) {
  const { t, locale } = useI18n();
  const copy = t.search;

  function submit(event: SyntheticEvent) {
    event.preventDefault();
    onSubmit();
  }

  return (
    <form
      onSubmit={submit}
      aria-label={copy.formLabel}
      className="stitch-frame grid gap-3 rounded-card border border-line bg-surface-sunken p-4 md:grid-cols-2"
    >
      <div className="flex flex-col gap-2 md:col-span-2 md:flex-row">
        <AirportPicker
          label={copy.from}
          value={form.from}
          onChange={(value) => {
            onChange(withAirport(form, 'from', value));
          }}
        />
        <button
          type="button"
          aria-label={copy.swap}
          onClick={() => {
            onChange({ ...form, from: form.to, to: form.from });
          }}
          className="z-10 -my-4 mr-3 flex size-11 shrink-0 items-center justify-center self-end rounded-full border-2 border-primary bg-surface-raised text-primary md:-mx-5 md:my-0 md:self-center"
        >
          <svg
            viewBox="0 0 24 24"
            width={20}
            height={20}
            aria-hidden="true"
            className="md:rotate-90"
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M8 4v16m0 0-4-4m4 4 4-4M16 20V4m0 0-4 4m4-4 4 4" />
          </svg>
        </button>
        <AirportPicker
          label={copy.to}
          value={form.to}
          onChange={(value) => {
            onChange(withAirport(form, 'to', value));
          }}
        />
      </div>

      <label className="flex flex-col justify-center gap-1 rounded-control border border-line bg-surface-raised px-4 py-3">
        <span className="text-small text-ink-muted">{copy.date}</span>
        <input
          type="date"
          required
          value={form.date}
          min={today}
          max={lastDate(today)}
          onChange={(event) => {
            if (event.target.value) onChange({ ...form, date: clampDate(event.target.value, today) });
          }}
          className="min-h-11 w-full bg-transparent text-title font-semibold"
        />
        <span className="text-small text-ink-muted">
          {formatDhakaDate(dhakaDayStartUtc(form.date), locale)}
        </span>
      </label>

      <PassengerStepper
        value={form}
        onChange={(passengers) => {
          onChange({ ...form, ...passengers });
        }}
      />

      <button type="submit" className={`${buttonClass('primary')} min-h-12 md:col-span-2`}>
        {copy.submit}
      </button>
    </form>
  );
}
