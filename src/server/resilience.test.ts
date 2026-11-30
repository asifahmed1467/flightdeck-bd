import { describe, expect, it } from 'vitest';

import { CircuitOpenError, createBreaker, withRetry, withTimeout } from './resilience';

const noWait = () => Promise.resolve();

describe('withRetry', () => {
  it('retries up to 3 times with jittered, growing delays', async () => {
    const delays: number[] = [];
    let calls = 0;
    await expect(
      withRetry(() => Promise.reject(new Error(`fail ${++calls}`)), {
        random: () => 0.5,
        sleep: (ms) => {
          delays.push(ms);
          return noWait();
        },
      }),
    ).rejects.toThrow('fail 4');
    expect(delays).toEqual([50, 100, 200]);
  });

  it('stops at the first success', async () => {
    let calls = 0;
    const flaky = () => (++calls < 3 ? Promise.reject(new Error('x')) : Promise.resolve('ok'));
    await expect(withRetry(flaky, { sleep: noWait })).resolves.toBe('ok');
    expect(calls).toBe(3);
  });

  it('does not retry what cannot succeed, or past the deadline', async () => {
    let calls = 0;
    const fail = () => Promise.reject(new Error(String(++calls)));
    await expect(withRetry(fail, { retryable: () => false, sleep: noWait })).rejects.toThrow('1');
    let clock = 0;
    await expect(
      withRetry(fail, { deadlineMs: 100, clock: () => (clock += 200), sleep: noWait }),
    ).rejects.toThrow('2');
  });
});

describe('withTimeout', () => {
  it('rejects work that hangs', async () => {
    await expect(withTimeout(new Promise(() => {}), 5)).rejects.toThrow('Timed out');
  });
});

describe('createBreaker', () => {
  it('opens after repeated failures, then lets one trial through after the cooldown', async () => {
    let now = 0;
    let calls = 0;
    const breaker = createBreaker({ threshold: 2, cooldownMs: 1000, clock: () => now });
    const fail = () => breaker.run(() => Promise.reject(new Error(String(++calls))));
    await expect(fail()).rejects.toThrow('1');
    await expect(fail()).rejects.toThrow('2');
    await expect(fail()).rejects.toThrow(CircuitOpenError);
    expect(calls).toBe(2);

    now = 1000;
    await expect(fail()).rejects.toThrow('3');
    await expect(fail()).rejects.toThrow(CircuitOpenError);

    now = 2000;
    await expect(breaker.run(() => Promise.resolve('ok'))).resolves.toBe('ok');
    await expect(fail()).rejects.toThrow('4');
    await expect(fail()).rejects.toThrow('5');
  });
});
