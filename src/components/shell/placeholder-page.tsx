import type { ReactNode } from 'react';

import { StatePanel } from '@/components/states/state-panel';
import type { Dictionary } from '@/i18n/dictionary';

interface PlaceholderCopy {
  title: string;
  intro: string;
  placeholderTitle: string;
  placeholderBody: string;
}

/**
 * Honest placeholder for a tab whose feature is not built yet:
 * page heading, what the tab is for, and a clear "coming next" state.
 * Shows no sample or fake data.
 */
export function PlaceholderPage({
  t,
  copy,
  children,
}: {
  t: Dictionary;
  copy: PlaceholderCopy;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <h1 className="text-display font-semibold text-ink">{copy.title}</h1>
        <span aria-hidden="true" className="stitch-line block w-24 text-thread" />
        <p className="max-w-2xl text-ink-muted">{copy.intro}</p>
      </header>

      <StatePanel tone="info" title={copy.placeholderTitle} body={copy.placeholderBody}>
        <span className="inline-flex min-h-8 items-center gap-2 rounded-full border border-primary px-3 text-small font-semibold text-primary">
          <span aria-hidden="true" className="stitch-line block w-4 text-primary" />
          {t.common.comingNext}
        </span>
      </StatePanel>

      {children}
    </div>
  );
}
