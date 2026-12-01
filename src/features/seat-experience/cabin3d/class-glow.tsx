'use client';

import { brand } from '@/config/brand';

import { rowSpan, type CabinGeometry } from './cabin-geometry';

/** Lights up one cabin: a gold wash over its floor and a frame of light around it. */
export function ClassGlow({ geometry, rows }: { geometry: CabinGeometry; rows: readonly number[] }) {
  const span = rowSpan(geometry, rows);
  if (!span) return null;
  const width = geometry.halfWidth * 2;
  const colour = brand.colors.thread;
  return (
    <group position={[0, 0, span.centre]}>
      <mesh position={[0, 0.6, 0]} raycast={() => null} renderOrder={20}>
        <boxGeometry args={[width, 1.15, span.length]} />
        <meshBasicMaterial color={colour} transparent opacity={0.16} depthWrite={false} toneMapped={false} />
      </mesh>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh position={[0, 1.18, (side * span.length) / 2]} raycast={() => null}>
            <boxGeometry args={[width, 0.05, 0.07]} />
            <meshBasicMaterial color={colour} toneMapped={false} />
          </mesh>
          <mesh position={[(side * width) / 2, 1.18, 0]} raycast={() => null}>
            <boxGeometry args={[0.07, 0.05, span.length]} />
            <meshBasicMaterial color={colour} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
