'use client';

import { AIRPORTS } from '@/config/network';
import { IataSchema, type Iata } from '@/contracts/common';
import { useI18n } from '@/i18n/i18n-provider';

/**
 * A large airport card with a native select laid over it: the platform picker
 * (best on phones and for screen readers) with our own look. Options carry the
 * city in both languages.
 */
export function AirportPicker({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Iata;
  onChange: (value: Iata) => void;
}) {
  const { locale } = useI18n();
  const other = locale === 'en' ? 'bn' : 'en';
  const current = AIRPORTS.find((a) => a.iata === value);

  return (
    <label className="relative flex min-h-24 min-w-0 flex-1 flex-col justify-center rounded-control border border-line bg-surface-raised px-4 py-2 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-accent">
      <span className="text-small text-ink-muted">{label}</span>
      <span aria-hidden="true" className="flex items-baseline gap-2">
        <span className="text-title font-semibold">{current?.city[locale]}</span>
        <span className="text-small font-semibold text-primary">{value}</span>
      </span>
      <span aria-hidden="true" className="truncate text-small text-ink-muted">
        {current?.name[locale]}
      </span>
      <select
        value={value}
        onChange={(event) => {
          const next = IataSchema.safeParse(event.target.value);
          if (next.success) onChange(next.data);
        }}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
      >
        {AIRPORTS.map((airport) => (
          <option key={airport.iata} value={airport.iata}>
            {`${airport.city[locale]} (${airport.iata}) · ${airport.city[other]} · ${airport.name[locale]}`}
          </option>
        ))}
      </select>
    </label>
  );
}
