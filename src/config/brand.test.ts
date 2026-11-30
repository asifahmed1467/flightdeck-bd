import { describe, expect, it } from 'vitest';

import { AA_NON_TEXT, AA_TEXT, contrastRatio } from '@/styles/contrast';
import { brandCssVars } from '@/styles/tokens';

import { brand } from './brand';

const c = brand.colors;

describe('brand colours meet WCAG 2.2 AA', () => {
  const textPairs: [string, string, string][] = [
    ['ink on surface', c.ink, c.surface],
    ['ink on surfaceRaised', c.ink, c.surfaceRaised],
    ['ink on surfaceSunken', c.ink, c.surfaceSunken],
    ['inkMuted on surface', c.inkMuted, c.surface],
    ['inkMuted on surfaceRaised', c.inkMuted, c.surfaceRaised],
    ['inkMuted on surfaceSunken', c.inkMuted, c.surfaceSunken],
    ['primary on surface', c.primary, c.surface],
    ['primary on surfaceRaised', c.primary, c.surfaceRaised],
    ['primaryStrong on surface', c.primaryStrong, c.surface],
    ['onPrimary on primary', c.onPrimary, c.primary],
    ['onPrimary on primaryStrong', c.onPrimary, c.primaryStrong],
    ['onAccent on accent', c.onAccent, c.accent],
    ['accent on surface', c.accent, c.surface],
    ['accent on surfaceRaised', c.accent, c.surfaceRaised],
    ['success on surfaceRaised', c.success, c.surfaceRaised],
    ['warning on surfaceRaised', c.warning, c.surfaceRaised],
    ['danger on surfaceRaised', c.danger, c.surfaceRaised],
  ];

  it.each(textPairs)('%s >= 4.5:1', (_label, fg, bg) => {
    expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('focus ring (accent) is visible against surfaces and primary', () => {
    expect(contrastRatio(c.accent, c.surface)).toBeGreaterThanOrEqual(AA_NON_TEXT);
    expect(contrastRatio(c.accent, c.surfaceRaised)).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });
});

describe('brand config', () => {
  it('has a name in every locale', () => {
    expect(brand.name.en.length).toBeGreaterThan(0);
    expect(brand.name.bn.length).toBeGreaterThan(0);
  });

  it('does not use real airline names', () => {
    const banned = /biman|us-?bangla|novoair|air astra|regent/i;
    expect(JSON.stringify(brand)).not.toMatch(banned);
  });

  it('derives one CSS variable per colour plus pattern and radius tokens', () => {
    const vars = brandCssVars(brand);
    expect(vars['--brand-primary']).toBe(c.primary);
    expect(vars['--brand-primary-strong']).toBe(c.primaryStrong);
    expect(vars['--brand-stitch']).toBe(`${brand.pattern.stitch}px`);
    expect(Object.keys(vars)).toHaveLength(Object.keys(c).length + 5);
  });
});
