import type { Metadata } from 'next';
import Link from 'next/link';

import { AppShell } from '@/components/shell/app-shell';
import { StatePanel } from '@/components/states/state-panel';
import { buttonClass } from '@/components/ui/button-styles';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.states.notFound.title };
}

/** Unmatched URLs render inside the app shell so the tabs stay available. */
export default async function NotFound() {
  const { locale, t } = await getI18n();
  return (
    <AppShell locale={locale} t={t}>
      <StatePanel tone="empty" headingLevel={1} title={t.states.notFound.title} body={t.states.notFound.body}>
        <Link href="/book" className={buttonClass('primary')}>
          {t.common.goToBook}
        </Link>
      </StatePanel>
    </AppShell>
  );
}
