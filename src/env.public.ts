/**
 * Public (browser-safe) environment. Each NEXT_PUBLIC_* variable must be referenced literally
 * so Next.js can inline it at build time. Never put secrets here.
 */
import { z } from 'zod';

const blankToUndefined = (value: unknown) => (value === '' ? undefined : value);

const schema = z
  .object({
    NEXT_PUBLIC_SENTRY_DSN: z
      .preprocess(blankToUndefined, z.url({ protocol: /^https$/ }).optional())
      .catch(undefined),
    /** "enabled" serves the API from src/mocks (local development and preview deployments). */
    NEXT_PUBLIC_API_MOCKING: z
      .preprocess(blankToUndefined, z.enum(['enabled', 'disabled']).optional())
      .catch(undefined),
    /** Set by next.config.ts from VERCEL_ENV at build time; never set by hand. */
    NEXT_PUBLIC_DEPLOY_ENV: z.preprocess(blankToUndefined, z.string().optional()),
  })
  .refine((e) => !(e.NEXT_PUBLIC_API_MOCKING === 'enabled' && e.NEXT_PUBLIC_DEPLOY_ENV === 'production'), {
    path: ['NEXT_PUBLIC_API_MOCKING'],
    error: 'NEXT_PUBLIC_API_MOCKING cannot be enabled on a Vercel production deployment',
  });

export function parsePublicEnv(source: Record<string, string | undefined>) {
  const parsed = schema.parse(source);
  return { ...parsed, apiMocking: parsed.NEXT_PUBLIC_API_MOCKING === 'enabled' };
}

export const publicEnv = parsePublicEnv({
  NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
  NEXT_PUBLIC_API_MOCKING: process.env.NEXT_PUBLIC_API_MOCKING,
  NEXT_PUBLIC_DEPLOY_ENV: process.env.NEXT_PUBLIC_DEPLOY_ENV,
});
