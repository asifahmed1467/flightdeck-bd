import type { ApiFailure } from '@/features/api/client';
import type { Dictionary } from '@/i18n/dictionary';

/** One plain sentence for a failed checkout action. */
export function problemText(failure: ApiFailure, t: Dictionary): string {
  const copy = t.checkout.problems;
  if (failure.kind === 'offline') return copy.offline;
  if (failure.kind === 'unavailable') return copy.unavailable;
  switch (failure.code) {
    case 'SEAT_TAKEN':
      return copy.seatTaken;
    case 'RATE_LIMITED':
      return copy.rateLimited;
    case 'UPSTREAM_UNAVAILABLE':
      return copy.unavailable;
    case 'INVALID_STATE':
      return copy.invalidState;
    case 'HOLD_EXPIRED':
      return t.checkout.expired.body;
    case 'UNAUTHORIZED':
      return t.checkout.signedOut.body;
    default:
      return copy.generic;
  }
}
