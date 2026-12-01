'use client';

import { useState } from 'react';

import { AIRPORTS } from '@/config/network';
import { IataSchema } from '@/contracts/common';
import { withAirport, type SearchForm } from '@/features/search/search-model';
import { useI18n } from '@/i18n/i18n-provider';

/** The search bar on the front page: a plain GET form that opens the results on /book. */
export function HeroSearch() {
  const { t, locale } = useI18n();
  const copy = t.landing.finder;
  const [form, setForm] = useState<SearchForm>({
    from: 'DAC',
    to: 'CXB',
    date: '',
    adults: 1,
    children: 0,
    infants: 0,
  });
  const end = (name: 'from' | 'to') => (
    <label className="hero-field">
      <span>{copy[name]}</span>
      <select
        name={name}
        value={form[name]}
        onChange={(event) => {
          const value = IataSchema.safeParse(event.target.value);
          if (value.success) setForm((current) => withAirport(current, name, value.data));
        }}
      >
        {AIRPORTS.map((airport) => (
          <option key={airport.iata} value={airport.iata}>
            {airport.city[locale]} ({airport.iata})
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <form action="/book" method="get" aria-label={copy.label} className="hero-search">
      {end('from')}
      {end('to')}
      <label className="hero-field">
        <span>{copy.date}</span>
        {/* Left empty, the results open on today. */}
        <input
          type="date"
          name="date"
          value={form.date}
          onChange={(event) => {
            const date = event.target.value;
            setForm((current) => ({ ...current, date }));
          }}
        />
      </label>
      <button type="submit" className="hero-btn hero-btn-primary justify-center">
        {copy.submit}
      </button>
    </form>
  );
}
