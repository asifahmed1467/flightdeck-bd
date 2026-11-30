import type { MetadataRoute } from 'next';

import { brand } from '@/config/brand';
import { APP_ICONS } from '@/features/brand-art/app-icons';
import { en } from '@/i18n/dictionaries/en';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/book',
    name: brand.name.en,
    short_name: brand.name.en,
    description: en.meta.description,
    lang: 'en',
    start_url: '/book',
    scope: '/',
    display: 'standalone',
    background_color: brand.colors.surface,
    theme_color: brand.colors.primary,
    icons: APP_ICONS.map(({ file, size, purpose }) => ({
      src: `/icons/${file}`,
      sizes: `${size}x${size}`,
      type: 'image/png',
      purpose,
    })),
  };
}
