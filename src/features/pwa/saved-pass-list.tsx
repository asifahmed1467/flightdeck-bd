'use client';

import { useSyncExternalStore } from 'react';

import { buttonClass } from '@/components/ui/button-styles';
import { savedPassPnrs } from '@/features/boarding-pass/pass-store';
import { format } from '@/i18n/dictionary';
import { useI18n } from '@/i18n/i18n-provider';

const subscribe = () => () => undefined;
const snapshot = () => savedPassPnrs().join(',');

export function SavedPassList() {
  const { t } = useI18n();
  const copy = t.offlinePage;
  const pnrs = useSyncExternalStore(subscribe, snapshot, () => '')
    .split(',')
    .filter(Boolean);

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-title font-semibold">{copy.passes}</h2>
      {pnrs.length === 0 ? (
        <p className="text-ink-muted">{copy.none}</p>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {pnrs.map((pnr) => (
            <li key={pnr}>
              {/* A full page load, which the service worker can answer. */}
              <a href={`/trips/${pnr}`} className={buttonClass('primary')}>
                {format(copy.open, { pnr })}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
