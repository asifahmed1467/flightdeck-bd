/** Both dictionaries: server code and tests only. Client components use useI18n(). */
import type { Locale } from './config';
import { bn } from './dictionaries/bn';
import { en } from './dictionaries/en';
import type { Dictionary } from './dictionary';

const dictionaries: Record<Locale, Dictionary> = { en, bn };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}
