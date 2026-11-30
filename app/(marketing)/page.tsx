import type { Metadata } from 'next';
import { connection } from 'next/server';

import { Landing } from '@/features/marketing/landing';
import { skyPhaseAt } from '@/features/three/sky';
import { brandName } from '@/i18n/dictionary';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return {
    title: { absolute: `${t.landing.metaTitle} · ${brandName(locale)}` },
    description: t.landing.intro,
    alternates: { canonical: '/' },
  };
}

/** The public front door. The app itself starts at /book (also the installed app's start page). */
export default async function LandingPage() {
  const { t } = await getI18n();
  // The sky follows the visitor's moment in Dhaka, never the build's.
  await connection();
  return <Landing t={t} phase={skyPhaseAt(new Date())} />;
}
