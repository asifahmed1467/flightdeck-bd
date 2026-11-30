'use client';

import { useSyncExternalStore } from 'react';

import { StatePanel } from '@/components/states/state-panel';
import { buttonClass } from '@/components/ui/button-styles';
import { brand } from '@/config/brand';
import { defaultLocale, htmlLang, type Locale } from '@/i18n/config';
import { getDictionary } from '@/i18n/dictionary';
import { parseLocaleCookie } from '@/i18n/locale-cookie';
import { bangla, latin } from '@/styles/fonts';
import { brandCssVars } from '@/styles/tokens';

import '@/styles/globals.css';

function readLocaleCookie(): Locale {
  return parseLocaleCookie(document.cookie) ?? defaultLocale;
}

const noopSubscribe = () => () => undefined;

/**
 * Last-resort boundary for errors in the root layout. It replaces the whole
 * document, so it brings its own <html>, styles and fonts, and reads the
 * language cookie directly because the server-side locale is unavailable.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  const locale = useSyncExternalStore(noopSubscribe, readLocaleCookie, () => defaultLocale);
  const t = getDictionary(locale);

  return (
    <html
      lang={htmlLang[locale]}
      dir="ltr"
      className={`${bangla.variable} ${latin.variable}`}
      style={brandCssVars(brand)}
    >
      <body>
        <title>{t.states.error.title}</title>
        <main className="px-safe pt-safe mx-auto flex min-h-dvh max-w-xl items-center py-10">
          <div role="alert" className="w-full">
            <StatePanel tone="error" headingLevel={1} title={t.states.error.title} body={t.states.error.body}>
              <button type="button" onClick={retry} className={buttonClass('primary')}>
                {t.common.retry}
              </button>
            </StatePanel>
          </div>
        </main>
      </body>
    </html>
  );
}
