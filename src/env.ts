/**
 * Server environment, validated with Zod. Server-only: never import from client components
 * (public values live in `src/env.public.ts`).
 *
 * Strategy: a missing variable must never take the site down.
 * - Lazy, per group: `env.get('database')` validates only the variables that feature needs, the
 *   first time it is used, and throws `EnvError` naming the bad keys. No fallbacks, no fakes.
 * - Optional features use `env.find(group)`, which returns `undefined` instead of throwing.
 * - At server boot (`instrumentation.ts`) `env.bootWarnings()` only reports problems; it never throws.
 *   Add a group to `NEEDED_NOW` when a shipped feature starts using it.
 */
import { z } from 'zod';

type Source = Record<string, string | undefined>;

// `.env.example` is copied with blank values: treat '' as unset.
const blankToUndefined = (value: unknown) => (value === '' ? undefined : value);
const required = <T extends z.ZodType>(schema: T) => z.preprocess(blankToUndefined, schema);
const optional = <T extends z.ZodType>(schema: T) => z.preprocess(blankToUndefined, schema.optional());

const secret = (minLength: number) => z.string().min(minLength, `must be at least ${minLength} characters`);

const postgresUrl = z.url({
  protocol: /^postgres(ql)?$/,
  error: 'must be a postgres:// or postgresql:// URL',
});

const httpsUrl = z.url({ protocol: /^https$/, error: 'must be an https:// URL' });

const booleanString = z
  .enum(['true', 'false'], { error: 'must be "true" or "false"' })
  .transform((v) => v === 'true');

const base64Key32 = z
  .string()
  .refine((value) => /^[A-Za-z0-9+/]+={0,2}$/.test(value) && Buffer.from(value, 'base64').length === 32, {
    error: 'must be 32 bytes, base64-encoded (openssl rand -base64 32)',
  });

export const ENV_GROUPS = {
  database: z.object({
    DATABASE_URL: required(postgresUrl),
    DATABASE_URL_UNPOOLED: optional(postgresUrl),
  }),
  redis: z.object({
    KV_REST_API_URL: required(httpsUrl),
    KV_REST_API_TOKEN: required(secret(1)),
  }),
  auth: z.object({
    AUTH_SECRET: required(secret(32)),
    AUTH_GOOGLE_ID: optional(z.string()),
    AUTH_GOOGLE_SECRET: optional(z.string()),
  }),
  realtime: z.object({
    ABLY_API_KEY: required(
      z.string().regex(/^[^.:\s]+\.[^.:\s]+:\S+$/, 'must look like "appId.keyId:secret"'),
    ),
  }),
  payments: z.object({
    SSLCZ_STORE_ID: required(secret(1)),
    SSLCZ_STORE_PASSWORD: required(secret(1)),
    SSLCZ_IS_LIVE: z.preprocess(blankToUndefined, booleanString.default(false)),
  }),
  email: z.object({
    RESEND_API_KEY: required(z.string().startsWith('re_', 'must start with "re_"')),
    EMAIL_FROM: required(
      z.string().regex(/^.+<[^@\s]+@[^@\s]+>$|^[^@\s]+@[^@\s]+$/, 'must be an email or "Name <email>"'),
    ),
  }),
  security: z.object({
    QR_SIGNING_SECRET: required(secret(32)),
    DOC_ENCRYPTION_KEY: required(base64Key32),
  }),
  // On its own, so scheduled jobs do not depend on the booking secrets.
  cron: z.object({
    CRON_SECRET: required(secret(16)),
  }),
  // Our own public address. The VERCEL_* values are set by the platform.
  app: z.object({
    APP_URL: optional(z.url({ protocol: /^https?$/, error: 'must be an http(s):// URL' })),
    VERCEL_ENV: optional(z.string()),
    VERCEL_URL: optional(z.string()),
    VERCEL_PROJECT_PRODUCTION_URL: optional(z.string()),
  }),
  observability: z.object({
    SENTRY_DSN: optional(httpsUrl),
  }),
} as const;

export type EnvGroup = keyof typeof ENV_GROUPS;
export type EnvOf<G extends EnvGroup> = z.output<(typeof ENV_GROUPS)[G]>;

/** Groups that shipped code depends on; reported at boot when missing. */
const NEEDED_NOW: ReadonlySet<EnvGroup> = new Set(['database', 'redis']);

export class EnvError extends Error {
  override readonly name = 'EnvError';
  constructor(
    readonly keys: string[],
    problems: string[],
  ) {
    super(
      `Invalid or missing environment variables:\n${problems.map((p) => `  - ${p}`).join('\n')}\n` +
        'Set them in .env.local (see .env.example) or in the Vercel project settings.',
    );
  }
}

type Issue = { key: string; problem: string };

function check<G extends EnvGroup>(group: G, source: Source): { data?: EnvOf<G>; issues: Issue[] } {
  const schema = ENV_GROUPS[group];
  const picked = Object.fromEntries(Object.keys(schema.shape).map((key) => [key, source[key]]));
  const result = schema.safeParse(picked);
  if (result.success) return { data: result.data as EnvOf<G>, issues: [] };
  // Messages name the key and the rule, never the value.
  const issues = result.error.issues.map((issue) => {
    const key = String(issue.path[0] ?? group);
    const problem = !picked[key] ? 'is not set' : issue.message;
    return { key, problem: `${key} ${problem} (${group})` };
  });
  return { issues };
}

// .env.example ships values for these, so their presence alone does not mean the group is in use.
const PREFILLED_KEYS: ReadonlySet<string> = new Set(['SSLCZ_IS_LIVE', 'EMAIL_FROM']);

function isTouched(group: EnvGroup, source: Source): boolean {
  return Object.keys(ENV_GROUPS[group].shape).some((key) => {
    if (PREFILLED_KEYS.has(key)) return false;
    const value = source[key];
    return value !== undefined && value !== '';
  });
}

function toError(issues: Issue[]): EnvError {
  return new EnvError(
    [...new Set(issues.map((i) => i.key))],
    issues.map((i) => i.problem),
  );
}

export function createEnv(source: Source) {
  const cache = new Map<EnvGroup, unknown>();

  return {
    /** Validated variables for one feature. Throws `EnvError` if any are missing or invalid. */
    get<G extends EnvGroup>(group: G): EnvOf<G> {
      if (cache.has(group)) return cache.get(group) as EnvOf<G>;
      const { data, issues } = check(group, source);
      if (issues.length > 0 || data === undefined) throw toError(issues);
      cache.set(group, data);
      return data;
    },

    /** Like `get`, for optional features: `undefined` instead of throwing. */
    find<G extends EnvGroup>(group: G): EnvOf<G> | undefined {
      return check(group, source).data;
    },

    /** Problems worth logging at boot, naming keys and rules only. Never throws. */
    bootWarnings(): string[] {
      return (Object.keys(ENV_GROUPS) as EnvGroup[]).flatMap((group) => {
        const mustCheck = NEEDED_NOW.has(group) || isTouched(group, source);
        return mustCheck ? check(group, source).issues.map((issue) => issue.problem) : [];
      });
    },
  };
}

export const env = createEnv(process.env);
