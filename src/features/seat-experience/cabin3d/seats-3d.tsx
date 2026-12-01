'use client';

import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Color, InstancedMesh, Object3D, PlaneGeometry, type Material } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import type { Seat } from '@/contracts/seat-map';
import { fabricTexture } from '@/features/three/fabric-texture';

import type { DisplayStatus } from '../seat-label';
import { easeOutBack, INTRO, SEAT_WIDTH, unit, type CabinGeometry } from './cabin-geometry';
import { seatColours, seatTexture } from './seat-textures';

/** Seconds since the scene appeared, shared by camera, roof and seats. */
export type Clock = RefObject<number>;

interface Props {
  seats: readonly Seat[];
  selected: readonly string[];
  geometry: CabinGeometry;
  clock: Clock;
  /** Reduced motion: seats fade in where they are; nothing moves or pulses. */
  still: boolean;
  onPick: (seat: Seat) => void;
  /** The seat under the pointer, or null. */
  onPoint?: ((seat: Seat | null) => void) | undefined;
}

/** A drag that moved more than this many pixels is scrolling, not choosing. */
const TAP_SLOP = 8;

function seatShapes() {
  const box = (w: number, h: number, d: number) =>
    new RoundedBoxGeometry(w, h, d, 2, Math.min(w, h, d) * 0.35);
  const cushion = box(SEAT_WIDTH, 0.16, 0.46).translate(0, 0.28, 0);
  const back = box(SEAT_WIDTH, 0.5, 0.13).translate(0, 0.5, 0.28);
  const headrest = box(SEAT_WIDTH * 0.66, 0.17, 0.15).translate(0, 0.79, 0.28);
  const arms = [-1, 1].map((side) => box(0.05, 0.1, 0.4).translate((side * SEAT_WIDTH) / 2, 0.39, 0.03));
  const shell = mergeGeometries([cushion, back, headrest, ...arms]);
  const top = new PlaneGeometry(SEAT_WIDTH * 0.84, 0.42).rotateX(-Math.PI / 2).translate(0, 0.365, 0);
  for (const part of [cushion, back, headrest, ...arms]) part.dispose();
  return { shell, top };
}

/** All seats, instanced by class and state so the whole cabin costs a few draw calls. */
export function Seats3D(props: Props) {
  const shapes = useMemo(seatShapes, []);
  useEffect(
    () => () => {
      shapes.shell.dispose();
      shapes.top.dispose();
    },
    [shapes],
  );

  const groups = new Map<string, { status: DisplayStatus; seats: Seat[] }>();
  for (const seat of props.seats) {
    const status: DisplayStatus = props.selected.includes(seat.seatNo) ? 'selected' : seat.status;
    const key = `${seat.classCode}:${status}`;
    const group = groups.get(key) ?? { status, seats: [] };
    group.seats.push(seat);
    groups.set(key, group);
  }

  return (
    <>
      {[...groups].map(([key, group]) => (
        <SeatGroup key={`${key}:${String(group.seats.length)}`} {...props} {...group} shapes={shapes} />
      ))}
    </>
  );
}

function SeatGroup({
  seats,
  status,
  geometry,
  clock,
  still,
  onPick,
  onPoint,
  shapes,
}: Omit<Props, 'selected'> & { status: DisplayStatus; shapes: ReturnType<typeof seatShapes> }) {
  const shell = useRef<InstancedMesh>(null);
  const top = useRef<InstancedMesh>(null);
  const marker = useRef<InstancedMesh>(null);
  const dummy = useMemo(() => new Object3D(), []);
  const first = seats[0];
  const classCode = first?.classCode ?? 'LITE';
  const colours = seatColours(classCode, status);
  const dim = status === 'booked' || status === 'blocked';
  const rows = Math.max(1, geometry.rowZ.size - 1);

  useFrame(({ invalidate }) => {
    const time = clock.current;
    const fade = still ? unit(time / INTRO.fade) : 1;
    seats.forEach((seat, i) => {
      const at = geometry.seats.get(seat.seatNo);
      if (!at) return;
      const delay = INTRO.seatsFrom + ((at.row - 1) / rows) * INTRO.seatsSpread;
      const pop = still ? 1 : unit((time - delay) / INTRO.seatPop);
      let size = pop === 0 ? 0 : easeOutBack(pop);
      let lift = (1 - pop) * 0.8;
      if (!still && status === 'held') size *= 1 + Math.sin(time * 5) * 0.08;
      if (status === 'selected') lift += still ? 0.12 : 0.12 + Math.sin(time * 3) * 0.04;
      dummy.position.set(at.x, lift, at.z);
      dummy.scale.set(size, size * (dim ? 0.8 : 1), size);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      shell.current?.setMatrixAt(i, dummy.matrix);
      top.current?.setMatrixAt(i, dummy.matrix);
      if (marker.current) {
        dummy.position.set(at.x, 1.15 + lift, at.z);
        dummy.rotation.set(Math.PI, still ? 0 : time * 2, 0);
        dummy.updateMatrix();
        marker.current.setMatrixAt(i, dummy.matrix);
      }
    });
    for (const mesh of [shell.current, top.current, marker.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.boundingSphere = null; // recomputed on the next tap
      const material = mesh.material as Material;
      material.opacity = fade;
    }
    if (still && fade < 1) invalidate();
  });

  function pick(event: ThreeEvent<MouseEvent>) {
    if (event.delta > TAP_SLOP || event.instanceId === undefined) return;
    event.stopPropagation();
    const seat = seats[event.instanceId];
    if (seat) onPick(seat);
  }

  const count = seats.length;
  const shellColour = new Color(colours.shell);

  return (
    <>
      <instancedMesh
        ref={shell}
        args={[shapes.shell, undefined, count]}
        onClick={pick}
        onPointerMove={(event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation();
          // A card follows a mouse only; a finger would hide it.
          if (event.pointerType !== 'mouse' || event.instanceId === undefined) return;
          onPoint?.(seats[event.instanceId] ?? null);
        }}
        onPointerOver={() => {
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
          onPoint?.(null);
        }}
        frustumCulled={false}
      >
        <meshStandardMaterial
          color={shellColour}
          map={fabricTexture()}
          roughness={0.9}
          transparent
          opacity={0}
        />
      </instancedMesh>
      <instancedMesh ref={top} args={[shapes.top, undefined, count]} onClick={pick} frustumCulled={false}>
        <meshBasicMaterial map={seatTexture(classCode, status)} transparent opacity={0} toneMapped={false} />
      </instancedMesh>
      {status === 'selected' ? (
        <instancedMesh ref={marker} args={[undefined, undefined, count]} frustumCulled={false}>
          <coneGeometry args={[0.14, 0.28, 4]} />
          <meshBasicMaterial color={colours.shell} transparent opacity={0} />
        </instancedMesh>
      ) : null}
    </>
  );
}
