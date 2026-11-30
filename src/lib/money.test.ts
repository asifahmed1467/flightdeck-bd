import { describe, expect, it } from 'vitest';

import { formatBDT, takaToPoisha } from './money';

describe('formatBDT', () => {
  it('formats whole taka with the ৳ sign and no decimals', () => {
    expect(formatBDT(499_900, 'en')).toBe('৳4,999');
    expect(formatBDT(0, 'en')).toBe('৳0');
    expect(formatBDT(100, 'en')).toBe('৳1');
  });

  it('uses lakh and crore grouping', () => {
    expect(formatBDT(12_500_000, 'en')).toBe('৳1,25,000');
    expect(formatBDT(1_234_567_800, 'en')).toBe('৳1,23,45,678');
    expect(formatBDT(99_900, 'en')).toBe('৳999');
    expect(formatBDT(100_000, 'en')).toBe('৳1,000');
  });

  it('shows poisha only when there are any', () => {
    expect(formatBDT(1_599_950, 'en')).toBe('৳15,999.50');
    expect(formatBDT(105, 'en')).toBe('৳1.05');
  });

  it('uses Bangla numerals for bn', () => {
    expect(formatBDT(12_500_000, 'bn')).toBe('৳১,২৫,০০০');
    expect(formatBDT(1_599_950, 'bn')).toBe('৳১৫,৯৯৯.৫০');
  });

  it('defaults to English numerals', () => {
    expect(formatBDT(899_900)).toBe('৳8,999');
  });

  it('puts the minus sign before ৳ for refunds and discounts', () => {
    expect(formatBDT(-50_000, 'en')).toBe('-৳500');
  });

  it('accepts bigint (Postgres bigint columns) beyond Number.MAX_SAFE_INTEGER', () => {
    expect(formatBDT(12_500_000n, 'en')).toBe('৳1,25,000');
    // 10^18 poisha = 10^16 taka (17 digits).
    expect(formatBDT(10n ** 18n, 'en')).toBe('৳10,00,00,00,00,00,00,000');
  });

  it('rejects non-integer or unsafe poisha amounts instead of rounding', () => {
    expect(() => formatBDT(4999.5, 'en')).toThrow(RangeError);
    expect(() => formatBDT(Number.NaN, 'en')).toThrow(RangeError);
    expect(() => formatBDT(2 ** 60, 'en')).toThrow(RangeError);
  });
});

describe('takaToPoisha', () => {
  it('converts whole taka to integer poisha', () => {
    expect(takaToPoisha(4999)).toBe(499_900);
  });

  it('rejects fractional taka (use poisha directly)', () => {
    expect(() => takaToPoisha(49.99)).toThrow(RangeError);
  });
});
