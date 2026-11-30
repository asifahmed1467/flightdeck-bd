import { FeatureBoundary } from '@/components/states/feature-boundary';
import type { Metadata } from 'next';
import Link from 'next/link';

import { PageHeader } from '@/components/shell/page-header';
import { AccountPanel } from '@/features/auth/account-panel';
import { ProfileSettings } from '@/features/profile/profile-settings';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pages.profile.title };
}

export default async function ProfilePage() {
  const { t } = await getI18n();
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t.pages.profile.title} intro={t.pages.profile.intro} />
      <FeatureBoundary>
        <AccountPanel />
      </FeatureBoundary>
      <FeatureBoundary>
        <ProfileSettings />
      </FeatureBoundary>
      <Link
        href="/privacy"
        className="inline-flex min-h-11 items-center self-start font-semibold text-primary underline"
      >
        {t.landing.privacy}
      </Link>
    </div>
  );
}
