import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import { brand } from '@/config/brand';
import { htmlLang } from '@/i18n/config';
import { PwaRegister } from '@/features/pwa/register';
import { shareMetadata } from '@/features/seo/share-metadata';
import { siteUrl } from '@/features/seo/site-url';
import { brandName } from '@/i18n/dictionary';
import { getI18n } from '@/i18n/get-locale';
import { I18nProvider } from '@/i18n/i18n-provider';
import { bangla, latin } from '@/styles/fonts';
import { brandCssVars } from '@/styles/tokens';

import '@/styles/globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  const name = brandName(locale);
  return {
    title: { default: name, template: `%s · ${name}` },
    description: t.meta.description,
    applicationName: name,
    metadataBase: new URL(siteUrl()),
    ...shareMetadata(locale, t),
    appleWebApp: { capable: true, title: name },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: brand.colors.primary,
  colorScheme: 'light',
};

export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { locale, t } = await getI18n();
  return (
    <html
      lang={htmlLang[locale]}
      dir="ltr"
      className={`${bangla.variable} ${latin.variable}`}
      style={brandCssVars(brand)}
    >
      <body>
        <I18nProvider locale={locale} t={t}>
          {children}
          <PwaRegister />
        </I18nProvider>
      </body>
    </html>
  );
}
