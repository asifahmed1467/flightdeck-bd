import Link from 'next/link';
import type { ReactNode } from 'react';

import { BrandMark } from '@/components/shell/brand-mark';
import { LanguageSwitcher } from '@/components/shell/language-switcher';
import { getI18n } from '@/i18n/get-locale';

/** Public pages: no app tabs. Anything 3D loads after the page. */
export default async function MarketingLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { locale, t } = await getI18n();
  const link = 'inline-flex min-h-11 items-center rounded-control px-2 font-semibold text-primary underline';
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-primary focus:px-4 focus:py-3 focus:text-on-primary"
      >
        {t.common.skipToContent}
      </a>
      <header className="pt-safe border-b border-line bg-surface-raised">
        <div className="px-safe mx-auto flex max-w-5xl items-center justify-between gap-3 py-2">
          <BrandMark locale={locale} t={t} />
          <LanguageSwitcher />
        </div>
      </header>
      <main id="main" tabIndex={-1} className="px-safe mx-auto w-full max-w-5xl flex-1 py-6 md:py-10">
        {children}
      </main>
      <footer className="pb-safe border-t border-line">
        <nav className="px-safe mx-auto flex max-w-5xl flex-wrap gap-4 py-4">
          <Link href="/book" className={link}>
            {t.landing.book}
          </Link>
          <Link href="/privacy" className={link}>
            {t.landing.privacy}
          </Link>
        </nav>
      </footer>
    </div>
  );
}
