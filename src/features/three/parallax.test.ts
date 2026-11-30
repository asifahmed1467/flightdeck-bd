import { describe, expect, it } from 'vitest';

import { damp, GYRO_RANGE_DEG, orientationToParallax, pointerToParallax } from './parallax';

describe('pointerToParallax', () => {
  it('maps the viewport to [-1, 1] with y up', () => {
    expect(pointerToParallax(0, 0, 400, 800)).toEqual({ x: -1, y: 1 });
    expect(pointerToParallax(200, 400, 400, 800)).toEqual({ x: 0, y: 0 });
    expect(pointerToParallax(400, 800, 400, 800)).toEqual({ x: 1, y: -1 });
  });
  it('clamps and survives a zero-size viewport', () => {
    expect(pointerToParallax(900, -50, 400, 800)).toEqual({ x: 1, y: 1 });
    expect(pointerToParallax(10, 10, 0, 0)).toEqual({ x: 0, y: 0 });
  });
});

describe('orientationToParallax', () => {
  const baseline = { beta: 45, gamma: 0 };
  it('is zero at the baseline and clamps at the range', () => {
    expect(orientationToParallax(45, 0, baseline)).toEqual({ x: 0, y: 0 });
    expect(orientationToParallax(45, GYRO_RANGE_DEG * 3, baseline).x).toBe(1);
    expect(orientationToParallax(45 + GYRO_RANGE_DEG, 0, baseline).y).toBe(-1);
  });
  it('returns zero without sensor data', () => {
    expect(orientationToParallax(null, null, baseline)).toEqual({ x: 0, y: 0 });
  });
});

describe('damp', () => {
  it('moves towards the target without overshooting', () => {
    const v = damp(0, 1, 5, 1 / 60);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(1);
    expect(damp(0, 1, 5, 100)).toBeCloseTo(1);
  });
});
