import { FeatureBoundary } from '@/components/states/feature-boundary';
import type { Metadata } from 'next';

import { PageHeader } from '@/components/shell/page-header';
import { TripsView } from '@/features/trips/trips-view';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pages.trips.title };
}

export default async function TripsPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.pages.trips.title} intro={t.pages.trips.intro} />
      <FeatureBoundary>
        <TripsView />
      </FeatureBoundary>
    </div>
  );
}
