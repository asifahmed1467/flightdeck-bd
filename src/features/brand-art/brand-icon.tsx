/**
 * The original app icon, drawn from brand.ts: a sun-red centre in a stitched kantha lotus.
 * Plain inline styles and SVG, because it is rendered to PNG by next/og.
 */
import { brand } from '@/config/brand';

const PETALS = [0, 45, 90, 135, 180, 225, 270, 315];

export function BrandIcon({ size, safe = 0.86 }: { size: number; safe?: number }) {
  const { colors } = brand;
  const art = Math.round(size * safe);
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: colors.primary,
      }}
    >
      <svg width={art} height={art} viewBox="0 0 100 100">
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke={colors.thread}
          strokeWidth="3"
          strokeDasharray="8 6"
          strokeLinecap="round"
        />
        {PETALS.map((angle) => (
          <path
            key={angle}
            d="M50 14C60 24 60 36 50 44C40 36 40 24 50 14Z"
            fill={angle % 90 === 0 ? colors.onPrimary : colors.thread}
            transform={`rotate(${angle} 50 50)`}
          />
        ))}
        <circle cx="50" cy="50" r="11" fill={colors.accent} />
      </svg>
    </div>
  );
}
