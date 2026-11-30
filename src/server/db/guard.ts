/** Turns database failures into "try again", and recognises unique-constraint violations. */
import { EnvError } from '../../env';
import { AppError, isAppError } from '../errors';

export async function onDb<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (cause) {
    if (isAppError(cause) || cause instanceof EnvError) throw cause;
    throw new AppError('UPSTREAM_UNAVAILABLE', { cause, retryAfterSeconds: 5 });
  }
}

/** The violated constraint's name ('' if unnamed), or null for any other error. */
export function uniqueViolation(error: unknown): string | null {
  for (let current = error, depth = 0; depth < 5; depth += 1) {
    if (typeof current !== 'object' || current === null) return null;
    const { code, constraint, cause } = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (code === '23505') return typeof constraint === 'string' ? constraint : '';
    current = cause;
  }
  return null;
}
