import type { MetadataRoute } from 'next';

import { siteUrl } from '@/features/seo/site-url';

const PUBLIC_PATHS = ['/', '/book', '/fleet', '/routes', '/privacy'];

export default function sitemap(): MetadataRoute.Sitemap {
  const origin = siteUrl();
  return PUBLIC_PATHS.map((path) => ({ url: `${origin}${path}`, priority: path === '/' ? 1 : 0.7 }));
}
