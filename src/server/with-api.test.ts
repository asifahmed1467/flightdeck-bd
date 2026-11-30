import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { AppError, ERROR_DEFINITIONS } from './errors';
import { REQUEST_ID_HEADER, withApi } from './with-api';

const captureException = vi.fn();
vi.mock('./observability', () => ({
  captureException: (...args: unknown[]) => {
    captureException(...args);
  },
}));

type Envelope = { error: { code: string; message: string; requestId: string; details?: unknown } };

async function body(res: Response): Promise<Envelope> {
  return (await res.json()) as Envelope;
}

const req = (headers: Record<string, string> = {}) =>
  new Request('https://nokshi.test/api/x', {
    method: 'POST',
    headers: { origin: 'https://nokshi.test', ...headers },
  });

describe('withApi', () => {
  beforeEach(() => {
    captureException.mockClear();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('passes successful responses through and adds a request id header', async () => {
    const handler = withApi(() => Response.json({ ok: true }));
    const res = await handler(req(), {});
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get(REQUEST_ID_HEADER)).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('gives the handler the request id and locale', async () => {
    const seen = vi.fn();
    const handler = withApi((_req, _ctx, meta) => {
      seen(meta);
      return new Response(null, { status: 204 });
    });
    const res = await handler(req({ 'accept-language': 'bn-BD,bn;q=0.9' }), {});
    const meta = seen.mock.calls[0]?.[0] as { requestId: string; locale: string };
    expect(meta.locale).toBe('bn');
    expect(res.headers.get(REQUEST_ID_HEADER)).toBe(meta.requestId);
  });

  it('reuses a well-formed incoming request id and rejects a malformed one', async () => {
    const handler = withApi(() => new Response(null, { status: 204 }));
    const good = await handler(req({ [REQUEST_ID_HEADER]: 'edge-abc_123' }), {});
    expect(good.headers.get(REQUEST_ID_HEADER)).toBe('edge-abc_123');
    const bad = await handler(req({ [REQUEST_ID_HEADER]: '<script>' }), {});
    expect(bad.headers.get(REQUEST_ID_HEADER)).not.toBe('<script>');
  });

  it('renders AppError as the uniform envelope with its status and safe message', async () => {
    const handler = withApi(() => {
      throw new AppError('SEAT_TAKEN', { details: { seat: '7F' } });
    });
    const res = await handler(req(), {});
    expect(res.status).toBe(409);
    const json = await body(res);
    expect(json.error.code).toBe('SEAT_TAKEN');
    expect(json.error.message).toBe(ERROR_DEFINITIONS.SEAT_TAKEN.message.en);
    expect(json.error.requestId).toBe(res.headers.get(REQUEST_ID_HEADER));
    expect(json.error.details).toEqual({ seat: '7F' });
    expect(captureException).not.toHaveBeenCalled();
  });

  it('uses the Bangla message when the locale cookie is bn', async () => {
    const handler = withApi(() => {
      throw new AppError('NOT_FOUND');
    });
    const res = await handler(req({ cookie: 'theme=dark; locale=bn' }), {});
    expect((await body(res)).error.message).toBe(ERROR_DEFINITIONS.NOT_FOUND.message.bn);
  });

  it('maps a thrown ZodError to VALIDATION 400', async () => {
    const handler = withApi(() => {
      z.object({ from: z.string().length(3) }).parse({ from: 'DHAKA' });
      return new Response(null);
    });
    const res = await handler(req(), {});
    expect(res.status).toBe(400);
    const json = await body(res);
    expect(json.error.code).toBe('VALIDATION');
    expect(json.error.details).toEqual({ issues: [{ path: 'from', code: 'too_big' }] });
  });

  it('hides unknown errors as INTERNAL, without stack or message, and reports them', async () => {
    const boom = new Error('db password is hunter2');
    const handler = withApi(async () => {
      await Promise.resolve();
      throw boom;
    });
    const res = await handler(req(), {});
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain('hunter2');
    expect(text).not.toContain('at ');
    const json = JSON.parse(text) as Envelope;
    expect(json.error.code).toBe('INTERNAL');
    expect(json.error.details).toBeUndefined();
    expect(captureException).toHaveBeenCalledTimes(1);
    expect(captureException.mock.calls[0]?.[0]).toBe(boom);
    expect(captureException.mock.calls[0]?.[1]).toEqual({ requestId: json.error.requestId });
  });

  it('reports 5xx AppErrors but not 4xx ones', async () => {
    const handler = withApi(() => {
      throw new AppError('UPSTREAM_UNAVAILABLE');
    });
    const res = await handler(req(), {});
    expect(res.status).toBe(503);
    expect(captureException).toHaveBeenCalledTimes(1);
  });

  it('sets Retry-After for RATE_LIMITED when retryAfterSeconds is given', async () => {
    const handler = withApi(() => {
      throw new AppError('RATE_LIMITED', { retryAfterSeconds: 30 });
    });
    const res = await handler(req(), {});
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('30');
  });

  it('marks error responses as non-cacheable JSON', async () => {
    const handler = withApi(() => {
      throw new AppError('NOT_FOUND');
    });
    const res = await handler(req(), {});
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});
