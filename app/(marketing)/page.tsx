import type { Metadata } from 'next';

import { Landing } from '@/features/marketing/landing';
import { brandName } from '@/i18n/dictionary';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return {
    title: { absolute: `${brandName(locale)} · ${t.landing.metaTitle}` },
    description: t.meta.description,
    alternates: { canonical: '/' },
  };
}

/** The public front door. The app itself starts at /book (also the installed app's start page). */
export default async function LandingPage() {
  const { t, locale } = await getI18n();
  return <Landing t={t} locale={locale} />;
}
