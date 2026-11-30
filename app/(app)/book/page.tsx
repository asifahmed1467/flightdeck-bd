import { FeatureBoundary } from '@/components/states/feature-boundary';
import type { Metadata } from 'next';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { StitchProgress } from '@/components/states/stitch-progress';
import { brand } from '@/config/brand';
import { HeroPoster } from '@/features/hero/hero-poster';
import { SearchExperience } from '@/features/search/search-experience';
import { skyPhaseAt } from '@/features/three/sky';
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
    <div className="flex flex-col gap-6">
      <div aria-hidden="true" className="relative h-36 overflow-hidden rounded-card md:h-52">
        <HeroPoster phase={skyPhaseAt(new Date())} liveryId={brand.defaultLivery} />
      </div>
      <Suspense fallback={<StitchProgress label={t.states.loading} />}>
        <FeatureBoundary>
          <SearchExperience today={today} />
        </FeatureBoundary>
      </Suspense>
    </div>
  );
}
