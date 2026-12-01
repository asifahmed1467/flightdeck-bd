/**
 * The original logo mark, drawn from brand.ts: an airliner climbing out over a sunrise arc.
 * Plain SVG attributes only, so next/og can render it to PNG as well as the browser.
 */
import { brand } from '@/config/brand';

/** A jet seen from above, nose up, centred on 0,0 in a 24-unit box. */
export const JET_PATH =
  'M0 -12C1.4 -12 2 -10 2 -8V-3.2L11.5 2.6V5.2L2 2.4V7.4L5 9.8V11.8L0 10.4L-5 11.8V9.8L-2 7.4V2.4L-11.5 5.2V2.6L-2 -3.2V-8C-2 -10 -1.4 -12 0 -12Z';

export function MarkArt({ size, tile = true }: { size: number; tile?: boolean }) {
  const { colors } = brand;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64">
      <defs>
        <linearGradient id="mark-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={colors.primary} />
          <stop offset="0.6" stopColor={colors.line} />
          <stop offset="1" stopColor={colors.surfaceRaised} />
        </linearGradient>
        <linearGradient id="mark-sun" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor={colors.accent} />
          <stop offset="1" stopColor={colors.thread} />
        </linearGradient>
      </defs>
      {tile ? <rect width="64" height="64" rx="17" fill="url(#mark-sky)" /> : null}
      {/* The climb: a tapering sunrise arc that ends at the aircraft. */}
      <path d="M7 52C22 55 36 47 43 32C37 41 24 48 7 52Z" fill="url(#mark-sun)" />
      <path d="M12 43C21 42 28 38 33 31C26 35 20 39 12 43Z" fill={colors.thread} fillOpacity="0.75" />
      <g transform="translate(40 24) rotate(45) scale(1.45)">
        <path d={JET_PATH} fill={colors.ink} />
      </g>
    </svg>
  );
}
