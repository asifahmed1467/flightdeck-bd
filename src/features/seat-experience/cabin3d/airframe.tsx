'use client';

import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BackSide,
  CanvasTexture,
  DoubleSide,
  LatheGeometry,
  Object3D,
  Plane,
  Vector2,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
  type MeshStandardMaterial,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { brand } from '@/config/brand';
import type { Livery } from '@/config/liveries';
import type { AircraftType } from '@/contracts/flight';
import { finGeometry, panelGeometry } from '@/features/three/aircraft/geometry';
import { liveryTexture } from '@/features/three/livery-texture';

import {
  easeInOut,
  HULL_AXIS as AXIS,
  hullRadius,
  INTRO,
  NOSE_RADII,
  rowSpan,
  TAIL_RADII,
  unit,
  WING_SPAN,
  type CabinGeometry,
} from './cabin-geometry';
import type { Clock } from './seats-3d';

/** Half-angle of the roof section, measured from the crown. */
const CROWN = Math.PI * 0.38;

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

/** Nose: an ogive that droops slightly. Tail: a cone that sweeps up. */
const noseProfile = (s: number) => Math.sqrt(Math.max(0, 1 - s ** 2.3));
const tailProfile = (s: number) => 1 - 0.8 * s ** 1.5;
const NOSE_BEND = -0.22;
const TAIL_BEND = 0.55;

/**
 * A body of revolution along z (`dir` -1 = towards the nose), bent up or down
 * along its length so the nose droops and the tail sweeps up like a real airliner.
 */
function revolve(
  profile: (s: number) => number,
  radius: number,
  length: number,
  bend: number,
  dir: -1 | 1,
  segments: number,
  options: { from?: number; to?: number; phi?: [number, number]; grow?: number } = {},
) {
  const { from = 0, to = 1, phi = [0, Math.PI * 2], grow = 1 } = options;
  const steps = 18;
  const points = Array.from({ length: steps + 1 }, (_, i) => {
    const s = from + ((to - from) * i) / steps;
    return new Vector2(Math.max(0.002, profile(s) * radius * grow), s * length);
  });
  const geometry = new LatheGeometry(points, segments, phi[0], phi[1]);
  geometry.rotateX((dir * Math.PI) / 2);
  const position = geometry.attributes.position;
  if (position) {
    for (let i = 0; i < position.count; i++) {
      const t = Math.abs(position.getZ(i)) / length;
      position.setY(i, position.getY(i) + bend * radius * t * t);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** The whole aircraft around the cabin: hull, glass roof, nose, tail, wings and engines. */
export function Airframe(props: Props) {
  const { type, geometry, livery, segments, cutaway } = props;
  const { front, rear, halfWidth } = geometry;
  const length = rear - front;
  const middle = (front + rear) / 2;
  const radius = hullRadius(geometry);
  const fuselage = liveryTexture(livery.texture.fuselage);
  const { colors } = brand;
  const { layout } = type;

  const shapes = useMemo(() => {
    const noseLength = radius * NOSE_RADII;
    const tailLength = radius * TAIL_RADII;
    return {
      nose: revolve(noseProfile, radius, noseLength, NOSE_BEND, -1, segments),
      windscreen: revolve(noseProfile, radius, noseLength, NOSE_BEND, -1, segments, {
        from: 0.38,
        to: 0.62,
        phi: [-0.85, 1.7],
        grow: 1.012,
      }),
      tail: revolve(tailProfile, radius, tailLength, TAIL_BEND, 1, segments),
      noseLength,
      tailLength,
    };
  }, [radius, segments]);
  useEffect(
    () => () => {
      shapes.nose.dispose();
      shapes.windscreen.dispose();
      shapes.tail.dispose();
    },
    [shapes],
  );

  return (
    <group>
      <mesh position={[0, -0.04, middle]}>
        <boxGeometry args={[halfWidth * 2, 0.08, length]} />
        <meshLambertMaterial color={brand.cabin.floor} />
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
          <meshStandardMaterial map={fuselage} roughness={0.35} metalness={0.2} />
        </mesh>
        <mesh>
          <cylinderGeometry
            args={[radius * 0.985, radius * 0.985, length, segments, 1, true, CROWN, 2 * (Math.PI - CROWN)]}
          />
          <meshLambertMaterial color={brand.cabin.wall} side={BackSide} />
        </mesh>
      </group>
      <GlassRoof radius={radius} length={length} middle={middle} segments={segments} />
      <CabinWindows geometry={geometry} radius={radius} livery={livery} />

      {/* Nose cone with cockpit glazing, and the upswept tail cone. */}
      <group position={[0, AXIS, front]}>
        <mesh geometry={shapes.nose}>
          <meshStandardMaterial color={livery.body} roughness={0.3} metalness={0.2} side={DoubleSide} />
        </mesh>
        <mesh geometry={shapes.windscreen}>
          <meshStandardMaterial color={livery.window} roughness={0.08} metalness={0.6} side={DoubleSide} />
        </mesh>
      </group>
      <group position={[0, AXIS, rear]}>
        <mesh geometry={shapes.tail}>
          <meshStandardMaterial color={livery.body} roughness={0.3} metalness={0.2} side={DoubleSide} />
        </mesh>
      </group>
      <Empennage {...props} radius={radius} tailLength={shapes.tailLength} />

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
          ...layout.lavatories.map((f) => ({ ...f, side: 1, colour: brand.cabin.fabric })),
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
      <GroundShadow
        centre={(front - shapes.noseLength + rear + shapes.tailLength) / 2}
        length={length + shapes.noseLength + shapes.tailLength}
        span={2 * (radius + WING_SPAN)}
      />
      {cutaway ? <Roof {...props} radius={radius} /> : null}
    </group>
  );
}

/** A tinted glass canopy over the cabin, so the aircraft keeps its shape while the seats stay visible. */
function GlassRoof({
  radius,
  length,
  middle,
  segments,
}: {
  radius: number;
  length: number;
  middle: number;
  segments: number;
}) {
  const frames = Math.max(2, Math.floor(length / 1.7));
  return (
    <group position={[0, AXIS, middle]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh renderOrder={10} raycast={() => null}>
        <cylinderGeometry args={[radius, radius, length, segments, 1, true, -CROWN, 2 * CROWN]} />
        <meshStandardMaterial
          color="#d8ecff"
          roughness={0.05}
          metalness={0.3}
          transparent
          opacity={0.13}
          depthWrite={false}
          side={DoubleSide}
        />
      </mesh>
      {/* Frames along the canopy, like the ribs of a real fuselage. */}
      {Array.from({ length: frames + 1 }, (_, i) => (
        <mesh
          key={i}
          position={[0, -length / 2 + (i * length) / frames, 0]}
          rotation={[Math.PI / 2, 0, Math.PI / 2 - CROWN]}
          raycast={() => null}
        >
          <torusGeometry args={[radius, 0.018, 4, segments, 2 * CROWN]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.35} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** One window beside each row, on both sides of the hull. */
function CabinWindows({
  geometry,
  radius,
  livery,
}: {
  geometry: CabinGeometry;
  radius: number;
  livery: Livery;
}) {
  const mesh = useRef<InstancedMesh>(null);
  const rows = [...geometry.rowZ.values()];
  const count = rows.length * 2;
  const shape = useMemo(() => new RoundedBoxGeometry(0.07, radius * 0.17, 0.2, 2, 0.03), [radius]);
  useEffect(
    () => () => {
      shape.dispose();
    },
    [shape],
  );

  useLayoutEffect(() => {
    const node = mesh.current;
    if (!node) return;
    const dummy = new Object3D();
    const height = radius * 0.26;
    const angle = Math.acos(height / radius);
    let i = 0;
    for (const z of rows) {
      for (const side of [-1, 1]) {
        dummy.position.set(side * radius * Math.sin(angle), AXIS + height, z - 0.12);
        dummy.rotation.set(0, 0, side * (Math.PI / 2 - angle));
        dummy.updateMatrix();
        node.setMatrixAt(i, dummy.matrix);
        i += 1;
      }
    }
    node.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={mesh} args={[shape, undefined, count]} raycast={() => null}>
      <meshStandardMaterial color={livery.window} roughness={0.1} metalness={0.6} />
    </instancedMesh>
  );
}

/** Vertical fin in the livery, horizontal stabilisers, and the tail strobe. */
function Empennage({
  type,
  geometry,
  livery,
  still,
  radius,
  tailLength,
}: Props & { radius: number; tailLength: number }) {
  const tTail = type.kind === 'turboprop';
  const finLength = tailLength * 0.78;
  const finHeight = radius * (tTail ? 1.9 : 1.7);
  const finZ = geometry.rear + tailLength * 0.28;
  const finY = AXIS + radius * 0.62;
  const tailMap = liveryTexture(livery.texture.tail);
  const stabiliser = useMemo(() => {
    const span = radius * 1.9;
    const root = radius * 1.05;
    const tip = radius * 0.5;
    const sweep = radius * 0.45;
    return panelGeometry(
      [
        [0, root / 2],
        [span, tip / 2 - sweep],
        [span, -tip / 2 - sweep],
        [0, -root / 2],
      ],
      0.08,
      true,
    );
  }, [radius]);
  const fin = useMemo(() => finGeometry(), []);
  useEffect(
    () => () => {
      stabiliser.dispose();
      fin.dispose();
    },
    [stabiliser, fin],
  );

  const strobe = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (still || !strobe.current) return;
    strobe.current.visible = clock.elapsedTime % 1.3 < 0.09;
  });

  const tipZ = geometry.rear + tailLength;
  const stabAt: [number, number, number] = tTail
    ? [0, finY + finHeight - 0.02, finZ + finLength * 0.72]
    : [0, AXIS + radius * 0.3, geometry.rear + tailLength * 0.78];

  return (
    <>
      <mesh
        geometry={fin}
        position={[0, finY, finZ]}
        rotation={[0, -Math.PI / 2, 0]}
        scale={[finLength, finHeight, 0.14]}
      >
        <meshStandardMaterial map={tailMap} roughness={0.45} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          geometry={stabiliser}
          position={stabAt}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[side, 1, 1]}
        >
          <meshStandardMaterial color={tTail ? livery.primary : livery.body} roughness={0.4} />
        </mesh>
      ))}
      <mesh ref={strobe} position={[0, AXIS + radius * TAIL_BEND + 0.05, tipZ]}>
        <sphereGeometry args={[0.09, 8, 6]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
    </>
  );
}

function Wings({ type, geometry, livery, segments, still, radius }: Props & { radius: number }) {
  const { layout, kind } = type;
  const wing = rowSpan(geometry, layout.wingRows);
  const engines = rowSpan(geometry, kind === 'turboprop' ? layout.propRows : layout.engineRows);
  const chord = Math.max(2.2, wing?.length ?? 3);
  const span = WING_SPAN;
  const jet = kind === 'jet';
  const sweep = jet ? chord * 0.6 : chord * 0.1;
  const tipChord = jet ? chord * 0.32 : chord * 0.55;
  // Jets: a low wing under the floor. Turboprops: a shoulder wing clear of the seats.
  const wingY = jet ? AXIS - radius * 0.5 : AXIS + radius * 0.55;
  const rootX = radius * (jet ? 0.8 : 0.78);
  // Planform [spanwise, chordwise (forward +)].
  const panel = useMemo(
    () =>
      panelGeometry(
        [
          [0, chord / 2],
          [span, chord / 2 - sweep],
          [span, chord / 2 - sweep - tipChord],
          [0, -chord / 2],
        ],
        0.16,
        true,
      ),
    [chord, sweep, tipChord, span],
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
    for (const prop of props.current) if (prop) prop.rotation.z += delta * 24;
  });
  if (!wing) return null;

  const engineOut = jet ? 2.1 : 1.9;
  const engineZ = (engines?.centre ?? wing.centre) - (jet ? chord * 0.15 : chord * 0.2);
  const tipZ = wing.centre - (chord / 2 - sweep - tipChord / 2);

  return (
    <>
      {[-1, 1].map((side, index) => (
        <group key={side}>
          <mesh
            geometry={panel}
            position={[side * rootX, wingY, wing.centre]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[side, 1, 1]}
          >
            <meshStandardMaterial color={livery.body} roughness={0.4} metalness={0.25} side={DoubleSide} />
          </mesh>
          {/* Wing tip: a winglet on jets, then the red (left) or green (right) light. */}
          {jet ? (
            <mesh
              position={[side * (rootX + span), wingY + 0.38, tipZ + 0.1]}
              rotation={[0, 0, -side * 0.25]}
            >
              <boxGeometry args={[0.06, 0.8, tipChord * 0.9]} />
              <meshStandardMaterial color={livery.primary} roughness={0.35} />
            </mesh>
          ) : null}
          <mesh position={[side * (rootX + span + 0.05), wingY + 0.05, tipZ]}>
            <sphereGeometry args={[0.08, 8, 6]} />
            <meshBasicMaterial color={side < 0 ? '#ff3b3b' : '#39ff7a'} toneMapped={false} />
          </mesh>

          {jet ? (
            <group position={[side * (rootX + engineOut), wingY - 0.6, engineZ]}>
              {/* Pylon, nacelle, polished intake lip, fan face, spinner and exhaust cone. */}
              <mesh position={[0, 0.45, 0.4]}>
                <boxGeometry args={[0.1, 0.45, 1.4]} />
                <meshStandardMaterial color={livery.body} roughness={0.4} />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.56, 0.44, 2.2, segments, 1, true]} />
                <meshStandardMaterial
                  color={livery.engine}
                  roughness={0.35}
                  metalness={0.3}
                  side={DoubleSide}
                />
              </mesh>
              <mesh position={[0, 0, -1.1]}>
                <torusGeometry args={[0.55, 0.06, 10, segments]} />
                <meshStandardMaterial color="#d9dee3" roughness={0.15} metalness={0.9} />
              </mesh>
              <mesh position={[0, 0, -1.02]}>
                <circleGeometry args={[0.53, segments]} />
                <meshStandardMaterial color="#1e2226" roughness={0.7} side={DoubleSide} />
              </mesh>
              <mesh position={[0, 0, -1.12]} rotation={[-Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.15, 0.3, segments]} />
                <meshStandardMaterial color="#d9dee3" roughness={0.2} metalness={0.8} />
              </mesh>
              <mesh position={[0, 0, 1.3]} rotation={[Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.3, 0.6, segments]} />
                <meshStandardMaterial color="#6d7379" roughness={0.3} metalness={0.8} />
              </mesh>
            </group>
          ) : (
            <group position={[side * (rootX + engineOut), wingY - 0.2, engineZ]}>
              {/* Nacelle under the wing, spinner, blades and a soft blur disc. */}
              <mesh rotation={[-Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.4, 0.26, 2.8, segments]} />
                <meshStandardMaterial color={livery.engine} roughness={0.4} metalness={0.2} />
              </mesh>
              <mesh position={[0, 0, -1.6]} rotation={[-Math.PI / 2, 0, 0]}>
                <coneGeometry args={[0.3, 0.55, segments]} />
                <meshStandardMaterial color={livery.secondary} roughness={0.3} metalness={0.3} />
              </mesh>
              <group
                position={[0, 0, -1.45]}
                ref={(node) => {
                  props.current[index] = node;
                }}
              >
                {Array.from({ length: 6 }, (_, blade) => (
                  <mesh key={blade} rotation={[0, 0, (blade / 6) * Math.PI * 2]} position={[0, 0, 0]}>
                    <boxGeometry args={[0.12, 2.4, 0.03]} />
                    <meshStandardMaterial color="#2b2f33" roughness={0.6} />
                  </mesh>
                ))}
              </group>
              {still ? null : (
                <mesh position={[0, 0, -1.46]} raycast={() => null}>
                  <circleGeometry args={[1.22, segments]} />
                  <meshBasicMaterial
                    color="#2b2f33"
                    transparent
                    opacity={0.12}
                    depthWrite={false}
                    side={DoubleSide}
                  />
                </mesh>
              )}
            </group>
          )}
        </group>
      ))}
    </>
  );
}

/** A soft shadow on an imaginary ground, so the aircraft sits in space instead of floating. */
function GroundShadow({ centre, length, span }: { centre: number; length: number; span: number }) {
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    if (context) {
      const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(10, 20, 60, 0.55)');
      gradient.addColorStop(0.55, 'rgba(10, 20, 60, 0.18)');
      gradient.addColorStop(1, 'rgba(10, 20, 60, 0)');
      context.fillStyle = gradient;
      context.fillRect(0, 0, 128, 128);
    }
    return new CanvasTexture(canvas);
  }, []);
  useEffect(
    () => () => {
      texture.dispose();
    },
    [texture],
  );
  return (
    <mesh position={[0, -2.6, centre]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
      <planeGeometry args={[span * 0.9, length * 1.05]} />
      <meshBasicMaterial map={texture} transparent depthWrite={false} />
    </mesh>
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
          <cylinderGeometry
            args={[radius * 1.01, radius * 1.01, length, segments, 1, true, -CROWN, 2 * CROWN]}
          />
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
