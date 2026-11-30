/**
 * External store for device capabilities, read with useSyncExternalStore.
 * Detected once per page load; updated when the battery state resolves or
 * the reduced-motion preference changes.
 */

import { detectBatterySaver, detectCapabilities, REDUCED_MOTION_QUERY } from './detect';
import type { DeviceCapabilities } from './quality';

let snapshot: DeviceCapabilities | null = null;
const listeners = new Set<() => void>();
let wired = false;

function emit(next: DeviceCapabilities) {
  snapshot = next;
  for (const listener of listeners) listener();
}

function wire() {
  if (wired) return;
  wired = true;
  void detectBatterySaver().then((batterySaver) => {
    if (snapshot && batterySaver !== snapshot.batterySaver) emit({ ...snapshot, batterySaver });
  });
  window.matchMedia(REDUCED_MOTION_QUERY).addEventListener('change', (event) => {
    if (snapshot) emit({ ...snapshot, reducedMotion: event.matches });
  });
}

export function getCapabilities(): DeviceCapabilities {
  snapshot ??= detectCapabilities();
  return snapshot;
}

export function getServerCapabilities(): null {
  return null;
}

export function subscribeCapabilities(listener: () => void): () => void {
  listeners.add(listener);
  wire();
  return () => listeners.delete(listener);
}
