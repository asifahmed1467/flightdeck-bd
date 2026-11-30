import { FeatureBoundary } from '@/components/states/feature-boundary';
import type { Metadata } from 'next';
import Link from 'next/link';

import { StatePanel } from '@/components/states/state-panel';
import { buttonClass } from '@/components/ui/button-styles';
import { PnrSchema } from '@/contracts/common';
import { ResultView } from '@/features/checkout/result-view';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.result.title };
}

export default async function ResultPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const pnr = PnrSchema.safeParse((await searchParams)['pnr']);
  if (!pnr.success) {
    const { t } = await getI18n();
    return (
      <StatePanel tone="empty" headingLevel={1} title={t.result.missing.title} body={t.result.missing.body}>
        <Link href="/trips" className={buttonClass('primary')}>
          {t.result.trips}
        </Link>
      </StatePanel>
    );
  }
  return (
    <div className="mx-auto w-full max-w-md">
      <FeatureBoundary>
        <ResultView key={pnr.data} pnr={pnr.data} />
      </FeatureBoundary>
    </div>
  );
}
