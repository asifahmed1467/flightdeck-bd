import type { MetadataRoute } from 'next';

import { siteUrl } from '@/features/seo/site-url';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      // Personal pages and flows that only make sense mid-booking.
      disallow: ['/api/', '/trips', '/profile', '/book/checkout', '/book/result', '/book/seats/', '/offline'],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
