/** Class and state colours shared by the 3D seats and the illustrated view. */
import { brand } from '@/config/brand';
import type { CabinClass } from '@/contracts/common';

import type { DisplayStatus } from './seat-label';

const { colors } = brand;

export const classColour: Record<CabinClass, string> = {
  BIZ: colors.thread,
  POSH: colors.primary,
  STD: colors.success,
  LITE: colors.inkMuted,
};

/** Cushion fill, ink on it, and the colour of the seat shell. */
export function seatColours(classCode: CabinClass, status: DisplayStatus) {
  switch (status) {
    case 'selected':
      return { fill: colors.accent, ink: colors.onAccent, shell: colors.accent };
    case 'heldByMe':
      return { fill: colors.onAccent, ink: colors.accent, shell: colors.accent };
    case 'held':
      return { fill: colors.surfaceSunken, ink: colors.warning, shell: colors.warning };
    case 'booked':
      return { fill: colors.line, ink: colors.inkMuted, shell: colors.line };
    case 'blocked':
      return { fill: colors.surfaceSunken, ink: colors.inkMuted, shell: colors.line };
    default:
      return { fill: colors.surfaceRaised, ink: colors.ink, shell: classColour[classCode] };
  }
}
