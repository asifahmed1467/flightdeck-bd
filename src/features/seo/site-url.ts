/**
 * The public origin used in canonical links, the sitemap and share images. Server only.
 * Neither value is a secret: APP_URL is ours, the other is set by Vercel.
 */
export function siteUrl(source: Record<string, string | undefined> = process.env): string {
  const vercel = source['VERCEL_PROJECT_PRODUCTION_URL'];
  const candidate = source['APP_URL'] || (vercel ? `https://${vercel}` : '');
  try {
    return new URL(candidate).origin;
  } catch {
    return 'http://localhost:3000';
  }
}
