import type { Metadata } from 'next';

import { LanguageSwitcher } from '@/components/shell/language-switcher';
import { AccountPanel } from '@/features/auth/account-panel';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pages.profile.title };
}

export default async function ProfilePage() {
  const { t } = await getI18n();
  const copy = t.pages.profile;
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3">
        <h1 className="text-display font-semibold text-ink">{copy.title}</h1>
        <span aria-hidden="true" className="stitch-line block w-24 text-thread" />
        <p className="max-w-2xl text-ink-muted">{copy.intro}</p>
      </header>

      <AccountPanel />

      <section
        aria-labelledby="profile-language"
        className="flex flex-col gap-3 rounded-card border border-line bg-surface-raised p-6"
      >
        <h2 id="profile-language" className="text-title font-semibold">
          {copy.languageHeading}
        </h2>
        <p className="text-ink-muted">{copy.languageBody}</p>
        <LanguageSwitcher className="self-start" />
      </section>

      <p className="text-small text-ink-muted">{copy.later}</p>
    </div>
  );
}
