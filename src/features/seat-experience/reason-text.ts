/** Turns a Seat Score reason (key + params) into a sentence in the reader's language. */
import type { SeatScoreReason } from '@/contracts/seat-score';
import type { Locale } from '@/i18n/config';
import { format, type Dictionary } from '@/i18n/dictionary';
import { localDigits } from '@/i18n/digits';

type Words = Dictionary['seats']['reasons'];

const word = (table: Readonly<Record<string, string>>, value: unknown) =>
  typeof value === 'string' ? (table[value] ?? '') : '';

export function reasonText(reason: SeatScoreReason, words: Words, locale: Locale): string {
  const { params, key } = reason;
  const values = {
    side: word(words.sides, params['side']),
    sunSide: word(words.sides, params['sunSide']),
    period: word(words.periods, params['period']),
    season: word(words.seasons, params['season']),
    phase: word(words.phases, params['phase']),
    landmark: reason.landmark?.[locale] ?? '',
  };

  if (reason.factor === 'noise') {
    const zone = word(words.zones, params['zone']);
    return zone || words.text[key];
  }
  const text = format(words.text[key], values);
  const pitch = params['pitchInches'];
  if (reason.factor !== 'legroom' || pitch === undefined) return text;
  return `${text} · ${format(words.pitch, { inches: localDigits(pitch, locale) })}`;
}
