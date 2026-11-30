'use client';

import { useMemo } from 'react';
import { BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, SRGBColorSpace } from 'three';

import { brand } from '@/config/brand';

const CANVAS_W = 1024;
const CANVAS_H = 160;
/** Angles above the horizontal that the lettering covers, clear of the window row. */
const ARC_FROM = 0.17;
const ARC_TO = 0.85;

const cache = new Map<string, CanvasTexture>();

function titleTexture(text: string, colour: string): CanvasTexture {
  const key = `${text}|${colour}`;
  let texture = cache.get(key);
  if (!texture) {
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_W;
    canvas.height = CANVAS_H;
    const context = canvas.getContext('2d');
    if (context) {
      context.font = `800 ${CANVAS_H * 0.82}px system-ui, sans-serif`;
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillStyle = colour;
      context.fillText(text, CANVAS_W / 2, CANVAS_H / 2, CANVAS_W - 24);
    }
    texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    cache.set(key, texture);
  }
  return texture;
}

/** A curved strip on one side of the fuselage; text reads correctly from that side. */
function stripGeometry(side: 1 | -1, radius: number, length: number, centreZ: number): BufferGeometry {
  const steps = 8;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const v = i / steps;
    const angle = ARC_FROM + (ARC_TO - ARC_FROM) * v;
    for (const u of [0, 1]) {
      positions.push(
        side * radius * Math.cos(angle),
        radius * Math.sin(angle),
        centreZ - side * (u - 0.5) * length,
      );
      uvs.push(u, v);
    }
    if (i < steps) {
      const a = i * 2;
      index.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

/** The brand name painted along both sides of the cabin. */
export function AircraftTitles({
  radius,
  cabinLength,
  colour,
}: {
  radius: number;
  cabinLength: number;
  colour: string;
}) {
  const sides = useMemo(() => {
    const surface = radius * 1.006;
    const height = surface * (ARC_TO - ARC_FROM);
    const length = Math.min(cabinLength * 0.4, height * (CANVAS_W / CANVAS_H));
    return ([1, -1] as const).map((side) => stripGeometry(side, surface, length, -cabinLength * 0.29));
  }, [radius, cabinLength]);
  const map = titleTexture(brand.name.en.toUpperCase(), colour);

  return (
    <>
      {sides.map((geometry, i) => (
        <mesh key={i} geometry={geometry}>
          <meshBasicMaterial map={map} transparent depthWrite={false} side={DoubleSide} />
        </mesh>
      ))}
    </>
  );
}
