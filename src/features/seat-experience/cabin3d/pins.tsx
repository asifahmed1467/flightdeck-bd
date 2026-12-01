'use client';

/**
 * Keeps ordinary HTML elements pinned over places in the 3D cabin. The elements belong to the
 * page; each frame this only moves them to where their place appears on screen.
 */
import { useFrame } from '@react-three/fiber';
import { useMemo, type RefObject } from 'react';
import { Vector3 } from 'three';

import { rowSpan, type CabinGeometry } from './cabin-geometry';

export type Pin = { key: string } & ({ rows: readonly number[] } | { seatNo: string });

/** The page's elements, by pin key. */
export type PinNodes = RefObject<Map<string, HTMLElement>>;

export function Pins({
  geometry,
  pins,
  nodes,
}: {
  geometry: CabinGeometry;
  pins: readonly Pin[];
  nodes: PinNodes;
}) {
  const point = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    camera.updateMatrixWorld();
    let side = 1;
    for (const pin of pins) {
      const node = nodes.current.get(pin.key);
      if ('rows' in pin) {
        const span = rowSpan(geometry, pin.rows);
        if (!span) continue;
        // Alternate sides, so neighbouring cabins never overlap.
        point.set(side * (geometry.halfWidth + 2.2), 1.6, span.centre);
        side = -side;
      } else {
        const seat = geometry.seats.get(pin.seatNo);
        if (!seat) continue;
        point.set(seat.x, 1.9, seat.z);
      }
      if (!node) continue;
      point.project(camera);
      // Held inside the view, so a card at the edge stays readable.
      const half = node.offsetWidth / 2 + 4;
      const x = Math.min(size.width - half, Math.max(half, ((point.x + 1) / 2) * size.width));
      const y = Math.min(size.height - 8, Math.max(node.offsetHeight, ((1 - point.y) / 2) * size.height));
      node.style.transform = `translate(${String(Math.round(x))}px, ${String(Math.round(y))}px) translate(-50%, -100%)`;
      node.style.visibility = point.z < 1 ? 'visible' : 'hidden';
    }
  });
  return null;
}
