import { FeatureBoundary } from '@/components/states/feature-boundary';
import type { Metadata } from 'next';

import { IdSchema, PnrSchema } from '@/contracts/common';
import { CheckoutFlow } from '@/features/checkout/checkout-flow';
import { passengersFromParams } from '@/features/search/search-model';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.checkout.title };
}

export default async function CheckoutPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = new URLSearchParams(
    Object.entries(await searchParams).flatMap(([key, value]) =>
      typeof value === 'string' ? [[key, value]] : [],
    ),
  );
  const hold = IdSchema.safeParse(query.get('hold'));
  const pnr = PnrSchema.safeParse(query.get('pnr'));

  return (
    <FeatureBoundary>
      <CheckoutFlow
        key={query.toString()}
        holdId={hold.success ? hold.data : null}
        pnr={pnr.success ? pnr.data : null}
        counts={passengersFromParams(query)}
        returnPath={`/book/checkout?${query.toString()}`}
      />
    </FeatureBoundary>
  );
}
