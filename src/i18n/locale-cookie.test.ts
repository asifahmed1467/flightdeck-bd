import { describe, expect, it } from 'vitest';

import { localeCookieString, parseLocaleCookie } from './locale-cookie';

describe('locale cookie', () => {
  it('uses the NEXT_LOCALE name the API layer also reads', () => {
    expect(localeCookieString('bn')).toMatch(/^NEXT_LOCALE=bn; path=\/; max-age=\d+; samesite=lax$/);
  });

  it('round-trips and ignores unknown values', () => {
    expect(parseLocaleCookie('a=1; NEXT_LOCALE=bn; b=2')).toBe('bn');
    expect(parseLocaleCookie('NEXT_LOCALE=fr')).toBeNull();
    expect(parseLocaleCookie('')).toBeNull();
  });
});
