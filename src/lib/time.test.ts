import { describe, expect, it } from 'vitest';

import {
  DHAKA_TIME_ZONE,
  dhakaDateKey,
  dhakaDayStartUtc,
  dhakaParts,
  formatDhakaDate,
  formatDhakaDateTime,
  formatDhakaTime,
} from './time';

// 2026-11-30 08:05 UTC = 14:05 in Dhaka (UTC+6).
const departure = new Date('2026-11-30T08:05:00Z');
// 2026-11-30 19:30 UTC = 01:30 on 1 December in Dhaka.
const lateNight = new Date('2026-11-30T19:30:00Z');

describe('time (Asia/Dhaka)', () => {
  it('uses the Asia/Dhaka zone', () => {
    expect(DHAKA_TIME_ZONE).toBe('Asia/Dhaka');
  });

  it('formats 24-hour times in Dhaka, independent of the machine time zone', () => {
    expect(formatDhakaTime(departure, 'en')).toBe('14:05');
    expect(formatDhakaTime(lateNight, 'en')).toBe('01:30');
    expect(formatDhakaTime(departure, 'bn')).toBe('১৪:০৫');
  });

  it('accepts ISO strings and epoch milliseconds', () => {
    expect(formatDhakaTime('2026-11-30T08:05:00Z', 'en')).toBe('14:05');
    expect(formatDhakaTime(departure.getTime(), 'en')).toBe('14:05');
  });

  it('formats dates on the Dhaka calendar day', () => {
    expect(formatDhakaDate(departure, 'en')).toBe('Mon, 30 Nov 2026');
    expect(formatDhakaDate(lateNight, 'en')).toBe('Tue, 1 Dec 2026');
    const bn = formatDhakaDate(departure, 'bn');
    expect(bn).toContain('৩০');
    expect(bn).toContain('২০২৬');
    expect(bn).not.toMatch(/[0-9]/);
  });

  it('formats date and time together', () => {
    expect(formatDhakaDateTime(departure, 'en')).toBe('Mon, 30 Nov 2026, 14:05');
  });

  it('returns Dhaka calendar parts', () => {
    expect(dhakaParts(lateNight)).toEqual({
      year: 2026,
      month: 12,
      day: 1,
      hour: 1,
      minute: 30,
      weekday: 2,
    });
  });

  it('produces a Dhaka date key for calendars and grouping', () => {
    expect(dhakaDateKey(departure)).toBe('2026-11-30');
    expect(dhakaDateKey(lateNight)).toBe('2026-12-01');
  });

  it('converts a Dhaka calendar day to the UTC instant of its midnight', () => {
    expect(dhakaDayStartUtc('2026-12-01').toISOString()).toBe('2026-11-30T18:00:00.000Z');
    expect(() => dhakaDayStartUtc('2026-13-01')).toThrow(RangeError);
    expect(() => dhakaDayStartUtc('1 Dec')).toThrow(RangeError);
  });

  it('rejects invalid dates', () => {
    expect(() => formatDhakaTime('not a date', 'en')).toThrow(RangeError);
  });
});
