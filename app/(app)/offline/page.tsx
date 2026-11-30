import type { Metadata } from 'next';

import { PageHeader } from '@/components/shell/page-header';
import { FeatureBoundary } from '@/components/states/feature-boundary';
import { SavedPassList } from '@/features/pwa/saved-pass-list';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.offlinePage.title, robots: { index: false } };
}

/** Stored by the service worker; shown when a page cannot be loaded. */
export default async function OfflinePage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.offlinePage.title} intro={t.offlinePage.intro} />
      <FeatureBoundary>
        <SavedPassList />
      </FeatureBoundary>
    </div>
  );
}
