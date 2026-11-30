import { describe, expect, it } from 'vitest';

import { framePlane } from './framing';

describe('framePlane', () => {
  it('puts the aircraft in the left half of a wide screen', () => {
    const { x, scale } = framePlane(17, 11);
    expect(x).toBeLessThan(0);
    expect(scale).toBeGreaterThan(0.5);
  });

  it('centres it above the form on a portrait phone and shrinks it to fit', () => {
    const { x, y, scale } = framePlane(5, 11);
    expect(x).toBe(0);
    expect(y).toBeGreaterThan(0);
    expect(scale * 9).toBeLessThanOrEqual(5);
  });
});
