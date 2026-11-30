import { describe, expect, it } from 'vitest';

import { isActivePath, navItems } from './nav-items';

describe('navItems', () => {
  it('has the five tabs in order', () => {
    expect(navItems.map((item) => item.key)).toEqual(['book', 'trips', 'fleet', 'routes', 'profile']);
  });
});

describe('isActivePath', () => {
  it.each([
    ['/book', '/book', true],
    ['/book/results', '/book', true],
    ['/bookings', '/book', false],
    ['/', '/book', false],
    [null, '/book', false],
  ])('%s vs %s -> %s', (pathname, href, expected) => {
    expect(isActivePath(pathname, href)).toBe(expected);
  });
});
