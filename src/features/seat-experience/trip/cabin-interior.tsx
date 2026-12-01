'use client';

import { RoundedBox } from '@react-three/drei';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Object3D, type CanvasTexture, type InstancedMesh } from 'three';

import { brand } from '@/config/brand';
import type { CabinClass } from '@/contracts/common';
import { fabricTexture } from '@/features/three/fabric-texture';
import { passengerSeat } from '@/features/three/seat-geometry';

import { CabinShell } from './cabin-shell';
import { SEAT_W, type Interior, type InteriorSeat } from './interior-model';
import { SuiteInterior, SUITE } from './suite-interior';

const { colors, cabin, suite } = brand;

/** The back of every seat ahead: a screen, the folded tray table and its latch. */
function SeatScreens({ seats, screen }: { seats: InteriorSeat[]; screen: CanvasTexture }) {
  return (
    <>
      {seats.map((seat) => (
        <group
          key={`${String(seat.x)}:${String(seat.z)}`}
          position={[seat.x, 0.92, seat.z + 0.385]}
          rotation={[0.12, 0, 0]}
        >
          <mesh>
            <boxGeometry args={[0.35, 0.235, 0.012]} />
            <meshStandardMaterial color={suite.screen} roughness={0.15} metalness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.008]}>
            <planeGeometry args={[0.32, 0.2]} />
            <meshBasicMaterial map={screen} toneMapped={false} />
          </mesh>
          <mesh position={[0, -0.255, -0.005]}>
            <boxGeometry args={[0.35, 0.2, 0.022]} />
            <meshStandardMaterial color={suite.quilt} roughness={0.35} />
          </mesh>
          <mesh position={[0, -0.145, 0.012]}>
            <boxGeometry args={[0.07, 0.014, 0.014]} />
            <meshStandardMaterial color={cabin.trim} metalness={0.7} roughness={0.25} />
          </mesh>
          {/* The headrest wing wrapping over the top. */}
          <RoundedBox args={[0.27, 0.13, 0.05]} radius={0.023} position={[0, 0.19, -0.02]}>
            <meshStandardMaterial
              color={suite.quilt}
              emissive={suite.quilt}
              emissiveIntensity={0.1}
              roughness={0.9}
            />
          </RoundedBox>
        </group>
      ))}
    </>
  );
}

function ClassSeats({
  classCode,
  seats,
  segments,
}: {
  classCode: CabinClass;
  seats: InteriorSeat[];
  segments: number;
}) {
  const parts = useMemo(
    () => passengerSeat(classCode === 'BIZ' ? SEAT_W * 1.18 : SEAT_W, segments > 16 ? 3 : 1),
    [classCode, segments],
  );
  const meshes = useRef<(InstancedMesh | null)[]>([]);
  useEffect(
    () => () => {
      parts.fabric.dispose();
      parts.trim.dispose();
      parts.cover.dispose();
    },
    [parts],
  );
  useLayoutEffect(() => {
    const dummy = new Object3D();
    for (const mesh of meshes.current) {
      if (!mesh) continue;
      seats.forEach((seat, i) => {
        dummy.position.set(seat.x, 0, seat.z);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  }, [seats, parts]);
  // Blue upholstery (leather in Business), dark moulded backs and cream headrest covers.
  const colour = classCode === 'BIZ' ? suite.leather : suite.upholstery;
  const layers = [
    { geometry: parts.fabric, colour, fabric: true, roughness: 0.85 },
    { geometry: parts.trim, colour: suite.shell, fabric: false, roughness: 0.35 },
    { geometry: parts.cover, colour: suite.quilt, fabric: false, roughness: 0.9 },
  ];

  return (
    <>
      {layers.map((layer, i) => (
        <instancedMesh
          key={`${String(i)}:${String(seats.length)}`}
          ref={(node) => {
            meshes.current[i] = node;
          }}
          args={[layer.geometry, undefined, seats.length]}
          frustumCulled={false}
        >
          <meshStandardMaterial
            color={layer.colour}
            map={layer.fabric ? fabricTexture() : null}
            roughness={layer.roughness}
            metalness={0.02}
          />
        </instancedMesh>
      ))}
    </>
  );
}

/** Everything around the passenger: the cabin, then either rows of seats or a private suite. */
export function CabinInterior({
  interior,
  side,
  ownWindow,
  otherWindow,
  screen,
  isSuite,
  segments,
  night,
}: {
  interior: Interior;
  side: 'left' | 'right';
  ownWindow: CanvasTexture;
  otherWindow: CanvasTexture;
  screen: CanvasTexture;
  isSuite: boolean;
  segments: number;
  night: boolean;
}) {
  const { bulkheadZ, halfWidth } = interior;
  // A suite stands in place of the seats it covers.
  const seats = isSuite
    ? interior.seats.filter(
        (s) =>
          Math.sign(s.x) !== (side === 'left' ? -1 : 1) || s.z < SUITE.front - 0.5 || s.z > SUITE.back + 0.4,
      )
    : interior.seats;
  const classes = [...new Set(seats.map((s) => s.classCode))];

  return (
    <group>
      <CabinShell
        // A suite is deeper than a seat row: the cabin must reach past its front wall.
        interior={isSuite ? { ...interior, front: Math.min(interior.front, SUITE.front - 0.9) } : interior}
        side={side}
        ownWindow={ownWindow}
        otherWindow={otherWindow}
        segments={segments}
        night={night}
      />
      {isSuite ? <SuiteInterior interior={interior} side={side} screen={screen} /> : null}
      {isSuite || bulkheadZ === null
        ? null
        : [-1, 1].map((wall) => (
            <group key={wall} position={[wall * (halfWidth / 2 + 0.14), 0.8, bulkheadZ - 0.05]}>
              <mesh>
                <boxGeometry args={[halfWidth - 0.28, 1.6, 0.06]} />
                <meshStandardMaterial color={suite.wood} roughness={0.4} />
              </mesh>
              <mesh position={[0, 0.2, 0.035]}>
                <ringGeometry args={[0.15, 0.165, 8]} />
                <meshBasicMaterial color={colors.thread} />
              </mesh>
            </group>
          ))}
      {/* Named so the camera can clear the seats away when leaning in to the window. */}
      <group name="furniture">
        {classes.map((classCode) => (
          <ClassSeats
            key={classCode}
            classCode={classCode}
            segments={segments}
            seats={seats.filter((s) => s.classCode === classCode)}
          />
        ))}
        {isSuite ? null : <SeatScreens seats={seats.filter((s) => s.z < -0.1)} screen={screen} />}
      </group>
    </group>
  );
}
