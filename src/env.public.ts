/**
 * Public (browser-safe) environment. Each NEXT_PUBLIC_* variable must be referenced literally
 * so Next.js can inline it at build time. Never put secrets here.
 */
import { z } from 'zod';

const schema = z.object({
  NEXT_PUBLIC_SENTRY_DSN: z.preprocess(
    (value) => (value === '' ? undefined : value),
    z.url({ protocol: /^https$/ }).optional(),
  ),
});

export const publicEnv = schema.parse({
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
});
