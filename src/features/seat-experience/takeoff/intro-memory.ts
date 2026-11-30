/** The cinematic intro plays once per flight in each browser session. */
const key = (flightId: string) => `nokshi.intro.${flightId}`;

/** For when storage is blocked: still only once per page load. */
const seenHere = new Set<string>();

export function introSeen(flightId: string): boolean {
  if (seenHere.has(flightId)) return true;
  try {
    return window.sessionStorage.getItem(key(flightId)) !== null;
  } catch {
    return false;
  }
}

export function markIntroSeen(flightId: string): void {
  seenHere.add(flightId);
  try {
    window.sessionStorage.setItem(key(flightId), '1');
  } catch {
    // Remembered in memory only.
  }
}
