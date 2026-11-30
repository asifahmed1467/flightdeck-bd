/** Timeouts, retries with jitter and a small per-instance circuit breaker (PLAN.md §5). */

export class TimeoutError extends Error {
  override readonly name = 'TimeoutError';
  constructor(ms: number) {
    super(`Timed out after ${ms} ms`);
  }
}

/** Rejects if `work` has not settled in time. The work itself is not cancelled. */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new TimeoutError(ms));
    }, ms);
    void work.then(resolve, reject).finally(() => {
      clearTimeout(timer);
    });
  });
}

export type RetryOptions = {
  /** Extra attempts after the first. */
  retries?: number;
  baseMs?: number;
  /** No new attempt starts once this much time has passed. */
  deadlineMs?: number;
  retryable?: (error: unknown) => boolean;
  random?: () => number;
  sleep?: (ms: number) => Promise<void>;
  clock?: () => number;
};

/** Retries an idempotent operation with exponential backoff and full jitter. */
export async function withRetry<T>(
  operation: () => Promise<T>,
  {
    retries = 3,
    baseMs = 100,
    deadlineMs = Number.POSITIVE_INFINITY,
    retryable = () => true,
    random = Math.random,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    clock = Date.now,
  }: RetryOptions = {},
): Promise<T> {
  const started = clock();
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= retries || !retryable(error) || clock() - started >= deadlineMs) throw error;
      await sleep(Math.round(random() * baseMs * 2 ** attempt));
    }
  }
}

export class CircuitOpenError extends Error {
  override readonly name = 'CircuitOpenError';
  constructor() {
    super('Circuit open: the dependency is failing');
  }
}

export type Breaker = { run<T>(operation: () => Promise<T>): Promise<T> };

/**
 * After `threshold` failures in a row, calls fail at once for `cooldownMs`; then a single trial
 * call decides whether to close again. State lives in one function instance.
 */
export function createBreaker({ threshold = 3, cooldownMs = 10_000, clock = Date.now } = {}): Breaker {
  let failures = 0;
  let openUntil = 0;
  return {
    async run(operation) {
      if (failures >= threshold) {
        if (clock() < openUntil) throw new CircuitOpenError();
        openUntil = clock() + cooldownMs; // other callers keep failing fast during the trial
      }
      try {
        const result = await operation();
        failures = 0;
        return result;
      } catch (error) {
        failures += 1;
        openUntil = clock() + cooldownMs;
        throw error;
      }
    },
  };
}
