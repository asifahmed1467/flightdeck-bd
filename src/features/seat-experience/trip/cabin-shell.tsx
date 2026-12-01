'use client';

import { useEffect, useMemo } from 'react';
import { BackSide, DoubleSide, Path, Shape, ShapeGeometry, ExtrudeGeometry, type CanvasTexture } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { brand } from '@/config/brand';
import { fabricTexture } from '@/features/three/fabric-texture';

import type { Interior } from './interior-model';

const { cabin, suite } = brand;
export const WINDOW_Y = 1.07;
/** Windows sit a little ahead of the seat, as the passenger sees them. */
export const WINDOW_AHEAD = 0.34;

/** A cabin window's outline: a tall rectangle with generous corners. */
function outline<T extends Path>(path: T, w: number, h: number, r: number): T {
  const x = w / 2;
  const y = h / 2;
  path.moveTo(-x + r, -y);
  path.lineTo(x - r, -y);
  path.quadraticCurveTo(x, -y, x, -y + r);
  path.lineTo(x, y - r);
  path.quadraticCurveTo(x, y, x - r, y);
  path.lineTo(-x + r, y);
  path.quadraticCurveTo(-x, y, -x, y - r);
  path.lineTo(-x, -y + r);
  path.quadraticCurveTo(-x, -y, -x + r, -y);
  return path;
}

const PANE = { w: 0.27, h: 0.38, r: 0.12 };

function windowShapes() {
  const pane = new ShapeGeometry(outline(new Shape(), PANE.w, PANE.h, PANE.r), 24);
  // Shape UVs are in metres; the sky picture needs 0..1.
  const position = pane.getAttribute('position');
  const uv = pane.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, position.getX(i) / PANE.w + 0.5, position.getY(i) / PANE.h + 0.5);
  }
  const ring = (grow: number, inner: number, depth: number, bevel: number) => {
    const shape = outline(new Shape(), PANE.w + grow, PANE.h + grow, PANE.r + grow / 2);
    shape.holes.push(outline(new Path(), PANE.w + inner, PANE.h + inner, PANE.r + inner / 2));
    return new ExtrudeGeometry(shape, {
      depth,
      curveSegments: 24,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 4,
    });
  };
  return {
    pane,
    reveal: ring(0.09, 0.02, 0.012, 0.012),
    seal: ring(0.024, -0.004, 0.006, 0.004),
    surround: ring(0.2, 0.13, 0.004, 0.006),
  };
}

/** Floor, curved walls, ceiling with mood light, windows and luggage bins. */
export function CabinShell({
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
  const { halfWidth, front, back, aisles } = interior;
  const length = back - front;
  const middle = (front + back) / 2;
  const shapes = useMemo(() => windowShapes(), []);
  const bin = useMemo(() => new RoundedBoxGeometry(0.4, 0.24, 0.88, 3, 0.1), []);
  useEffect(
    () => () => {
      Object.values(shapes).forEach((geometry) => {
        geometry.dispose();
      });
      bin.dispose();
    },
    [shapes, bin],
  );
  const bins = Array.from({ length: Math.ceil(length / 0.9) }, (_, i) => front + 0.45 + i * 0.9);
  // Windows every 80 cm along both walls, with one exactly beside the passenger.
  const windows = Array.from({ length: Math.ceil(length / 0.8) + 2 }, (_, i) => {
    const first = Math.ceil((front + WINDOW_AHEAD) / 0.8);
    return (first + i - 1) * 0.8 - WINDOW_AHEAD;
  }).filter((z) => z > front + 0.2 && z < back - 0.2);
  const ownSide = side === 'left' ? -1 : 1;
  const mood = night ? suite.brass : suite.lamp;

  return (
    <group>
      <mesh position={[0, -0.03, middle]}>
        <boxGeometry args={[halfWidth * 2, 0.06, length]} />
        <meshStandardMaterial color={cabin.floor} map={fabricTexture()} roughness={1} />
      </mesh>
      {aisles.map((x) =>
        [-0.2, 0.2].map((offset) => (
          <mesh key={`${String(x)}:${String(offset)}`} position={[x + offset, 0.004, middle]}>
            <boxGeometry args={[0.012, 0.004, length]} />
            <meshBasicMaterial color={suite.lamp} toneMapped={false} />
          </mesh>
        )),
      )}

      {[-1, 1].map((wall) => (
        <group key={wall}>
          <mesh position={[wall * halfWidth, 0.78, middle]} rotation={[0, (-wall * Math.PI) / 2, 0]}>
            <planeGeometry args={[length, 1.6]} />
            <meshStandardMaterial color={cabin.wall} roughness={0.55} side={DoubleSide} />
          </mesh>
          {/* A darker lower panel along the floor. */}
          <mesh position={[wall * (halfWidth - 0.012), 0.22, middle]}>
            <boxGeometry args={[0.02, 0.44, length]} />
            <meshStandardMaterial color={cabin.trim} roughness={0.7} />
          </mesh>
          {windows.map((z) => (
            <group
              key={z}
              position={[wall * (halfWidth - 0.004), WINDOW_Y, z]}
              rotation={[0, (-wall * Math.PI) / 2, 0]}
            >
              <mesh geometry={shapes.pane} position={[0, 0, 0.002]}>
                <meshBasicMaterial
                  map={wall === ownSide && Math.abs(z + WINDOW_AHEAD) < 0.01 ? ownWindow : otherWindow}
                  toneMapped={false}
                />
              </mesh>
              <mesh geometry={shapes.seal}>
                <meshStandardMaterial color={suite.screen} roughness={0.5} />
              </mesh>
              <mesh geometry={shapes.reveal} position={[0, 0, 0.004]}>
                <meshStandardMaterial color={cabin.panel} roughness={0.3} />
              </mesh>
              <mesh geometry={shapes.surround}>
                <meshStandardMaterial color={cabin.panel} roughness={0.5} />
              </mesh>
              {/* The shade, drawn up into its slot, with its grip. */}
              <mesh position={[0, PANE.h / 2 - 0.025, 0.012]}>
                <boxGeometry args={[PANE.w * 0.72, 0.05, 0.008]} />
                <meshStandardMaterial color={cabin.wall} roughness={0.4} />
              </mesh>
              <mesh position={[0, PANE.h / 2 - 0.052, 0.02]}>
                <boxGeometry args={[0.07, 0.014, 0.014]} />
                <meshStandardMaterial color={cabin.trim} roughness={0.35} metalness={0.2} />
              </mesh>
            </group>
          ))}
          {/* Panel joints. */}
          {windows.map((z) => (
            <mesh key={z} position={[wall * (halfWidth - 0.003), 0.95, z + 0.4]}>
              <boxGeometry args={[0.004, 1.2, 0.006]} />
              <meshStandardMaterial color={cabin.trim} />
            </mesh>
          ))}
          {bins.map((z) => (
            <group key={z} position={[wall * (halfWidth - 0.2), 1.66, z]}>
              <mesh geometry={bin} rotation={[0, 0, wall * 0.3]}>
                <meshStandardMaterial color={cabin.panel} roughness={0.28} metalness={0.05} />
              </mesh>
              <mesh position={[-wall * 0.17, -0.1, 0]}>
                <boxGeometry args={[0.025, 0.018, 0.14]} />
                <meshStandardMaterial color={cabin.trim} metalness={0.6} roughness={0.3} />
              </mesh>
            </group>
          ))}
          {/* Reading lights and air vents over each place. */}
          {bins.map((z) => (
            <group key={z} position={[wall * (halfWidth - 0.34), 1.515, z]} rotation={[0, 0, wall * 0.3]}>
              <mesh>
                <boxGeometry args={[0.13, 0.012, 0.34]} />
                <meshStandardMaterial color={cabin.trim} roughness={0.45} />
              </mesh>
              {[-0.09, 0, 0.09].map((offset) => (
                <mesh key={offset} position={[0, -0.009, offset]} rotation={[Math.PI / 2, 0, 0]}>
                  <circleGeometry args={[0.017, 16]} />
                  <meshBasicMaterial color={offset === 0 ? suite.lamp : suite.shell} toneMapped={false} />
                </mesh>
              ))}
            </group>
          ))}
          {/* Mood light washing out from behind the bins. */}
          <mesh position={[wall * (halfWidth - 0.45), 1.8, middle]}>
            <boxGeometry args={[0.07, 0.012, length]} />
            <meshBasicMaterial color={mood} toneMapped={false} />
          </mesh>
          <mesh position={[wall * (halfWidth - 0.02), 1.47, middle]}>
            <boxGeometry args={[0.012, 0.014, length]} />
            <meshBasicMaterial color={mood} toneMapped={false} />
          </mesh>
        </group>
      ))}

      <mesh position={[0, 1.54, middle]} rotation={[-Math.PI / 2, 0, 0]} scale={[1, 1, 0.5]}>
        <cylinderGeometry args={[halfWidth, halfWidth, length, segments, 1, true, -Math.PI / 2, Math.PI]} />
        <meshStandardMaterial
          color={cabin.panel}
          emissive={cabin.panel}
          emissiveIntensity={night ? 0.28 : 0.2}
          roughness={0.75}
          side={BackSide}
        />
      </mesh>
      {/* The walls closing the visible length of cabin. */}
      {[front, back].map((z) => (
        <mesh key={z} position={[0, 1.4, z]}>
          <planeGeometry args={[halfWidth * 2, 3]} />
          <meshStandardMaterial color={cabin.trim} roughness={0.7} side={DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}
