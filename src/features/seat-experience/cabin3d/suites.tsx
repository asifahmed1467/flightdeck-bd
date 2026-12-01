'use client';

import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import { Object3D, type Group, type InstancedMesh } from 'three';

import { brand } from '@/config/brand';
import type { Seat } from '@/contracts/seat-map';

import { INTRO, SEAT_WIDTH, type CabinGeometry } from './cabin-geometry';
import type { Clock } from './seats-3d';

/** Pieces of one suite around its seat: [width, height, depth, x (towards the aisle), y, z]. */
const PARTS = [
  // Wall behind, privacy screen on the aisle side, and the side table.
  { size: [SEAT_WIDTH + 0.08, 0.78, 0.05], at: [0, 0.39, 0.4], colour: brand.suite.wood },
  { size: [0.045, 0.62, 0.52], at: [0.285, 0.31, 0.16], colour: brand.suite.woodDark },
  { size: [0.12, 0.04, 0.2], at: [-0.2, 0.46, -0.34], colour: brand.suite.leather },
  // A lamp on the table.
  { size: [0.07, 0.09, 0.07], at: [-0.2, 0.56, -0.34], colour: brand.suite.lamp, glow: true },
] as const;

/** Private suites around the Business seats, with their warm lamps. */
export function Suites({
  seats,
  geometry,
  clock,
  still,
}: {
  seats: readonly Seat[];
  geometry: CabinGeometry;
  clock: Clock;
  still: boolean;
}) {
  const places = seats.flatMap((seat) => {
    if (seat.classCode !== 'BIZ') return [];
    return geometry.seats.get(seat.seatNo) ?? [];
  });
  const group = useRef<Group>(null);
  const meshes = useRef<(InstancedMesh | null)[]>([]);

  useLayoutEffect(() => {
    const dummy = new Object3D();
    PARTS.forEach((part, index) => {
      const mesh = meshes.current[index];
      if (!mesh) return;
      places.forEach((place, i) => {
        const aisle = place.x < 0 ? 1 : -1;
        dummy.position.set(place.x + aisle * part.at[0], part.at[1], place.z + part.at[2]);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  });
  // They appear with the seats.
  useFrame(() => {
    if (group.current) group.current.visible = still || clock.current > INTRO.seatsFrom;
  });

  if (places.length === 0) return null;
  return (
    <group ref={group}>
      {PARTS.map((part, index) => (
        <instancedMesh
          key={`${String(index)}:${String(places.length)}`}
          ref={(node) => {
            meshes.current[index] = node;
          }}
          args={[undefined, undefined, places.length]}
          frustumCulled={false}
          raycast={() => null}
        >
          <boxGeometry args={[...part.size]} />
          {'glow' in part ? (
            <meshBasicMaterial color={part.colour} toneMapped={false} />
          ) : (
            <meshStandardMaterial color={part.colour} roughness={0.45} />
          )}
        </instancedMesh>
      ))}
    </group>
  );
}
