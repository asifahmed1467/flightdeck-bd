import { http } from 'msw';

import {
  DEFAULT_PREFERENCES,
  MAX_SAVED_PASSENGERS,
  ProfileResponseSchema,
  SavedPassengerInputSchema,
  SavedPassengerSchema,
  SavedPassengersResponseSchema,
  UpdateProfileRequestSchema,
} from '@/contracts/profile';
import type { z } from 'zod';

import { persist, state, type MockUser } from '../db';
import { json, mock, MockError, noContent, readBody, requireUser } from '../http';

const preferencesOf = (userId: string) => state.preferences[userId] ?? DEFAULT_PREFERENCES;

const profileOf = ({ user }: MockUser) => ({ user, preferences: preferencesOf(user.id) });

const mask = (document: z.output<typeof SavedPassengerInputSchema>['document']) =>
  document ? `${document.type} ••••${document.number.slice(-4)}` : null;

export const profileHandlers = [
  http.get(
    '*/api/profile',
    mock(() => json(ProfileResponseSchema, profileOf(requireUser()))),
  ),
  http.patch(
    '*/api/profile',
    mock(async ({ request }) => {
      const account = requireUser();
      const { preferences, nameEn, nameBn, phone, locale } = await readBody(
        request,
        UpdateProfileRequestSchema,
      );
      const { user } = account;
      account.user = {
        ...user,
        nameEn: nameEn ?? user.nameEn,
        nameBn: nameBn === undefined ? user.nameBn : nameBn,
        phone: phone === undefined ? user.phone : phone,
        locale: locale ?? user.locale,
      };
      if (preferences) {
        const current = preferencesOf(user.id);
        state.preferences[user.id] = {
          seat: preferences.seat ?? current.seat,
          banglaNumerals: preferences.banglaNumerals ?? current.banglaNumerals,
        };
      }
      persist();
      return json(ProfileResponseSchema, profileOf(account));
    }),
  ),
  http.get(
    '*/api/profile/passengers',
    mock(() => {
      const { user } = requireUser();
      return json(SavedPassengersResponseSchema, {
        passengers: state.savedPassengers.filter((p) => p.userId === user.id),
      });
    }),
  ),
  http.post(
    '*/api/profile/passengers',
    mock(async ({ request }) => {
      const { user } = requireUser();
      const { document, dob, ...input } = await readBody(request, SavedPassengerInputSchema);
      const mine = state.savedPassengers.filter((p) => p.userId === user.id);
      if (mine.length >= MAX_SAVED_PASSENGERS) throw new MockError('INVALID_STATE', { reason: 'LIMIT' });
      const saved = {
        ...input,
        id: crypto.randomUUID(),
        userId: user.id,
        dob: dob ?? null,
        documentMasked: mask(document),
      };
      state.savedPassengers.push(saved);
      persist();
      return json(SavedPassengerSchema, saved, 201);
    }),
  ),
  http.put(
    '*/api/profile/passengers/:id',
    mock(async ({ request, params }) => {
      const { user } = requireUser();
      const { document, dob, ...input } = await readBody(request, SavedPassengerInputSchema);
      const saved = state.savedPassengers.find((p) => p.id === params['id'] && p.userId === user.id);
      if (!saved) throw new MockError('NOT_FOUND');
      Object.assign(saved, input, {
        dob: dob ?? null,
        documentMasked: document === undefined ? saved.documentMasked : mask(document),
      });
      persist();
      return json(SavedPassengerSchema, saved);
    }),
  ),
  http.delete(
    '*/api/profile/passengers/:id',
    mock(({ params }) => {
      const { user } = requireUser();
      state.savedPassengers = state.savedPassengers.filter(
        (p) => p.id !== params['id'] || p.userId !== user.id,
      );
      persist();
      return noContent();
    }),
  ),
];
