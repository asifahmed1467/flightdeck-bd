import { describe, expect, it } from 'vitest';

import { ISSUE_KEYS } from '@/contracts/issues';
import { bn } from '@/i18n/dictionaries/bn';
import { en } from '@/i18n/dictionaries/en';

import { checkForm, emptyValues, fieldErrors } from './validate';

describe('auth validation', () => {
  it('has a message in both languages for every auth issue key', () => {
    for (const key of ISSUE_KEYS.filter((k) => k.startsWith('auth.'))) {
      expect(en.auth.validation, key).toHaveProperty([key]);
      expect(bn.auth.validation, key).toHaveProperty([key]);
    }
  });

  it('reports one key per empty required field', () => {
    expect(checkForm('signup', emptyValues, 'en')).toEqual({
      ok: false,
      errors: {
        email: 'auth.email.required',
        password: 'auth.password.required',
        nameEn: 'auth.name.required',
      },
    });
  });

  it('leaves blank optional fields out of the request', () => {
    const values = { ...emptyValues, nameEn: 'Rina', email: 'r@example.com', password: 'long-enough' };
    const checked = checkForm('signup', { ...values, nameBn: '  ', phone: '' }, 'bn');
    expect(checked).toEqual({
      ok: true,
      body: { nameEn: 'Rina', email: 'r@example.com', password: 'long-enough', locale: 'bn' },
    });
  });

  it('accepts a phone number typed in Bangla numerals', () => {
    const values = {
      ...emptyValues,
      nameEn: 'Rina',
      email: 'r@example.com',
      password: 'long-enough',
      phone: '০১৭১২-৩৪৫৬৭৮',
    };
    const checked = checkForm('signup', values, 'bn');
    expect(checked.ok && checked.body).toHaveProperty('phone', '01712-345678');
  });

  it('does not reveal password rules at login', () => {
    const checked = checkForm('login', { ...emptyValues, email: 'r@example.com', password: 'x' }, 'en');
    expect(checked.ok).toBe(true);
  });

  it('maps server issues to fields and ignores unknown paths', () => {
    expect(
      fieldErrors('login', [
        { path: 'email', code: 'custom', rule: 'auth.email.invalid' },
        { path: 'password', code: 'too_big' },
        { path: 'other', code: 'custom' },
      ]),
    ).toEqual({ email: 'auth.email.invalid', password: 'invalid' });
  });
});
