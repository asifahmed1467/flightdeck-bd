/**
 * Where the aircraft sits so the form never covers it: upper part of portrait
 * screens (the form is a sheet below), left half on wide screens.
 */
export interface Framing {
  x: number;
  y: number;
  scale: number;
}

/** Approximate on-screen width of the posed aircraft in scene units. */
const PLANE_WIDTH = 9;

export function framePlane(viewWidth: number, viewHeight: number): Framing {
  if (viewWidth >= viewHeight) {
    return {
      x: -viewWidth * 0.22,
      y: 0,
      scale: Math.min(1.15, (viewWidth * 0.48) / PLANE_WIDTH),
    };
  }
  return { x: 0, y: viewHeight * 0.28, scale: Math.min(1, (viewWidth * 0.96) / PLANE_WIDTH) };
}
