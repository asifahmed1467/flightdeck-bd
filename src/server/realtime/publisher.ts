/**
 * Seat events for live seat maps (contracts/realtime.ts). Publishing is best effort: it never
 * throws and never delays a request for long, because clients also poll the seat map.
 * Uses Ably's REST API directly (no SDK); without ABLY_API_KEY it does nothing.
 */
import { env } from '../../env';
import { flightChannel, type SeatEvent } from '../../contracts/realtime';
import { captureException } from '../observability';

export type NewSeatEvent = Omit<SeatEvent, 'at'>;
export type RealtimePublisher = { publish(event: NewSeatEvent): Promise<void> };

const TIMEOUT_MS = 1500;

export function createPublisher({
  apiKey = () => env.find('realtime')?.ABLY_API_KEY,
  send = (url: string, init: RequestInit) => fetch(url, init),
  now = () => new Date(),
} = {}): RealtimePublisher {
  return {
    async publish(event) {
      const key = apiKey();
      if (!key || event.seatNos.length === 0) return;
      const data: SeatEvent = { ...event, at: now().toISOString() };
      const channel = encodeURIComponent(flightChannel(event.flightId));
      try {
        const response = await send(`https://rest.ably.io/channels/${channel}/messages`, {
          method: 'POST',
          headers: {
            authorization: `Basic ${Buffer.from(key).toString('base64')}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ name: data.name, data }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!response.ok) throw new Error(`Ably publish failed with status ${response.status}`);
      } catch (error) {
        console.warn(`[realtime] ${data.name} not published`, error);
        captureException(error, { tags: { realtime: data.name } });
      }
    },
  };
}
