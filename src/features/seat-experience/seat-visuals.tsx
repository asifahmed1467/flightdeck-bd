/**
 * How a seat looks. Class = colour + pattern + shape icon; state = icon +
 * border style (and dimming), so nothing depends on colour alone.
 */
import type { CSSProperties } from 'react';

import type { CabinClass } from '@/contracts/common';

import type { DisplayStatus } from './seat-label';

const tint = (token: string) => `color-mix(in srgb, var(--brand-${token}) 24%, transparent)`;

export const classStyles: Record<CabinClass, { border: string; pattern: CSSProperties }> = {
  BIZ: {
    border: 'border-thread',
    pattern: {
      backgroundImage: `radial-gradient(${tint('thread')} 2px, transparent 2.5px)`,
      backgroundSize: '8px 8px',
    },
  },
  POSH: {
    border: 'border-primary',
    pattern: {
      backgroundImage: `repeating-linear-gradient(45deg, ${tint('primary')} 0 3px, transparent 3px 8px)`,
    },
  },
  STD: {
    border: 'border-success',
    pattern: {
      backgroundImage: `repeating-linear-gradient(0deg, ${tint('success')} 0 2px, transparent 2px 7px)`,
    },
  },
  LITE: { border: 'border-ink-muted', pattern: {} },
};

export const statusStyles: Record<DisplayStatus, string> = {
  available: 'bg-surface-raised text-ink hover:bg-surface-sunken',
  selected: 'border-[3px]! border-ink! bg-primary text-on-primary',
  heldByMe: 'border-4! border-double bg-surface-raised text-ink',
  held: 'border-dashed border-warning! bg-surface-sunken text-ink-muted motion-safe:animate-pulse',
  booked: 'border-transparent! bg-line text-ink',
  blocked: 'border-dotted bg-surface-sunken text-ink-muted',
};

/** 16x16 stroke paths, shared with the 3D seat textures. */
export const iconPaths: Record<CabinClass | Exclude<DisplayStatus, 'available'>, string> = {
  BIZ: 'M8 2l1.8 3.8 4.2.5-3.1 2.9.8 4.1L8 11.2 4.3 13.3l.8-4.1L2 6.3l4.2-.5Z',
  POSH: 'M8 2l6 6-6 6-6-6Z',
  STD: 'M8 3a5 5 0 1 1 0 10a5 5 0 0 1 0-10Z',
  LITE: 'M8 3l5.5 10h-11Z',
  selected: 'M3 8.5l3.2 3.2L13 4.5',
  heldByMe: 'M4 14V3h8l-2 3 2 3H4',
  held: 'M8 2.5a5.5 5.5 0 1 1 0 11a5.5 5.5 0 0 1 0-11ZM8 5v3.5l2.5 1.5',
  booked: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
  blocked: 'M3 8h10',
};

/** Available seats show their class shape; any other state shows the state icon. */
export function SeatIcon({ classCode, status }: { classCode: CabinClass; status: DisplayStatus }) {
  const icon = status === 'available' ? classCode : status;
  return (
    <svg
      viewBox="0 0 16 16"
      width={14}
      height={14}
      aria-hidden="true"
      focusable="false"
      data-icon={icon}
      fill="none"
      stroke="currentColor"
      strokeWidth={status === 'available' ? 1.5 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={iconPaths[icon]} />
    </svg>
  );
}
