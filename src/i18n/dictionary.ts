import { brand } from '@/config/brand';

import type { Locale } from './config';
import type { en } from './dictionaries/en';

type Widen<T> = T extends string ? string : { readonly [K in keyof T]: Widen<T[K]> };

/** Shape of every dictionary; derived from the English reference. */
export type Dictionary = Widen<typeof en>;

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
