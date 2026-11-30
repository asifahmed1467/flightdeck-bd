import { FeatureBoundary } from '@/components/states/feature-boundary';
import type { Metadata } from 'next';

import { PageHeader } from '@/components/shell/page-header';
import { RouteMap } from '@/features/routes/route-map';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pages.routes.title };
}

export default async function RoutesPage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.pages.routes.title} intro={t.pages.routes.intro} />
      <FeatureBoundary>
        <RouteMap />
      </FeatureBoundary>
    </div>
  );
}
