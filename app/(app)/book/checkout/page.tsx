import type { Metadata } from 'next';
import Link from 'next/link';

import { PlaceholderPage } from '@/components/shell/placeholder-page';
import { buttonClass } from '@/components/ui/button-styles';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.checkout.title };
}

/** Passenger details and payment arrive in task 4.2. */
export default async function CheckoutPage() {
  const { t } = await getI18n();
  return (
    <PlaceholderPage t={t} copy={t.checkout}>
      <Link href="/book" className={`${buttonClass('secondary')} self-center`}>
        {t.checkout.back}
      </Link>
    </PlaceholderPage>
  );
}
