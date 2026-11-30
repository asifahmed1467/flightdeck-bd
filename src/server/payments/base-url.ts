/**
 * Where the gateway should send the browser and the IPN: APP_URL, else Vercel's own address for
 * this deployment, else (local only) the request's origin.
 */
import { env } from '../../env';

export function publicBaseUrl(req: Request, config = env.find('app')): string {
  if (config?.APP_URL) return config.APP_URL;
  const host =
    config?.VERCEL_ENV === 'production' ? config.VERCEL_PROJECT_PRODUCTION_URL : config?.VERCEL_URL;
  return host ? `https://${host}` : new URL(req.url).origin;
}
