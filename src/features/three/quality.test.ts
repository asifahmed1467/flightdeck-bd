import { describe, expect, it } from 'vitest';

import { chooseTier, demoteTier, lowerTier, nextDpr, type DeviceCapabilities } from './quality';

const strong: DeviceCapabilities = {
  webgl: 2,
  softwareRenderer: false,
  deviceMemoryGb: 8,
  cpuCores: 8,
  maxTextureSize: 16384,
  reducedMotion: false,
  saveData: false,
  batterySaver: false,
};

describe('chooseTier', () => {
  it('gives high to a capable device', () => {
    expect(chooseTier(strong)).toEqual({ tier: 'high', reasons: [] });
  });

  it('does not penalise browsers that hide memory and cores (iPhone Safari)', () => {
    expect(chooseTier({ ...strong, deviceMemoryGb: null, cpuCores: null }).tier).toBe('high');
  });

  it.each<[Partial<DeviceCapabilities>, string]>([
    [{ webgl: 0 }, 'fallback'],
    [{ saveData: true }, 'fallback'],
    [{ reducedMotion: true }, 'low'],
    [{ batterySaver: true }, 'low'],
    [{ softwareRenderer: true }, 'low'],
    [{ deviceMemoryGb: 2 }, 'low'],
    [{ deviceMemoryGb: 4 }, 'medium'],
    [{ cpuCores: 2 }, 'low'],
    [{ cpuCores: 4 }, 'medium'],
    [{ webgl: 1 }, 'medium'],
    [{ maxTextureSize: 2048 }, 'medium'],
  ])('%o -> %s', (override, tier) => {
    expect(chooseTier({ ...strong, ...override }).tier).toBe(tier);
  });

  it('takes the lowest cap and lists every reason', () => {
    const decision = chooseTier({ ...strong, webgl: 1, deviceMemoryGb: 2, saveData: true });
    expect(decision.tier).toBe('fallback');
    expect(decision.reasons).toEqual(['save-data', 'memory<=2gb', 'webgl1']);
  });

  it('budget Android (4 GB, 8 cores, WebGL2) gets medium', () => {
    expect(chooseTier({ ...strong, deviceMemoryGb: 4 }).tier).toBe('medium');
  });
});

describe('tier helpers', () => {
  it('lowerTier picks the weaker tier', () => {
    expect(lowerTier('high', 'low')).toBe('low');
    expect(lowerTier('fallback', 'medium')).toBe('fallback');
  });

  it('demoteTier steps down and stops at fallback', () => {
    expect(demoteTier('high')).toBe('medium');
    expect(demoteTier('low')).toBe('fallback');
    expect(demoteTier('fallback')).toBe('fallback');
  });
});

describe('nextDpr', () => {
  const range = { min: 1, max: 2 };
  it('steps down when slow, up when fast, holds in between', () => {
    expect(nextDpr(2, 30, range)).toBe(1.75);
    expect(nextDpr(1.5, 60, range)).toBe(1.75);
    expect(nextDpr(1.5, 52, range)).toBe(1.5);
  });
  it('respects the range', () => {
    expect(nextDpr(1, 10, range)).toBe(1);
    expect(nextDpr(2, 60, range)).toBe(2);
    expect(nextDpr(1.1, 10, range)).toBe(1);
  });
});
