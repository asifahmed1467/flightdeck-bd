import Link from 'next/link';

import type { Locale } from '@/i18n/config';
import { brandName, format, type Dictionary } from '@/i18n/dictionary';

/** Original stitched mark plus the configured brand name; links home. */
export function BrandMark({ locale, t }: { locale: Locale; t: Dictionary }) {
  const name = brandName(locale);
  return (
    <Link
      href="/book"
      aria-label={format(t.common.homeLink, { brand: name })}
      className="flex min-h-11 items-center gap-2 rounded-control pr-2"
    >
      <svg viewBox="0 0 32 32" width={32} height={32} aria-hidden="true" focusable="false">
        <rect x={1} y={1} width={30} height={30} rx={9} className="fill-primary" />
        <path
          d="M16 6c4 4 4 8 0 10-4-2-4-6 0-10Z M16 26c4-4 4-8 0-10-4 2-4 6 0 10Z M6 16c4-4 8-4 10 0-2 4-6 4-10 0Z M26 16c-4-4-8-4-10 0 2 4 6 4 10 0Z"
          fill="none"
          strokeWidth={1.5}
          strokeDasharray="3 2"
          strokeLinecap="round"
          className="stroke-thread"
        />
        <circle cx={16} cy={16} r={1.8} className="fill-accent" />
      </svg>
      <span className="text-title font-semibold text-primary">{name}</span>
    </Link>
  );
}
