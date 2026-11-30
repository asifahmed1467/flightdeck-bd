import type { ReactNode } from 'react';

import type { Locale } from '@/i18n/config';
import type { Dictionary } from '@/i18n/dictionary';

import { BrandMark } from './brand-mark';
import { LanguageSwitcher } from './language-switcher';
import { OfflineBanner } from './offline-banner';
import { TabBar } from './tab-bar';
import { TopNav } from './top-nav';

/**
 * The app frame: skip link, header (brand, desktop nav, language),
 * offline banner, content, and the mobile bottom tab bar.
 */
export function AppShell({ locale, t, children }: { locale: Locale; t: Dictionary; children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-primary focus:px-4 focus:py-3 focus:text-on-primary"
      >
        {t.common.skipToContent}
      </a>

      <header className="pt-safe sticky top-0 z-30 border-b border-line bg-surface-raised/95 backdrop-blur-sm">
        <div className="px-safe mx-auto flex max-w-5xl items-center justify-between gap-4 py-2">
          <BrandMark locale={locale} t={t} />
          <TopNav />
          <LanguageSwitcher />
        </div>
      </header>

      <OfflineBanner />

      <main
        id="main"
        tabIndex={-1}
        className="px-safe mx-auto w-full max-w-5xl flex-1 pt-6 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] focus:outline-none md:pt-10 md:pb-12"
      >
        {children}
      </main>

      <TabBar />
    </div>
  );
}
