'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

import { useI18n } from '@/i18n/i18n-provider';

import { FareStrip } from './fare-strip';
import { Results } from './results';
import { SearchFormView } from './search-form';
import { formFromParams, searchQuery, type SearchForm } from './search-model';

/**
 * Search lives in the URL, so results survive reloads, the back button and the
 * trip to the seat map. The form is a draft until it is submitted.
 */
export function SearchExperience({ today }: { today: string }) {
  const query = useSearchParams().toString();
  // A new URL (back button, a picked day) resets the draft.
  return <Search key={query} query={query} today={today} />;
}

function Search({ query, today }: { query: string; today: string }) {
  const { t } = useI18n();
  const router = useRouter();
  const initial = formFromParams(new URLSearchParams(query), today);
  const [form, setForm] = useState<SearchForm>(initial.form);
  const searched = initial.searched;

  function go(next: SearchForm) {
    router.push(`/book?${searchQuery(next)}`, { scroll: false });
  }

  /** A day picked in the strip: re-run a search at once, otherwise just fill the form. */
  function pick(date: string) {
    const next = { ...form, date };
    if (searched) go(next);
    else setForm(next);
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-display font-semibold">{t.pages.book.title}</h1>
        <span aria-hidden="true" className="stitch-line block w-24 text-thread" />
        <p className="max-w-2xl text-ink-muted">{t.pages.book.intro}</p>
      </header>
      <SearchFormView
        form={form}
        today={today}
        onChange={setForm}
        onSubmit={() => {
          go(form);
        }}
      />
      <FareStrip form={form} today={today} onPick={pick} />
      {searched ? <Results form={initial.form} today={today} onPick={pick} /> : null}
    </div>
  );
}
