import type { Metadata } from 'next';

import { locales, type Locale } from '@/i18n/config';
import { brandName, type Dictionary } from '@/i18n/dictionary';

export const OG_SIZE = { width: 1200, height: 630 };

/** Made by scripts/og.tsx from brand.ts and the dictionaries. */
export const ogImagePath = (locale: Locale) => `/og/og-${locale}.png`;

/** Share cards: the reader's language first, the other one as an alternative. */
export function shareMetadata(locale: Locale, t: Dictionary): Pick<Metadata, 'openGraph' | 'twitter'> {
  const ordered = [locale, ...locales.filter((other) => other !== locale)];
  const title = `${brandName(locale)} · ${t.landing.metaTitle}`;
  const description = t.meta.description;
  const alt = title;
  return {
    openGraph: {
      type: 'website',
      title,
      description,
      siteName: brandName(locale),
      locale: locale === 'bn' ? 'bn_BD' : 'en_US',
      images: ordered.map((entry) => ({ url: ogImagePath(entry), alt, ...OG_SIZE })),
    },
    twitter: { card: 'summary_large_image', title, description, images: [ogImagePath(locale)] },
  };
}
