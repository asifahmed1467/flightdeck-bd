/**
 * The app icon: the logo mark on a full-bleed background. Plain inline styles and SVG,
 * because it is rendered to PNG by next/og.
 */
import { brand } from '@/config/brand';

import { MarkArt } from './mark';

export function BrandIcon({ size, safe = 0.86 }: { size: number; safe?: number }) {
  const art = Math.round(size * safe);
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: brand.colors.surface,
      }}
    >
      <MarkArt size={art} />
    </div>
  );
}
