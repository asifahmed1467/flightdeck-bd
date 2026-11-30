import { FeatureBoundary } from '@/components/states/feature-boundary';
import type { Metadata } from 'next';

import { CabinClassSchema } from '@/contracts/common';
import { passengerQuery, passengersFromParams } from '@/features/search/search-model';
import { SeatExperience } from '@/features/seat-experience/seat-experience';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.seats.title };
}

export default async function SeatsPage({
  params,
  searchParams,
}: {
  params: Promise<{ flightId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { flightId } = await params;
  const query = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([key, value]) =>
      typeof value === 'string' ? [[key, value]] : [],
    ),
  );
  const cabin = CabinClassSchema.safeParse(query.get('class'));
  const classCode = cabin.success ? cabin.data : null;
  const passengers = passengersFromParams(query);
  const returnPath = `/book/seats/${encodeURIComponent(flightId)}?${classCode ? `class=${classCode}&` : ''}${passengerQuery(passengers)}`;

  return (
    <FeatureBoundary>
      <SeatExperience
        key={flightId}
        flightId={flightId}
        classCode={classCode}
        passengers={passengers}
        returnPath={returnPath}
      />
    </FeatureBoundary>
  );
}
