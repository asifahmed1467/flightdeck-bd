/**
 * Seat surfaces drawn on a canvas, matching the 2D grid: class colour +
 * pattern + shape icon, and a state icon when the seat is not simply free.
 */
import { CanvasTexture, SRGBColorSpace } from 'three';

import { brand } from '@/config/brand';
import type { CabinClass } from '@/contracts/common';

import type { DisplayStatus } from '../seat-label';
import { iconPaths } from '../seat-visuals';

const SIZE = 128;
const { colors } = brand;

const classColour: Record<CabinClass, string> = {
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

function pattern(context: CanvasRenderingContext2D, classCode: CabinClass) {
  context.save();
  context.globalAlpha = 0.45;
  context.fillStyle = context.strokeStyle = classColour[classCode];
  context.lineWidth = 7;
  if (classCode === 'BIZ') {
    for (let x = 12; x < SIZE; x += 28) {
      for (let y = 12; y < SIZE; y += 28) {
        context.beginPath();
        context.arc(x, y, 6, 0, Math.PI * 2);
        context.fill();
      }
    }
  } else if (classCode === 'POSH' || classCode === 'STD') {
    const slant = classCode === 'POSH' ? SIZE : 0;
    for (let at = -SIZE; at < SIZE * 2; at += 24) {
      context.beginPath();
      context.moveTo(0, at);
      context.lineTo(SIZE, at - slant);
      context.stroke();
    }
  }
  context.restore();
}

const cache = new Map<string, CanvasTexture>();

export function seatTexture(classCode: CabinClass, status: DisplayStatus): CanvasTexture {
  const key = `${classCode}:${status}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (context) {
    const { fill, ink, shell } = seatColours(classCode, status);
    context.fillStyle = fill;
    context.fillRect(0, 0, SIZE, SIZE);
    if (status === 'available') pattern(context, classCode);
    context.strokeStyle = shell;
    context.lineWidth = 14;
    context.strokeRect(7, 7, SIZE - 14, SIZE - 14);
    // The icon, on a clear patch so the pattern never hides it.
    context.fillStyle = fill;
    context.beginPath();
    context.arc(SIZE / 2, SIZE / 2, 40, 0, Math.PI * 2);
    context.fill();
    context.translate(SIZE / 2 - 36, SIZE / 2 - 36);
    context.scale(4.5, 4.5);
    context.strokeStyle = ink;
    context.lineWidth = 2;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.stroke(new Path2D(iconPaths[status === 'available' ? classCode : status]));
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  cache.set(key, texture);
  return texture;
}
