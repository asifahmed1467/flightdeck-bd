import type { Metadata } from 'next';

import { PlaceholderPage } from '@/components/shell/placeholder-page';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pages.routes.title };
}

export default async function RoutesPage() {
  const { t } = await getI18n();
  return <PlaceholderPage t={t} copy={t.pages.routes} />;
}
