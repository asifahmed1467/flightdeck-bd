import { FeatureBoundary } from '@/components/states/feature-boundary';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';

import { PnrSchema } from '@/contracts/common';
import { ChangeFlow } from '@/features/trips/change-flow';
import { getI18n } from '@/i18n/get-locale';
import { dhakaDateKey } from '@/lib/time';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.trips.changePage.title };
}

export default async function ChangePage({ params }: { params: Promise<{ pnr: string }> }) {
  const pnr = PnrSchema.safeParse((await params).pnr);
  if (!pnr.success) notFound();
  const { t } = await getI18n();
  // "Today" must be the request's Dhaka day, never the build's.
  await connection();
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <h1 className="text-display font-semibold">{t.trips.changePage.title}</h1>
      <FeatureBoundary>
        <ChangeFlow pnr={pnr.data} today={dhakaDateKey(new Date())} />
      </FeatureBoundary>
    </div>
  );
}
