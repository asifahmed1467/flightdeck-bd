import type { User } from '@/contracts/auth';
import type { Locale } from '@/i18n/config';

/** The Bangla spelling in Bangla, when the passenger gave one. */
export function displayName(user: Pick<User, 'nameEn' | 'nameBn'>, locale: Locale): string {
  return (locale === 'bn' ? user.nameBn : null) ?? user.nameEn;
}
