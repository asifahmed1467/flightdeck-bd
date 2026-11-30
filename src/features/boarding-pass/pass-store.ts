/** The last boarding pass of each booking, kept on this device for when there is no connection. */
import { BoardingPassResponseSchema, type BoardingPassResponse } from '@/contracts/boarding-pass';

const PREFIX = 'nokshi.pass.';

export function savePass(data: BoardingPassResponse): void {
  try {
    window.localStorage.setItem(PREFIX + data.pnr, JSON.stringify(data));
  } catch {
    // Storage full or blocked: the pass is still on screen.
  }
}

export function loadPass(pnr: string): BoardingPassResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(PREFIX + pnr) ?? 'null');
    const parsed = BoardingPassResponseSchema.safeParse(saved);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Removes saved passes: after logout, or when a booking is cancelled or changed. */
export function forgetPass(pnr?: string): void {
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (pnr ? key === PREFIX + pnr : key.startsWith(PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // Nothing was stored.
  }
}
