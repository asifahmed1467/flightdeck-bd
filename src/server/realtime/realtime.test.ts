import { createHmac } from 'node:crypto';

import { describe, expect, it, vi } from 'vitest';

import { SeatEventSchema } from '../../contracts/realtime';
import { createPublisher } from './publisher';
import { createTokenHandler, createTokenRequest } from './token';

const KEY = 'app.key:secret';
const FLIGHT = '00000000-0000-4000-8000-000000000001';
const EVENT = { name: 'seat.held', flightId: FLIGHT, seatNos: ['1A'], holdId: null } as const;

describe('publisher', () => {
  it('does nothing without a key', async () => {
    const send = vi.fn();
    await createPublisher({ apiKey: () => undefined, send }).publish({ ...EVENT, seatNos: ['1A'] });
    expect(send).not.toHaveBeenCalled();
  });

  it('posts a contract event to the flight channel', async () => {
    const send = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(new Response(null)),
    );
    await createPublisher({ apiKey: () => KEY, send }).publish({ ...EVENT, seatNos: ['1A'] });
    const [url, init] = send.mock.calls[0] ?? [];
    expect(url).toBe(`https://rest.ably.io/channels/flight%3A${FLIGHT}/messages`);
    const body = JSON.parse(init?.body as string) as { name: string; data: unknown };
    expect(body.name).toBe('seat.held');
    expect(SeatEventSchema.parse(body.data).seatNos).toEqual(['1A']);
  });

  it('never throws', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const send = () => Promise.reject(new Error('offline'));
    await expect(
      createPublisher({ apiKey: () => KEY, send }).publish({ ...EVENT, seatNos: ['1A'] }),
    ).resolves.toBeUndefined();
  });
});

describe('token route', () => {
  const get = (apiKey: string | undefined) =>
    createTokenHandler({ limit: () => Promise.resolve(), apiKey: () => apiKey })(
      new Request('http://localhost/api/realtime/token'),
      undefined,
    );

  it('answers NOT_FOUND when realtime is not configured', async () => {
    expect((await get(undefined)).status).toBe(404);
  });

  it('signs a subscribe-only token request without exposing the secret', async () => {
    const body = await (await get(KEY)).text();
    expect(body).not.toContain('secret');

    const token = createTokenRequest(KEY, new Date(1000), 'nonce');
    expect(JSON.parse(token.capability)).toEqual({ 'flight:*': ['subscribe'] });
    const signed = `app.key\n3600000\n${token.capability}\n\n1000\nnonce\n`;
    expect(token.mac).toBe(createHmac('sha256', 'secret').update(signed).digest('base64'));
  });
});
