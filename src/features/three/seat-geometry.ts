/** Original upholstered seat shapes, merged so a whole cabin costs a few draw calls. */
import type { BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type Part = [w: number, h: number, d: number, x: number, y: number, z: number, tilt?: number];

function merged(parts: Part[], segments: number): BufferGeometry {
  const boxes = parts.map(([w, h, d, x, y, z, tilt = 0]) => {
    const radius = Math.min(w, h, d) * 0.35;
    return new RoundedBoxGeometry(w, h, d, segments, radius).rotateX(tilt).translate(x, y, z);
  });
  const geometry = mergeGeometries(boxes);
  for (const box of boxes) box.dispose();
  return geometry;
}

/**
 * A full-size seat in metres, origin on the floor, facing -z.
 * `fabric` is upholstered, `trim` is moulded plastic, `cover` the stitched headrest cloth.
 */
export function passengerSeat(width: number, segments = 3) {
  const w = width;
  return {
    fabric: merged(
      [
        [w * 0.9, 0.14, 0.46, 0, 0.43, -0.01],
        [w * 0.9, 0.62, 0.12, 0, 0.8, 0.25, 0.12],
        [w * 0.62, 0.2, 0.11, 0, 1.08, 0.29, 0.12],
        [w * 0.14, 0.42, 0.09, -w * 0.38, 0.82, 0.22, 0.12],
        [w * 0.14, 0.42, 0.09, w * 0.38, 0.82, 0.22, 0.12],
      ],
      segments,
    ),
    trim: merged(
      [
        // Armrests, legs, the moulded back, and the stowed tray with its pocket.
        [0.05, 0.05, 0.42, -w / 2, 0.62, 0.02],
        [0.05, 0.05, 0.42, w / 2, 0.62, 0.02],
        [0.05, 0.36, 0.06, -w * 0.38, 0.18, 0.12],
        [0.05, 0.36, 0.06, w * 0.38, 0.18, 0.12],
        [w * 0.88, 0.62, 0.04, 0, 0.78, 0.32, 0.12],
        [w * 0.72, 0.24, 0.02, 0, 0.88, 0.355, 0.12],
        [w * 0.66, 0.1, 0.03, 0, 0.56, 0.32, 0.12],
      ],
      segments,
    ),
    cover: merged([[w * 0.5, 0.11, 0.015, 0, 1.11, 0.352, 0.12]], 1),
  };
}
