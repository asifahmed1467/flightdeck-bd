import { brand } from '@/config/brand';

import type { Locale } from './config';
import { bn } from './dictionaries/bn';
import { en } from './dictionaries/en';

type Widen<T> = T extends string ? string : { readonly [K in keyof T]: Widen<T[K]> };

/** Shape of every dictionary; derived from the English reference. */
export type Dictionary = Widen<typeof en>;

const dictionaries: Record<Locale, Dictionary> = { en, bn };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}

/** The brand name for a locale (white-label, from src/config/brand.ts). */
export function brandName(locale: Locale): string {
  return brand.name[locale];
}

/** Fills `{name}` placeholders. Unknown placeholders are left visible so they are caught in review. */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = values[key];
    return value === undefined ? match : String(value);
  });
}
