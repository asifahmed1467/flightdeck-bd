/** Pure parallax maths. Values are normalised to [-1, 1] (x right, y up). */

export interface ParallaxVector {
  x: number;
  y: number;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** Pointer position within a viewport -> [-1, 1]. */
export function pointerToParallax(
  clientX: number,
  clientY: number,
  width: number,
  height: number,
): ParallaxVector {
  if (width <= 0 || height <= 0) return { x: 0, y: 0 };
  return {
    x: clamp((clientX / width) * 2 - 1, -1, 1),
    y: clamp(1 - (clientY / height) * 2, -1, 1),
  };
}

/** Degrees of device tilt (from the first reading) that map to full deflection. */
export const GYRO_RANGE_DEG = 20;

/**
 * Device orientation -> [-1, 1], relative to how the phone was held when
 * tilt was enabled. gamma = left/right tilt, beta = front/back tilt.
 */
export function orientationToParallax(
  beta: number | null,
  gamma: number | null,
  baseline: { beta: number; gamma: number },
): ParallaxVector {
  if (beta === null || gamma === null) return { x: 0, y: 0 };
  return {
    x: clamp((gamma - baseline.gamma) / GYRO_RANGE_DEG, -1, 1),
    y: clamp((baseline.beta - beta) / GYRO_RANGE_DEG, -1, 1),
  };
}

/** Frame-rate independent exponential smoothing towards a target. */
export function damp(current: number, target: number, lambda: number, dtSeconds: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dtSeconds));
}
