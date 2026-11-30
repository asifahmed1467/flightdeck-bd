import type { Metadata } from 'next';

import { LanguageSwitcher } from '@/components/shell/language-switcher';
import { PlaceholderPage } from '@/components/shell/placeholder-page';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.pages.profile.title };
}

export default async function ProfilePage() {
  const { t } = await getI18n();
  const copy = t.pages.profile;
  return (
    <PlaceholderPage t={t} copy={copy}>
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
    </PlaceholderPage>
  );
}
