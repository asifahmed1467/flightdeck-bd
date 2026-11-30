import { describe, expect, it } from 'vitest';

import { skyPalettes, skyPhaseAt, skyPhases } from './sky';

// Dhaka is UTC+6 all year (no DST).
describe('skyPhaseAt (Asia/Dhaka local time)', () => {
  it.each([
    ['2026-11-30T22:59:00Z', 'night'], // 04:59 Dhaka
    ['2026-11-30T23:00:00Z', 'dawn'], // 05:00
    ['2026-12-01T00:30:00Z', 'dawn'], // 06:30
    ['2026-12-01T01:00:00Z', 'noon'], // 07:00
    ['2026-12-01T06:00:00Z', 'noon'], // 12:00
    ['2026-12-01T10:29:00Z', 'noon'], // 16:29
    ['2026-12-01T10:30:00Z', 'sunset'], // 16:30
    ['2026-12-01T12:29:00Z', 'sunset'], // 18:29
    ['2026-12-01T12:30:00Z', 'night'], // 18:30
    ['2026-12-01T18:00:00Z', 'night'], // 00:00
  ])('%s -> %s', (iso, phase) => {
    expect(skyPhaseAt(iso)).toBe(phase);
  });

  it('uses Dhaka time, not the machine time zone', () => {
    // 09:00 UTC is 15:00 in Dhaka (noon phase) but would be night in UTC-10.
    expect(skyPhaseAt(new Date('2026-06-15T09:00:00Z'))).toBe('noon');
  });
});

describe('skyPalettes', () => {
  it('defines a palette with valid colours for every phase', () => {
    for (const phase of skyPhases) {
      const palette = skyPalettes[phase];
      for (const [key, value] of Object.entries(palette)) {
        if (typeof value === 'string') expect(value, `${phase}.${key}`).toMatch(/^#[0-9a-f]{6}$/);
      }
      expect(palette.sunElevation).toBeGreaterThan(0);
    }
  });

  it('shows stars only at night', () => {
    expect(skyPhases.filter((phase) => skyPalettes[phase].stars)).toEqual(['night']);
  });
});
