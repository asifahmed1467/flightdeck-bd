'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useRef } from 'react';

import { DEMOTE_FPS, nextDpr } from './quality';

const WARMUP_SECONDS = 2;
const SLOW_WINDOWS_BEFORE_DEMOTE = 3;

/**
 * Measures the frame rate once a second and nudges the pixel ratio within
 * the tier's range. If the frame rate stays below DEMOTE_FPS at the minimum
 * pixel ratio for 3 seconds, calls onSlow (the provider drops one tier).
 */
export function AdaptiveDpr({ min, max, onSlow }: { min: number; max: number; onSlow: () => void }) {
  const setDpr = useThree((state) => state.setDpr);
  const stats = useRef({ elapsed: 0, frames: 0, window: 0, dpr: max, slow: 0, done: false });

  useFrame((_state, delta) => {
    const s = stats.current;
    if (s.done) return;
    s.elapsed += delta;
    if (s.elapsed < WARMUP_SECONDS) return;
    s.frames += 1;
    s.window += delta;
    if (s.window < 1) return;

    const fps = s.frames / s.window;
    s.frames = 0;
    s.window = 0;

    const next = nextDpr(s.dpr, fps, { min, max });
    if (next !== s.dpr) {
      s.dpr = next;
      setDpr(next);
    }
    s.slow = s.dpr <= min && fps < DEMOTE_FPS ? s.slow + 1 : 0;
    if (s.slow >= SLOW_WINDOWS_BEFORE_DEMOTE) {
      s.done = true;
      onSlow();
    }
  });

  return null;
}
