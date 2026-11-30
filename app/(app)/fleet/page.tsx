import { FeatureBoundary } from '@/components/states/feature-boundary';
import type { Metadata } from 'next';

import { PageHeader } from '@/components/shell/page-header';
import { FleetExplorer } from '@/features/fleet/fleet-explorer';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pages.fleet.title };
}

export default async function FleetPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.pages.fleet.title} intro={t.pages.fleet.intro} />
      <FeatureBoundary>
        <FleetExplorer />
      </FeatureBoundary>
    </div>
  );
}
