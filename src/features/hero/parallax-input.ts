/**
 * One shared, mutable parallax target in [-1, 1]. The pointer and (after a tap
 * granted it) the device orientation write it; the 2.5D poster and the 3D
 * camera read it. Not React state: it changes every frame.
 */
import { orientationToParallax, pointerToParallax, type ParallaxVector } from '@/features/three/parallax';

export type ParallaxTarget = ParallaxVector;

export function listenPointer(target: ParallaxTarget, onChange: () => void): () => void {
  const move = (event: PointerEvent) => {
    Object.assign(target, pointerToParallax(event.clientX, event.clientY, innerWidth, innerHeight));
    onChange();
  };
  addEventListener('pointermove', move, { passive: true });
  return () => {
    removeEventListener('pointermove', move);
  };
}

export function listenOrientation(target: ParallaxTarget, onChange: () => void): () => void {
  let baseline: { beta: number; gamma: number } | null = null;
  const tilt = ({ beta, gamma }: DeviceOrientationEvent) => {
    if (beta === null || gamma === null) return;
    baseline ??= { beta, gamma };
    Object.assign(target, orientationToParallax(beta, gamma, baseline));
    onChange();
  };
  addEventListener('deviceorientation', tilt);
  return () => {
    removeEventListener('deviceorientation', tilt);
  };
}

type OrientationPermission = { requestPermission?: () => Promise<'granted' | 'denied'> };

/** iOS asks the user; it must be called from a tap. Elsewhere there is nothing to ask. */
export async function requestTiltPermission(): Promise<boolean> {
  const api = (window as { DeviceOrientationEvent?: unknown }).DeviceOrientationEvent as
    OrientationPermission | undefined;
  if (!api) return false;
  if (!api.requestPermission) return true;
  try {
    return (await api.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/** Tilt is offered only on touch devices that report orientation. */
export function canTilt(): boolean {
  return 'DeviceOrientationEvent' in window && window.matchMedia('(pointer: coarse)').matches;
}
