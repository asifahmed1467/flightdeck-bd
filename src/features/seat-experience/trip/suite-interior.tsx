'use client';

import { useEffect, useMemo } from 'react';
import { DoubleSide, type CanvasTexture } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { brand } from '@/config/brand';
import { fabricTexture } from '@/features/three/fabric-texture';

import type { Interior } from './interior-model';

const { suite } = brand;
/** The suite's footprint, in metres. The passenger sits at z = 0 facing -z. */
export const SUITE = { front: -1.55, back: 0.6, width: 1.3, wall: 1.32 } as const;

type Vec = [number, number, number];

function Block({
  size,
  at,
  colour,
  radius = 0.015,
  roughness = 0.5,
  metalness = 0,
  fabric = false,
}: {
  size: Vec;
  at: Vec;
  colour: string;
  radius?: number;
  roughness?: number;
  metalness?: number;
  fabric?: boolean;
}) {
  const [w, h, d] = size;
  const geometry = useMemo(
    () => new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, Math.min(w, h, d) * 0.45)),
    [w, h, d, radius],
  );
  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );
  return (
    <mesh geometry={geometry} position={at}>
      <meshStandardMaterial
        color={colour}
        roughness={roughness}
        metalness={metalness}
        map={fabric ? fabricTexture() : null}
      />
    </mesh>
  );
}

/** A table lamp: brass foot and stem under a glowing shade. */
function Lamp({ at }: { at: Vec }) {
  return (
    <group position={at}>
      <mesh position={[0, 0.008, 0]}>
        <cylinderGeometry args={[0.065, 0.075, 0.016, 32]} />
        <meshStandardMaterial color={suite.brass} metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.1, 0]}>
        <cylinderGeometry args={[0.009, 0.012, 0.18, 16]} />
        <meshStandardMaterial color={suite.brass} metalness={0.9} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.245, 0]}>
        <cylinderGeometry args={[0.07, 0.105, 0.13, 32, 1, true]} />
        <meshBasicMaterial color={suite.lamp} side={DoubleSide} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 0.25, 0]} color={suite.brass} intensity={0.55} distance={2.2} />
    </group>
  );
}

/**
 * A private suite: wood partitions, padded wall panels, a moving-map screen, a footstool,
 * a side table with its lamp, and a sliding door left open to the aisle.
 */
export function SuiteInterior({
  interior,
  side,
  screen,
}: {
  interior: Interior;
  side: 'left' | 'right';
  screen: CanvasTexture;
}) {
  // -1: window wall on the left. `s` mirrors everything for the other side of the cabin.
  const s = side === 'left' ? -1 : 1;
  const centre = interior.x;
  const outer = s * (interior.halfWidth - 0.03);
  const inner = centre - s * (SUITE.width / 2);
  const width = Math.abs(outer - inner);
  const middle = (outer + inner) / 2;
  const depth = SUITE.back - SUITE.front;
  const centreZ = (SUITE.back + SUITE.front) / 2;

  return (
    <group>
      {/* Wall ahead, with a brass cap and the screen. */}
      <Block
        size={[width, SUITE.wall, 0.07]}
        at={[middle, SUITE.wall / 2, SUITE.front]}
        colour={suite.wood}
        roughness={0.35}
      />
      <Block
        size={[width, 0.025, 0.09]}
        at={[middle, SUITE.wall + 0.012, SUITE.front]}
        colour={suite.brass}
        metalness={0.85}
        roughness={0.3}
      />
      <Block
        size={[0.68, 0.44, 0.03]}
        at={[centre, 0.93, SUITE.front + 0.045]}
        colour={suite.screen}
        roughness={0.2}
      />
      <mesh position={[centre, 0.93, SUITE.front + 0.062]}>
        <planeGeometry args={[0.64, 0.4]} />
        <meshBasicMaterial map={screen} toneMapped={false} />
      </mesh>
      {/* The recess below the screen and the footstool in it. */}
      <Block
        size={[0.78, 0.6, 0.04]}
        at={[centre, 0.36, SUITE.front + 0.04]}
        colour={suite.quilt}
        radius={0.1}
        fabric
      />
      <Block
        size={[0.5, 0.26, 0.42]}
        at={[centre, 0.15, SUITE.front + 0.3]}
        colour={suite.leather}
        radius={0.07}
        roughness={0.55}
      />
      <Block
        size={[0.48, 0.09, 0.4]}
        at={[centre, 0.32, SUITE.front + 0.3]}
        colour={suite.cushion}
        radius={0.045}
        roughness={0.9}
        fabric
      />

      {/* Window side: padded panels below the window, a wood rail, the table and lamp. */}
      {[0.14, 0.34, 0.54].map((y) => (
        <Block
          key={y}
          size={[0.08, 0.19, depth - 0.1]}
          at={[outer - s * 0.04, y, centreZ]}
          colour={suite.quilt}
          radius={0.04}
          roughness={0.95}
          fabric
        />
      ))}
      <Block
        size={[0.1, 0.045, depth]}
        at={[outer - s * 0.05, 0.665, centreZ]}
        colour={suite.wood}
        roughness={0.3}
      />
      <Block
        size={[0.32, 0.5, 0.62]}
        at={[outer - s * 0.2, 0.25, -0.98]}
        colour={suite.wood}
        radius={0.05}
        roughness={0.35}
      />
      <Block
        size={[0.34, 0.025, 0.64]}
        at={[outer - s * 0.2, 0.515, -0.98]}
        colour={suite.woodDark}
        roughness={0.25}
      />
      <Lamp at={[outer - s * 0.2, 0.527, -1.08]} />

      {/* Aisle side: partitions fore and aft of the doorway, and the door slid partly across. */}
      <Block
        size={[0.07, SUITE.wall, 0.62]}
        at={[inner, SUITE.wall / 2, SUITE.front + 0.31]}
        colour={suite.woodDark}
        roughness={0.35}
      />
      <Block
        size={[0.045, SUITE.wall + 0.1, 0.4]}
        at={[inner + s * 0.05, (SUITE.wall + 0.1) / 2, SUITE.front + 0.74]}
        colour={suite.wood}
        roughness={0.25}
      />
      <Block
        size={[0.02, 0.24, 0.018]}
        at={[inner + s * 0.082, 0.82, SUITE.front + 0.9]}
        colour={suite.brass}
        metalness={0.9}
        roughness={0.25}
      />
      <Block
        size={[0.07, SUITE.wall, 0.75]}
        at={[inner, SUITE.wall / 2, SUITE.back - 0.375]}
        colour={suite.woodDark}
        roughness={0.35}
      />
      {[SUITE.front + 0.31, SUITE.back - 0.375].map((z, i) => (
        <Block
          key={z}
          size={[0.085, 0.022, i === 0 ? 0.62 : 0.75]}
          at={[inner, SUITE.wall + 0.011, z]}
          colour={suite.brass}
          metalness={0.85}
          roughness={0.3}
        />
      ))}
      {/* Padding on the aisle partition and the wall behind. */}
      <Block
        size={[0.05, 0.5, 0.6]}
        at={[inner + s * 0.05, 0.55, SUITE.back - 0.4]}
        colour={suite.quilt}
        radius={0.025}
        fabric
      />
      <Block
        size={[width, SUITE.wall, 0.07]}
        at={[middle, SUITE.wall / 2, SUITE.back]}
        colour={suite.wood}
        roughness={0.35}
      />

      {/* Your seat: a wide leather lounger with armrests and a pillow. */}
      <Block
        size={[0.66, 0.2, 0.62]}
        at={[centre, 0.32, 0.12]}
        colour={suite.leather}
        radius={0.08}
        roughness={0.5}
      />
      <Block
        size={[0.66, 0.72, 0.16]}
        at={[centre, 0.72, 0.44]}
        colour={suite.leather}
        radius={0.08}
        roughness={0.5}
      />
      {[-0.39, 0.39].map((x) => (
        <Block
          key={x}
          size={[0.1, 0.09, 0.6]}
          at={[centre + x, 0.54, 0.14]}
          colour={suite.woodDark}
          radius={0.035}
          roughness={0.3}
        />
      ))}
      <Block
        size={[0.4, 0.22, 0.1]}
        at={[centre, 0.9, 0.32]}
        colour={suite.quilt}
        radius={0.05}
        roughness={0.95}
        fabric
      />
      <pointLight position={[centre, 1.35, -0.7]} color={suite.lamp} intensity={0.45} distance={2.6} />
    </group>
  );
}
