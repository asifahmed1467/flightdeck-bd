/**
 * Profile, preferences and saved passengers. Requires login.
 *
 * GET    /api/profile                  -> ProfileResponse
 * PATCH  /api/profile                  UpdateProfileRequest -> ProfileResponse
 *        (also sets the locale and numerals cookies when those fields are sent)
 * GET    /api/profile/passengers       -> SavedPassengersResponse
 * POST   /api/profile/passengers       SavedPassengerInput -> 201 SavedPassenger
 *        | INVALID_STATE (details.reason "LIMIT")
 * PUT    /api/profile/passengers/:id   SavedPassengerInput -> SavedPassenger | NOT_FOUND
 *        document omitted = keep the stored one; null = remove it
 * DELETE /api/profile/passengers/:id   -> 204 (idempotent)
 */
import { z } from 'zod';

import { SignupRequestSchema, UserSchema } from './auth';
import { PassengerInputSchema, PassengerTypeSchema } from './booking';
import { DateKeySchema, IdSchema, LocaleSchema } from './common';

export const MAX_SAVED_PASSENGERS = 20;

/** "bn" = Bangla digits, "latn" = Western digits. Readable by the server and the browser. */
export const NUMERALS_COOKIE = 'nk_numerals';

export const SeatPreferencesSchema = z.object({
  position: z.enum(['window', 'aisle', 'any']),
  zone: z.enum(['front', 'middle', 'rear', 'any']),
  quiet: z.boolean(),
  extraLegroom: z.boolean(),
});
export type SeatPreferences = z.infer<typeof SeatPreferencesSchema>;

export const PreferencesSchema = z.object({
  seat: SeatPreferencesSchema,
  /** Show numbers in Bangla digits. */
  banglaNumerals: z.boolean(),
});
export type Preferences = z.infer<typeof PreferencesSchema>;

export const DEFAULT_PREFERENCES: Preferences = {
  seat: { position: 'any', zone: 'any', quiet: false, extraLegroom: false },
  banglaNumerals: false,
};

export const ProfileResponseSchema = z.object({ user: UserSchema, preferences: PreferencesSchema });
export type ProfileResponse = z.infer<typeof ProfileResponseSchema>;

const signup = SignupRequestSchema.shape;

export const UpdateProfileRequestSchema = z.object({
  nameEn: signup.nameEn.optional(),
  nameBn: signup.nameBn.unwrap().nullable().optional(),
  phone: signup.phone.unwrap().nullable().optional(),
  locale: LocaleSchema.optional(),
  preferences: PreferencesSchema.partial().optional(),
});
export type UpdateProfileRequest = z.input<typeof UpdateProfileRequestSchema>;

const passenger = PassengerInputSchema.shape;

export const SavedPassengerInputSchema = z
  .object({
    type: passenger.type,
    fullName: passenger.fullName,
    dob: passenger.dob,
    document: passenger.document.unwrap().nullable().optional(),
  })
  .refine((p) => p.type === 'ADT' || p.dob !== undefined, { path: ['dob'], error: 'passenger.dob.invalid' });
export type SavedPassengerInput = z.input<typeof SavedPassengerInputSchema>;

export const SavedPassengerSchema = z.object({
  id: IdSchema,
  type: PassengerTypeSchema,
  fullName: z.string(),
  dob: DateKeySchema.nullable(),
  /** Masked, e.g. "NID ••••4321". The full number is never returned. */
  documentMasked: z.string().nullable(),
});
export type SavedPassenger = z.infer<typeof SavedPassengerSchema>;

export const SavedPassengersResponseSchema = z.object({ passengers: z.array(SavedPassengerSchema) });
export type SavedPassengersResponse = z.infer<typeof SavedPassengersResponseSchema>;
