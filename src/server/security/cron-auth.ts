/**
 * Scheduled jobs: `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends it). Without a
 * configured secret nobody is authorised.
 */
import { createHash, timingSafeEqual } from 'node:crypto';

import { env } from '../../env';
import { AppError } from '../errors';

export type CronSecret = () => string | undefined;

export const envCronSecret: CronSecret = () => env.find('cron')?.CRON_SECRET;

const digest = (value: string) => createHash('sha256').update(value).digest();

export function assertCron(req: Request, cronSecret: CronSecret): void {
  const secret = cronSecret();
  const given = req.headers.get('authorization') ?? '';
  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) {
    throw new AppError('UNAUTHORIZED');
  }
}
