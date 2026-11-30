import { FeatureBoundary } from '@/components/states/feature-boundary';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { buttonClass } from '@/components/ui/button-styles';
import { PnrSchema } from '@/contracts/common';
import { BoardingPass } from '@/features/boarding-pass/boarding-pass';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pass.title };
}

export default async function PassPage({ params }: { params: Promise<{ pnr: string }> }) {
  const pnr = PnrSchema.safeParse((await params).pnr);
  if (!pnr.success) notFound();
  const { t } = await getI18n();
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6">
      <h1 className="text-display font-semibold">{t.pass.title}</h1>
      <FeatureBoundary>
        <BoardingPass pnr={pnr.data} />
      </FeatureBoundary>
      <Link href="/trips" className={`${buttonClass('secondary')} self-center`}>
        {t.result.trips}
      </Link>
    </div>
  );
}
