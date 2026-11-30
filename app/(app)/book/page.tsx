import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { StitchProgress } from '@/components/states/stitch-progress';
import { SearchExperience } from '@/features/search/search-experience';
import { getI18n } from '@/i18n/get-locale';
import { dhakaDateKey } from '@/lib/time';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pages.book.title };
}

export default async function BookPage() {
  const { t } = await getI18n();
  // "Today" must be the request's Dhaka day, never the build's.
  await connection();
  const today = dhakaDateKey(new Date());
  return (
    <Suspense fallback={<StitchProgress label={t.states.loading} />}>
      <SearchExperience today={today} />
    </Suspense>
  );
}
