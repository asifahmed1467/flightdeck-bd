'use client';

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, type Group, type Mesh } from 'three';

import type { Livery } from '@/config/liveries';

import { liveryTexture, liveryTextureLoaded } from '../livery-texture';

import { AircraftTitles } from './aircraft-titles';

import { FUSELAGE_RADIUS as R, finGeometry, panelGeometry, shapeSpecs, type AircraftShape } from './geometry';

export interface ProceduralAircraftProps {
  shape: AircraftShape;
  livery: Livery;
  /** Radial segments for round parts (quality tier). */
  segments?: number;
  /** Cabin length relative to the base shape (see cabinStretch). */
  stretch?: number;
  /** Spin propellers and blink the strobe. */
  animate?: boolean;
  /** Red/green wing-tip lights and a white strobe (dawn, dusk, night). */
  navLights?: boolean;
  /** Use cheaper Lambert shading (low tier). */
  lowCost?: boolean;
}

/**
 * Original, unbranded procedural aircraft built from shared parts. Nose
 * points to -z, up is +y, the right wing is +x. Any livery fits any shape.
 */
export function ProceduralAircraft({
  shape,
  livery,
  segments = 24,
  stretch = 1,
  animate = true,
  navLights = false,
  lowCost = false,
}: ProceduralAircraftProps) {
  const spec = shapeSpecs[shape];
  const L = spec.cabinLength * stretch;
  /** The tail moves back with a longer cabin. */
  const finZ = spec.fin.zFront + (L - spec.cabinLength) / 2;

  const geo = useMemo(() => {
    const wing = panelGeometry(spec.wing.planform, spec.wing.thickness, true);
    const s = spec.stabiliser;
    const stab = panelGeometry(
      [
        [0, s.rootChord / 2],
        [s.span, s.tipChord / 2 - 0.3],
        [s.span, -s.tipChord / 2 - 0.3],
        [0, -s.rootChord / 2],
      ],
      0.05,
      true,
    );
    return { wing, stab, fin: finGeometry() };
  }, [spec]);

  const invalidate = useThree((state) => state.invalidate);
  useEffect(() => {
    const { fuselage, tail } = livery.texture;
    void Promise.all([liveryTextureLoaded(fuselage), liveryTextureLoaded(tail)]).then(() => {
      invalidate();
    });
  }, [livery, invalidate]);

  const fuselageMap = liveryTexture(livery.texture.fuselage);
  const tailMap = liveryTexture(livery.texture.tail);
  const wingTipX = spec.wing.planform[1]?.[0] ?? 4;

  const Material = lowCost ? 'meshLambertMaterial' : 'meshStandardMaterial';
  const finTop = R * 0.55 + spec.fin.height;

  return (
    <group>
      {/* Cabin: open cylinder carrying the livery wrap; u = 0 faces up. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[R, R, L, segments, 1, true]} />
        <Material map={fuselageMap} roughness={0.3} metalness={0.25} />
      </mesh>

      <AircraftTitles radius={R} cabinLength={L} colour={livery.primary} />

      {/* Nose cone and cockpit glazing. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -L / 2]} scale={[1, 2.1, 0.96]}>
        <sphereGeometry args={[R, segments, Math.max(8, segments / 2), 0, Math.PI * 2, 0, Math.PI / 2]} />
        <Material color={livery.body} roughness={0.3} metalness={0.25} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, -L / 2]} scale={[1.005, 2.1, 0.965]}>
        {/* Only across the top: a windscreen, not a ring around the nose. */}
        <sphereGeometry
          args={[R, segments, 6, Math.PI / 2 - 1, 2, Math.PI * 0.2, Math.PI * 0.14]}
        />
        <Material color={livery.window} roughness={0.2} metalness={0.3} side={DoubleSide} />
      </mesh>

      {/* Upswept tail cone. */}
      <mesh position={[0, R * 0.22, L / 2 + 0.85]} rotation={[Math.PI / 2 - 0.12, 0, 0]}>
        <cylinderGeometry args={[R * 0.22, R, 1.7, segments, 1, true]} />
        <Material color={livery.body} roughness={0.3} metalness={0.25} side={DoubleSide} />
      </mesh>
      <mesh position={[0, R * 0.42, L / 2 + 1.7]}>
        <sphereGeometry args={[R * 0.22, Math.max(8, segments / 2), 6]} />
        <Material color={livery.body} roughness={0.45} />
      </mesh>

      {/* Wings (mirrored). */}
      {[1, -1].map((side) => (
        <mesh
          key={`wing${side}`}
          geometry={geo.wing}
          position={[0, spec.wing.y, spec.wing.z]}
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[side, 1, 1]}
        >
          <Material color={livery.body} roughness={0.5} metalness={0.15} />
        </mesh>
      ))}

      {/* Belly fairing where the wing meets the body. */}
      <mesh
        position={[0, spec.wing.y * 0.82, spec.wing.z - 0.1]}
        scale={[1.5, shape === 'jet' ? 0.5 : 0.38, 3.4]}
      >
        <sphereGeometry args={[R * 0.62, segments, 10]} />
        <Material color={livery.body} roughness={0.35} metalness={0.2} />
      </mesh>

      {shape === 'jet'
        ? [1, -1].map((side) => (
            // Upturned wing tips.
            <mesh
              key={`tip${side}`}
              position={[side * (wingTipX + 0.05), spec.wing.y + 0.2, spec.wing.z + 1.12]}
              rotation={[-0.45, 0, -side * 0.28]}
            >
              <boxGeometry args={[0.035, 0.46, 0.2]} />
              <Material color={livery.primary} roughness={0.35} metalness={0.2} />
            </mesh>
          ))
        : null}

      {/* Vertical fin with the livery tail texture. */}
      <mesh
        geometry={geo.fin}
        position={[0, R * 0.55, finZ]}
        rotation={[0, -Math.PI / 2, 0]}
        scale={[spec.fin.length, spec.fin.height, 0.08]}
      >
        <Material map={tailMap} roughness={0.5} />
      </mesh>

      {/* Horizontal stabilisers: on top of the fin (T-tail) or on the tail cone. */}
      {[1, -1].map((side) => (
        <mesh
          key={`stab${side}`}
          geometry={geo.stab}
          position={
            spec.stabiliser.tTail
              ? [0, finTop - 0.02, finZ + spec.fin.length * 0.75]
              : [0, R * 0.35, L / 2 + 1.2]
          }
          rotation={[-Math.PI / 2, 0, 0]}
          scale={[side, 1, 1]}
        >
          <Material color={spec.stabiliser.tTail ? livery.primary : livery.body} roughness={0.5} />
        </mesh>
      ))}

      {shape === 'turboprop' ? (
        <Turboprops
          livery={livery}
          segments={segments}
          animate={animate}
          wingY={spec.wing.y}
          wingZ={spec.wing.z}
          Material={Material}
        />
      ) : (
        <Turbofans
          livery={livery}
          segments={segments}
          wingY={spec.wing.y}
          wingZ={spec.wing.z}
          Material={Material}
        />
      )}

      {navLights ? (
        <NavLights tipX={wingTipX} y={spec.wing.y} z={spec.wing.z} tailZ={L / 2 + 1.75} animate={animate} />
      ) : null}
    </group>
  );
}

type MaterialTag = 'meshLambertMaterial' | 'meshStandardMaterial';

interface EngineProps {
  livery: Livery;
  segments: number;
  wingY: number;
  wingZ: number;
  Material: MaterialTag;
}

function Turboprops({
  livery,
  segments,
  animate,
  wingY,
  wingZ,
  Material,
}: EngineProps & { animate: boolean }) {
  const props = useRef<(Group | null)[]>([]);
  useFrame((_state, delta) => {
    if (!animate) return;
    for (const prop of props.current) if (prop) prop.rotation.z += delta * 28;
  });

  return (
    <>
      {[1.55, -1.55].map((x, index) => (
        <group key={x} position={[x, wingY - 0.1, wingZ - 0.2]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.17, 0.13, 1.7, Math.max(8, segments / 2)]} />
            <Material color={livery.engine} roughness={0.5} metalness={0.2} />
          </mesh>
          <mesh position={[0, 0, -0.95]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.12, 0.3, Math.max(8, segments / 2)]} />
            <Material color={livery.secondary} roughness={0.4} />
          </mesh>
          <group
            ref={(node) => {
              props.current[index] = node;
            }}
            position={[0, 0, -0.9]}
          >
            {Array.from({ length: 6 }, (_, blade) => (
              <mesh key={blade} rotation={[0, 0, (blade / 6) * Math.PI * 2]} position={[0, 0, 0]}>
                <boxGeometry args={[0.07, 1.25, 0.02]} />
                <Material color="#2b2f33" roughness={0.6} />
              </mesh>
            ))}
          </group>
          {/* Soft disc so spinning blades read as motion, not flicker. */}
          {animate ? (
            <mesh position={[0, 0, -0.91]}>
              <circleGeometry args={[0.64, segments]} />
              <meshBasicMaterial
                color="#2b2f33"
                transparent
                opacity={0.12}
                depthWrite={false}
                side={DoubleSide}
              />
            </mesh>
          ) : null}
        </group>
      ))}
    </>
  );
}

function Turbofans({ livery, segments, wingY, wingZ, Material }: EngineProps) {
  return (
    <>
      {[1.75, -1.75].map((x) => (
        <group key={x} position={[x, wingY - 0.42, wingZ - 0.75]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.3, 0.26, 1.2, segments, 1, true]} />
            <Material color={livery.engine} roughness={0.45} metalness={0.25} side={DoubleSide} />
          </mesh>
          {/* Polished intake lip, exhaust nozzle and spinner. */}
          <mesh position={[0, 0, -0.6]}>
            <torusGeometry args={[0.295, 0.028, 8, segments]} />
            <meshStandardMaterial color="#c9ced3" roughness={0.2} metalness={0.9} />
          </mesh>
          <mesh position={[0, 0, 0.72]} rotation={[Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.17, 0.42, segments]} />
            <meshStandardMaterial color="#6d7379" roughness={0.35} metalness={0.8} />
          </mesh>
          <mesh position={[0, 0, -0.64]} rotation={[-Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.08, 0.16, segments]} />
            <meshStandardMaterial color="#c9ced3" roughness={0.25} metalness={0.8} />
          </mesh>
          <mesh position={[0, 0, -0.58]}>
            <circleGeometry args={[0.29, segments]} />
            <Material color="#24282c" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0.3, 0.1]}>
            <boxGeometry args={[0.06, 0.3, 0.7]} />
            <Material color={livery.engine} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function NavLights({
  tipX,
  y,
  z,
  tailZ,
  animate,
}: {
  tipX: number;
  y: number;
  z: number;
  tailZ: number;
  animate: boolean;
}) {
  const strobe = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    if (!animate || !strobe.current) return;
    strobe.current.visible = clock.elapsedTime % 1.4 < 0.08;
  });
  return (
    <>
      <mesh position={[tipX, y + 0.05, z]}>
        <sphereGeometry args={[0.06, 8, 6]} />
        <meshBasicMaterial color="#39ff7a" toneMapped={false} />
      </mesh>
      <mesh position={[-tipX, y + 0.05, z]}>
        <sphereGeometry args={[0.06, 8, 6]} />
        <meshBasicMaterial color="#ff3b3b" toneMapped={false} />
      </mesh>
      <mesh ref={strobe} position={[0, R * 0.45, tailZ]}>
        <sphereGeometry args={[0.07, 8, 6]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
    </>
  );
}
