'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BackSide, DoubleSide, Plane, Vector3, type Group, type MeshStandardMaterial } from 'three';

import { brand } from '@/config/brand';
import type { Livery } from '@/config/liveries';
import type { AircraftType } from '@/contracts/flight';
import { panelGeometry } from '@/features/three/aircraft/geometry';
import { liveryTexture } from '@/features/three/livery-texture';

import { easeInOut, INTRO, rowSpan, unit, type CabinGeometry } from './cabin-geometry';
import type { Clock } from './seats-3d';

/** Height of the hull's axis above the cabin floor. */
const AXIS = 0.3;
/** Half-angle of the roof section, measured from the crown. */
const CROWN = Math.PI * 0.38;
const NOSE = 1.6;

interface Props {
  type: AircraftType;
  geometry: CabinGeometry;
  livery: Livery;
  segments: number;
  clock: Clock;
  still: boolean;
  /** Show the roof being cut away (part of the fly-in). */
  cutaway: boolean;
}

/** The fuselage around the cabin: floor, walls, wings, engines and facilities. */
export function Airframe(props: Props) {
  const { type, geometry, livery, segments, cutaway } = props;
  const { front, rear, halfWidth } = geometry;
  const length = rear - front;
  const middle = (front + rear) / 2;
  const radius = halfWidth + 0.18;
  const fuselage = liveryTexture(livery.texture.fuselage);
  const { colors } = brand;
  const { layout } = type;

  return (
    <group>
      <mesh position={[0, -0.04, middle]}>
        <boxGeometry args={[halfWidth * 2, 0.08, length]} />
        <meshLambertMaterial color={colors.surfaceSunken} />
      </mesh>
      {/* Aisle runner with a running stitch. */}
      {Array.from({ length: Math.floor(length / 0.5) }, (_, i) => (
        <mesh key={i} position={[0, 0.005, front + 0.35 + i * 0.5]}>
          <boxGeometry args={[0.05, 0.005, 0.28]} />
          <meshBasicMaterial color={colors.thread} />
        </mesh>
      ))}

      {/* Lower hull: livery outside, warm lining inside. */}
      <group position={[0, AXIS, middle]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh>
          <cylinderGeometry
            args={[radius, radius, length, segments, 1, true, CROWN, 2 * (Math.PI - CROWN)]}
          />
          <meshStandardMaterial map={fuselage} roughness={0.5} />
        </mesh>
        <mesh>
          <cylinderGeometry
            args={[radius * 0.99, radius * 0.99, length, segments, 1, true, CROWN, 2 * (Math.PI - CROWN)]}
          />
          <meshLambertMaterial color={colors.surface} side={BackSide} />
        </mesh>
      </group>
      {/* Nose and tail. */}
      <mesh position={[0, AXIS - 0.1, front]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, NOSE / radius, 0.8]}>
        <sphereGeometry args={[radius, segments, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={livery.body} roughness={0.5} side={DoubleSide} />
      </mesh>
      <mesh position={[0, AXIS - 0.1, rear + 1.2]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.8]}>
        <cylinderGeometry args={[radius * 0.15, radius, 2.4, segments, 1, true]} />
        <meshStandardMaterial color={livery.body} roughness={0.5} side={DoubleSide} />
      </mesh>
      <mesh position={[0, AXIS + 0.9, rear + 1.9]}>
        <boxGeometry args={[0.1, 2.2, 1.1]} />
        <meshStandardMaterial color={livery.primary} />
      </mesh>

      {/* Exit rows: a lit marker on both walls. */}
      {layout.exitRows.map((row) =>
        [-1, 1].map((side) => (
          <mesh
            key={`${String(row)}:${String(side)}`}
            position={[side * halfWidth, 0.5, geometry.rowZ.get(row) ?? 0]}
          >
            <boxGeometry args={[0.07, 0.1, 0.5]} />
            <meshBasicMaterial color={colors.accent} />
          </mesh>
        )),
      )}

      {/* Galleys (left) and lavatories (right) at the cabin ends. */}
      {(
        [
          ...layout.galleys.map((f) => ({ ...f, side: -1, colour: colors.thread })),
          ...layout.lavatories.map((f) => ({ ...f, side: 1, colour: colors.inkMuted })),
        ] as const
      ).map((f) => (
        <mesh
          key={`${String(f.side)}:${f.position}`}
          position={[
            f.side * halfWidth * 0.58,
            0.35,
            f.position === 'front'
              ? front + 0.45
              : f.position === 'rear'
                ? rear - 0.45
                : (geometry.rowZ.get(f.nearRow) ?? 0),
          ]}
        >
          <boxGeometry args={[halfWidth * 0.65, 0.7, 0.6]} />
          <meshLambertMaterial color={f.colour} />
        </mesh>
      ))}

      <Wings {...props} radius={radius} />
      {cutaway ? <Roof {...props} radius={radius} /> : null}
    </group>
  );
}

function Wings({ type, geometry, livery, segments, still, radius }: Props & { radius: number }) {
  const { layout, kind } = type;
  const wing = rowSpan(geometry, layout.wingRows);
  const engines = rowSpan(geometry, kind === 'turboprop' ? layout.propRows : layout.engineRows);
  const chord = wing?.length ?? 3;
  const span = 6.5;
  const sweep = kind === 'jet' ? chord * 0.45 : chord * 0.1;
  // Planform [spanwise, chordwise (forward +)].
  const panel = useMemo(
    () =>
      panelGeometry(
        [
          [0, chord / 2],
          [span, chord / 2 - sweep - chord * 0.2],
          [span, -chord / 2 - sweep * 0.2 + chord * 0.1],
          [0, -chord / 2],
        ],
        0.12,
      ),
    [chord, sweep],
  );
  useEffect(
    () => () => {
      panel.dispose();
    },
    [panel],
  );
  const props = useRef<(Group | null)[]>([]);
  useFrame((_state, delta) => {
    if (still) return;
    for (const prop of props.current) if (prop) prop.rotation.z += delta * 22;
  });
  if (!wing) return null;

  return (
    <>
      {[-1, 1].map((side, index) => (
        <group key={side}>
          <mesh
            geometry={panel}
            position={[side * radius, -0.2, wing.centre]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[side, 1, 1]}
          >
            <meshStandardMaterial color={livery.body} roughness={0.55} side={DoubleSide} />
          </mesh>
          {engines ? (
            <group position={[side * (radius + 1.4), -0.15, engines.centre]}>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.36, 0.28, 1.7, segments]} />
                <meshStandardMaterial color={livery.engine} roughness={0.5} />
              </mesh>
              {kind === 'turboprop' ? (
                <group
                  position={[0, 0, -0.95]}
                  ref={(node) => {
                    props.current[index] = node;
                  }}
                >
                  {Array.from({ length: 6 }, (_, blade) => (
                    <mesh key={blade} rotation={[0, 0, (blade / 6) * Math.PI * 2]}>
                      <boxGeometry args={[0.09, 1.9, 0.03]} />
                      <meshLambertMaterial color="#2b2f33" />
                    </mesh>
                  ))}
                </group>
              ) : (
                <mesh position={[0, 0, -0.86]} rotation={[0, Math.PI, 0]}>
                  <circleGeometry args={[0.32, segments]} />
                  <meshBasicMaterial color="#24282c" />
                </mesh>
              )}
            </group>
          ) : null}
        </group>
      ))}
    </>
  );
}

/** The cutaway: a clipping plane sweeps from nose to tail while the roof lifts away. */
function Roof({ geometry, segments, clock, radius, livery }: Props & { radius: number }) {
  const { front, rear } = geometry;
  const length = rear - front;
  const group = useRef<Group>(null);
  const rim = useRef<Group>(null);
  const material = useRef<MeshStandardMaterial>(null);
  const planes = useMemo(() => [new Plane(new Vector3(0, 0, 1), -front + 0.1)], [front]);

  useFrame(() => {
    const t = unit((clock.current - INTRO.roofFrom) / (INTRO.roofTo - INTRO.roofFrom));
    const cut = front + easeInOut(t) * (length + 0.2);
    // Keeps z >= cut.
    material.current?.clippingPlanes?.[0]?.set(new Vector3(0, 0, 1), -cut);
    if (group.current) {
      group.current.visible = t < 1;
      group.current.position.y = AXIS + t * t * 0.5;
    }
    if (rim.current) {
      rim.current.visible = t > 0 && t < 1;
      rim.current.position.z = cut;
    }
  });

  return (
    <>
      <group ref={group} position={[0, AXIS, 0]}>
        <mesh position={[0, 0, (front + rear) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[radius, radius, length, segments, 1, true, -CROWN, 2 * CROWN]} />
          <meshStandardMaterial
            ref={material}
            color={livery.body}
            roughness={0.45}
            side={DoubleSide}
            clippingPlanes={planes}
          />
        </mesh>
      </group>
      {/* A thread of light along the cut edge. */}
      <group ref={rim} position={[0, AXIS, front]} visible={false}>
        <mesh rotation={[0, 0, Math.PI / 2 - CROWN]}>
          <torusGeometry args={[radius, 0.035, 6, segments, 2 * CROWN]} />
          <meshBasicMaterial color={brand.colors.thread} toneMapped={false} />
        </mesh>
      </group>
    </>
  );
}
