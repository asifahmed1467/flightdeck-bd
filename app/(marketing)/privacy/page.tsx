import type { Metadata } from 'next';

import { PageHeader } from '@/components/shell/page-header';
import { brandName, format } from '@/i18n/dictionary';
import { getI18n } from '@/i18n/get-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return {
    title: t.privacy.title,
    description: format(t.privacy.description, { brand: brandName(locale) }),
    alternates: { canonical: '/privacy' },
  };
}

export default async function PrivacyPage() {
  const { locale, t } = await getI18n();
  const copy = t.privacy;
  return (
    <article className="mx-auto flex max-w-2xl flex-col gap-6">
      <PageHeader title={copy.title} intro={format(copy.intro, { brand: brandName(locale) })} />
      <p className="rounded-control border-2 border-warning bg-surface-raised px-4 py-3 font-semibold">
        {copy.draft}
      </p>
      {Object.entries(copy.sections).map(([key, section]) => (
        <section key={key} className="flex flex-col gap-2">
          <h2 className="text-title font-semibold">{section.title}</h2>
          <p>{section.body}</p>
        </section>
      ))}
    </article>
  );
}
