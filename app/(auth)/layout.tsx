import { FeatureBoundary } from '@/components/states/feature-boundary';
import type { ReactNode } from 'react';

import { BrandMark } from '@/components/shell/brand-mark';
import { LanguageSwitcher } from '@/components/shell/language-switcher';
import { OfflineBanner } from '@/components/shell/offline-banner';
import { HeroBackdrop } from '@/features/hero';
import { skyPhaseAt } from '@/features/three/sky';
import { getI18n } from '@/i18n/get-locale';

/**
 * Sign-up and log-in frame: the cinematic hero behind a solid form card.
 * Portrait: the aircraft flies above the card. Wide: aircraft left, card right.
 */
export default async function AuthLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { locale, t } = await getI18n();
  return (
    <div className="relative isolate flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-control focus:bg-primary focus:px-4 focus:py-3 focus:text-on-primary"
      >
        {t.common.skipToContent}
      </a>
      <header className="pt-safe">
        <div className="px-safe mx-auto flex max-w-6xl items-center justify-between gap-3 py-2">
          <div className="rounded-control bg-surface-raised/95 pl-1">
            <BrandMark locale={locale} t={t} />
          </div>
          <LanguageSwitcher />
        </div>
      </header>
      <OfflineBanner />
      <div className="px-safe mx-auto flex w-full max-w-6xl flex-1 flex-col md:flex-row md:items-center md:gap-8">
        {/* The open sky: room for the aircraft, the loading line and the tilt button. */}
        <div className="flex min-h-[30dvh] flex-col justify-end py-2 md:min-h-[70dvh] md:flex-1">
          <FeatureBoundary silent>
            <HeroBackdrop initialPhase={skyPhaseAt(new Date())} />
          </FeatureBoundary>
        </div>
        <main id="main" className="w-full pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] md:w-[26rem]">
          {children}
        </main>
      </div>
    </div>
  );
}
