import Link from 'next/link';

import { MarkArt } from '@/features/brand-art/mark';
import type { Locale } from '@/i18n/config';
import { brandName, format, type Dictionary } from '@/i18n/dictionary';

/** The logo mark and the configured name, the last word picked out; links home. */
export function BrandMark({ locale, t }: { locale: Locale; t: Dictionary }) {
  const name = brandName(locale);
  const split = name.lastIndexOf(' ');
  return (
    <Link
      href="/book"
      aria-label={format(t.common.homeLink, { brand: name })}
      className="flex min-h-11 items-center gap-2.5 rounded-control pr-2"
    >
      <span aria-hidden="true" className="flex drop-shadow-lg">
        <MarkArt size={38} />
      </span>
      <span className="text-title font-extrabold tracking-wide text-ink">
        {split > 0 ? (
          <>
            {name.slice(0, split)} <span className="text-thread">{name.slice(split + 1)}</span>
          </>
        ) : (
          name
        )}
      </span>
    </Link>
  );
}
