/** Keeps the device's seat preferences and a signed-in user's profile in step. */
import { DEFAULT_PREFERENCES, ProfileResponseSchema, type ProfileResponse } from '@/contracts/profile';
import { api, type ApiResult } from '@/features/api/client';
import type { Locale } from '@/i18n/config';

import { readPreferences, savePreferences, type SeatPreferences } from './preferences';

type ServerSeat = ProfileResponse['preferences']['seat'];

/** The part of the preferences the profile stores; sun, view and cabin stay on the device. */
export const toServerSeat = (p: SeatPreferences): ServerSeat => ({
  position: p.position,
  zone: p.zone,
  quiet: p.quiet,
  extraLegroom: p.legroom,
});

const same = (a: ServerSeat, b: ServerSeat) =>
  a.position === b.position && a.zone === b.zone && a.quiet === b.quiet && a.extraLegroom === b.extraLegroom;

export function pushPreferences(prefs: SeatPreferences, locale: Locale): Promise<ApiResult<ProfileResponse>> {
  return api('/api/profile', ProfileResponseSchema, {
    locale,
    method: 'PATCH',
    body: { preferences: { seat: toServerSeat(prefs) } },
  });
}

/**
 * Takes the profile's preferences. An account that has never saved any receives the ones
 * already chosen on this device instead. Signed out or offline: the device copy is used.
 */
export async function pullPreferences(locale: Locale): Promise<ApiResult<ProfileResponse>> {
  const result = await api('/api/profile', ProfileResponseSchema, { locale });
  if (!result.ok) return result;
  const local = readPreferences();
  const { seat } = result.data.preferences;
  if (same(seat, DEFAULT_PREFERENCES.seat) && !same(toServerSeat(local), DEFAULT_PREFERENCES.seat)) {
    // A fresh browser holds the app's own default, which is not worth uploading.
    if (window.localStorage.getItem('nokshi.seatPrefs.v1')) {
      void pushPreferences(local, locale);
      return result;
    }
  }
  savePreferences({
    ...local,
    position: seat.position,
    zone: seat.zone,
    quiet: seat.quiet,
    legroom: seat.extraLegroom,
  });
  return result;
}
