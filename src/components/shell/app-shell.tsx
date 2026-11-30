import Link from 'next/link';
import type { ReactNode } from 'react';

import type { Locale } from '@/i18n/config';
import { brandName, format, type Dictionary } from '@/i18n/dictionary';

import { LanguageSwitcher } from './language-switcher';
import { OfflineBanner } from './offline-banner';
import { TabBar } from './tab-bar';
import { TopNav } from './top-nav';

function BrandMark({ locale, t }: { locale: Locale; t: Dictionary }) {
  const name = brandName(locale);
  return (
    <Link
      href="/book"
      aria-label={format(t.common.homeLink, { brand: name })}
      className="flex min-h-11 items-center gap-2 rounded-control pr-2"
    >
      <svg viewBox="0 0 32 32" width={32} height={32} aria-hidden="true" focusable="false">
        <rect x={1} y={1} width={30} height={30} rx={9} className="fill-primary" />
        <path
          d="M16 6c4 4 4 8 0 10-4-2-4-6 0-10Z M16 26c4-4 4-8 0-10-4 2-4 6 0 10Z M6 16c4-4 8-4 10 0-2 4-6 4-10 0Z M26 16c-4-4-8-4-10 0 2 4 6 4 10 0Z"
          fill="none"
          strokeWidth={1.5}
          strokeDasharray="3 2"
          strokeLinecap="round"
          className="stroke-thread"
        />
        <circle cx={16} cy={16} r={1.8} className="fill-accent" />
      </svg>
      <span className="text-title font-semibold text-primary">{name}</span>
    </Link>
  );
}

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
