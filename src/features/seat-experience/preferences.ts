'use client';

/**
 * Seat preferences used by "Best seat for me". Kept on this device until the
 * profile has an API for them; the Profile tab can reuse this store.
 */
import { useSyncExternalStore } from 'react';
import { z } from 'zod';

const SeatPreferencesSchema = z.object({
  position: z.enum(['any', 'window', 'aisle']),
  quiet: z.boolean(),
  legroom: z.boolean(),
  view: z.boolean(),
  sun: z.enum(['any', 'shade', 'sun']),
  sameClass: z.boolean(),
});
export type SeatPreferences = z.infer<typeof SeatPreferencesSchema>;

export const defaultPreferences: SeatPreferences = {
  position: 'window',
  quiet: false,
  legroom: false,
  view: false,
  sun: 'any',
  sameClass: true,
};

const KEY = 'nokshi.seatPrefs.v1';
const listeners = new Set<() => void>();
let current: SeatPreferences | null = null;

function read(): SeatPreferences {
  if (current) return current;
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? 'null');
    const parsed = SeatPreferencesSchema.safeParse(saved);
    current = parsed.success ? parsed.data : defaultPreferences;
  } catch {
    current = defaultPreferences;
  }
  return current;
}

export function savePreferences(next: SeatPreferences): void {
  current = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode: keep them for this visit only.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSeatPreferences(): SeatPreferences {
  return useSyncExternalStore(subscribe, read, () => defaultPreferences);
}
