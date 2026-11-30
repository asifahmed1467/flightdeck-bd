/** The last boarding pass of each booking, kept on this device for when there is no connection. */
import { BoardingPassResponseSchema, type BoardingPassResponse } from '@/contracts/boarding-pass';
import { api } from '@/features/api/client';
import { clearOfflineCaches, dropOffline, keepOffline } from '@/features/pwa/offline-cache';
import type { Locale } from '@/i18n/config';

const PREFIX = 'nokshi.pass.';

export function savePass(data: BoardingPassResponse): void {
  try {
    window.localStorage.setItem(PREFIX + data.pnr, JSON.stringify(data));
    // The pages that show it, so they open without a connection.
    keepOffline(`/trips/${data.pnr}`);
    keepOffline('/trips');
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
  if (pnr) dropOffline(`/trips/${pnr}`);
  else clearOfflineCaches();
  try {
    for (const key of Object.keys(window.localStorage)) {
      if (pnr ? key === PREFIX + pnr : key.startsWith(PREFIX)) window.localStorage.removeItem(key);
    }
  } catch {
    // Nothing was stored.
  }
}

/** Booking references with a pass on this device. */
export function savedPassPnrs(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    return Object.keys(window.localStorage)
      .filter((key) => key.startsWith(PREFIX))
      .map((key) => key.slice(PREFIX.length));
  } catch {
    return [];
  }
}

/** After a change or cancellation: drop the old copy and keep the new one if there is one. */
export async function refreshPass(pnr: string, locale: Locale): Promise<void> {
  forgetPass(pnr);
  const path = `/api/boarding-pass/${encodeURIComponent(pnr)}`;
  const result = await api(path, BoardingPassResponseSchema, { locale });
  if (result.ok) savePass(result.data);
}
