'use client';

import Link from 'next/link';

import { StatePanel } from '@/components/states/state-panel';
import { buttonClass } from '@/components/ui/button-styles';
import { format } from '@/i18n/dictionary';
import { useI18n } from '@/i18n/i18n-provider';

/** Route-level error boundary inside the shell: navigation stays usable. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  const { t } = useI18n();
  const digest =
    error instanceof Error && 'digest' in error && typeof error.digest === 'string' ? error.digest : null;

  return (
    <div role="alert">
      <StatePanel tone="error" headingLevel={1} title={t.states.error.title} body={t.states.error.body}>
        <button type="button" onClick={retry} className={buttonClass('primary')}>
          {t.common.retry}
        </button>
        <Link href="/book" className={buttonClass('secondary')}>
          {t.common.goToBook}
        </Link>
      </StatePanel>
      {digest ? (
        <p className="mt-4 text-center text-small text-ink-muted">
          {format(t.states.error.reference, { digest })}
        </p>
      ) : null}
    </div>
  );
}
