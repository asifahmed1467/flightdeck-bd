'use client';

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { BackSide, DoubleSide, Object3D, type CanvasTexture, type InstancedMesh } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { brand } from '@/config/brand';
import type { CabinClass } from '@/contracts/common';
import { fabricTexture } from '@/features/three/fabric-texture';
import { passengerSeat } from '@/features/three/seat-geometry';

import { seatColours } from '../seat-colours';

import { SEAT_W, type Interior, type InteriorSeat } from './interior-model';

const { colors } = brand;
export const WINDOW_Y = 1.04;
/** Windows sit a little ahead of the seat, as the passenger sees them. */
export const WINDOW_AHEAD = 0.34;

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
  const colour = seatColours(classCode, 'available').shell;
  const layers = [
    { geometry: parts.fabric, colour, fabric: true, roughness: 0.92 },
    { geometry: parts.trim, colour: colors.line, fabric: false, roughness: 0.45 },
    { geometry: parts.cover, colour: colors.thread, fabric: true, roughness: 0.85 },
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

/** Floor, walls, ceiling, bins, windows and seats around the passenger. */
export function CabinInterior({
  interior,
  side,
  ownWindow,
  otherWindow,
  segments,
  night,
}: {
  interior: Interior;
  side: 'left' | 'right';
  ownWindow: CanvasTexture;
  otherWindow: CanvasTexture;
  segments: number;
  night: boolean;
}) {
  const { halfWidth, front, back, rows, aisles, bulkheadZ } = interior;
  const length = back - front;
  const middle = (front + back) / 2;
  const bin = useMemo(() => new RoundedBoxGeometry(0.46, 0.3, 0.88, 2, 0.08), []);
  useEffect(
    () => () => {
      bin.dispose();
    },
    [bin],
  );
  const classes = [...new Set(interior.seats.map((s) => s.classCode))];
  const bins = Array.from({ length: Math.ceil(length / 0.9) }, (_, i) => front + 0.45 + i * 0.9);
  const ownSide = side === 'left' ? -1 : 1;

  return (
    <group>
      <mesh position={[0, -0.03, middle]}>
        <boxGeometry args={[halfWidth * 2, 0.06, length]} />
        <meshStandardMaterial color={colors.inkMuted} map={fabricTexture()} roughness={1} />
      </mesh>
      {aisles.map((x) =>
        [-0.16, 0.16].map((offset) =>
          Array.from({ length: Math.floor(length / 0.24) }, (_, i) => (
            <mesh key={`${String(x + offset)}:${String(i)}`} position={[x + offset, 0.003, front + i * 0.24]}>
              <boxGeometry args={[0.014, 0.003, 0.13]} />
              <meshBasicMaterial color={colors.thread} />
            </mesh>
          )),
        ),
      )}

      {[-1, 1].map((wall) => (
        <group key={wall}>
          <mesh position={[wall * halfWidth, 0.74, middle]} rotation={[0, (-wall * Math.PI) / 2, 0]}>
            <planeGeometry args={[length, 1.52]} />
            <meshStandardMaterial color={colors.surface} roughness={0.7} side={DoubleSide} />
          </mesh>
          {rows.map(({ row, z }) => (
            <group
              key={row}
              position={[wall * (halfWidth - 0.006), WINDOW_Y, z - WINDOW_AHEAD]}
              rotation={[0, (-wall * Math.PI) / 2, 0]}
            >
              <mesh scale={[0.15, 0.2, 1]}>
                <circleGeometry args={[1, 40]} />
                <meshBasicMaterial
                  map={z === 0 && wall === ownSide ? ownWindow : otherWindow}
                  toneMapped={false}
                />
              </mesh>
              {/* Moulded reveal around the pane. */}
              <mesh scale={[0.16, 0.212, 0.1]} position={[0, 0, 0.004]}>
                <torusGeometry args={[1, 0.11, 10, 40]} />
                <meshStandardMaterial color={colors.surfaceRaised} roughness={0.35} />
              </mesh>
              <mesh scale={[0.19, 0.25, 0.04]}>
                <torusGeometry args={[1, 0.05, 6, 40]} />
                <meshStandardMaterial color={colors.line} roughness={0.6} />
              </mesh>
            </group>
          ))}
          {bins.map((z) => (
            <group key={z} position={[wall * (halfWidth - 0.24), 1.56, z]}>
              <mesh geometry={bin} rotation={[0, 0, wall * 0.22]}>
                <meshStandardMaterial color={colors.surfaceRaised} roughness={0.35} metalness={0.05} />
              </mesh>
              <mesh position={[-wall * 0.2, -0.12, 0]}>
                <boxGeometry args={[0.03, 0.025, 0.16]} />
                <meshStandardMaterial color={colors.inkMuted} metalness={0.5} roughness={0.3} />
              </mesh>
            </group>
          ))}
          {/* Wash light along the bins. */}
          <mesh position={[wall * (halfWidth - 0.5), 1.74, middle]}>
            <boxGeometry args={[0.04, 0.012, length]} />
            <meshBasicMaterial color={night ? colors.thread : colors.surfaceRaised} toneMapped={false} />
          </mesh>
        </group>
      ))}

      <mesh position={[0, 1.46, middle]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.5]}>
        <cylinderGeometry args={[halfWidth, halfWidth, length, segments, 1, true, -Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color={colors.surface} roughness={0.8} side={BackSide} />
      </mesh>

      {bulkheadZ === null
        ? null
        : [-1, 1].map((wall) => (
            <group key={wall} position={[wall * (halfWidth / 2 + 0.14), 0.8, bulkheadZ - 0.05]}>
              <mesh>
                <boxGeometry args={[halfWidth - 0.28, 1.6, 0.06]} />
                <meshStandardMaterial color={colors.surfaceSunken} roughness={0.6} />
              </mesh>
              <mesh position={[0, 0.2, 0.035]}>
                <ringGeometry args={[0.15, 0.165, 8]} />
                <meshBasicMaterial color={colors.thread} />
              </mesh>
            </group>
          ))}

      {classes.map((classCode) => (
        <ClassSeats
          key={classCode}
          classCode={classCode}
          segments={segments}
          seats={interior.seats.filter((s) => s.classCode === classCode)}
        />
      ))}
    </group>
  );
}
