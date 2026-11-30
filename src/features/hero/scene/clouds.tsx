'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import {
  Color,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  PlaneGeometry,
  Vector2,
  type ShaderMaterial,
} from 'three';

import type { SkyPalette } from '@/features/three/sky';

import { FLOW } from './flight-path';

/** Clouds wrap inside this box around the origin. */
const BOX = { x: 90, z: 90 };

/** Deterministic pseudo-random numbers: the same sky on every visit. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function cloudGeometry(clusters: number, puffs: number): InstancedBufferGeometry {
  const next = random(71);
  const count = clusters * puffs;
  const centre = new Float32Array(count * 3);
  const shape = new Float32Array(count * 4); // local x, local y, size, seed
  for (let c = 0; c < clusters; c += 1) {
    const x = (next() - 0.5) * BOX.x;
    const z = (next() - 0.5) * BOX.z - 16;
    // Most clouds sit below the aircraft; a few drift above and behind it.
    const y = c % 4 === 0 ? 4 + next() * 6 : -4 - next() * 6;
    const scale = 1.4 + next() * 2.2;
    for (let p = 0; p < puffs; p += 1) {
      const i = c * puffs + p;
      centre.set([x, y, z], i * 3);
      const spread = (p / Math.max(1, puffs - 1) - 0.5) * 2;
      const lift = (1 - spread * spread) * 0.5 * next();
      shape.set(
        [
          spread * scale * 1.5 + (next() - 0.5),
          lift * scale,
          scale * (1.3 - Math.abs(spread) * 0.55),
          next() * 40,
        ],
        i * 4,
      );
    }
  }
  const quad = new PlaneGeometry(2, 2);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.getAttribute('position'));
  geometry.setAttribute('centre', new InstancedBufferAttribute(centre, 3));
  geometry.setAttribute('shape', new InstancedBufferAttribute(shape, 4));
  geometry.instanceCount = count;
  return geometry;
}

const vertex = /* glsl */ `
  attribute vec3 centre;
  attribute vec4 shape;
  uniform vec2 offset;
  uniform vec2 box;
  varying vec2 vUv;
  varying float vSeed;
  varying float vFade;
  void main() {
    vUv = position.xy;
    vSeed = shape.w;
    vec3 c = centre;
    c.x = mod(c.x + offset.x + box.x * 0.5, box.x) - box.x * 0.5;
    c.z = mod(c.z + offset.y + box.y * 0.5 + 16.0, box.y) - box.y * 0.5 - 16.0;
    vec4 mv = viewMatrix * vec4(c, 1.0);
    // Billboard: expand in view space. Fade near the wrap edges and close to the lens.
    mv.xy += shape.xy + position.xy * shape.z * vec2(1.25, 0.85);
    vec2 edge = 1.0 - smoothstep(box * 0.36, box * 0.5, abs(vec2(c.x, c.z + 16.0)));
    vFade = edge.x * edge.y * smoothstep(5.0, 14.0, -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const fragment = /* glsl */ `
  uniform vec3 lit;
  uniform vec3 shade;
  varying vec2 vUv;
  varying float vSeed;
  varying float vFade;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
  }
  void main() {
    vec2 q = vUv * 2.2 + vSeed;
    float n = noise(q) * 0.65 + noise(q * 2.3) * 0.35;
    float density = smoothstep(1.0, 0.15, length(vUv) + (n - 0.5) * 0.85);
    float alpha = density * 0.82 * vFade;
    if (alpha < 0.01) discard;
    vec3 col = mix(shade, lit, smoothstep(-0.7, 0.6, vUv.y + (n - 0.5)));
    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

/**
 * Volumetric-looking cumulus: clusters of noise-shaded billboards, lit from
 * above, drawn in one instanced call and streaming past the aircraft.
 */
export function Clouds({
  sky,
  clusters,
  puffs,
  speed,
}: {
  sky: SkyPalette;
  clusters: number;
  puffs: number;
  speed: number;
}) {
  const geometry = useMemo(() => cloudGeometry(clusters, puffs), [clusters, puffs]);
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      lit: { value: new Color(sky.cloud) },
      shade: { value: new Color(sky.cloudShade) },
      offset: { value: new Vector2() },
      box: { value: new Vector2(BOX.x, BOX.z) },
    }),
    [sky],
  );

  useFrame((_state, delta) => {
    const offset = material.current?.uniforms['offset']?.value as Vector2 | undefined;
    offset?.addScaledVector(FLOW, speed * Math.min(delta, 0.1));
  });

  return (
    <mesh geometry={geometry} frustumCulled={false}>
      <shaderMaterial
        key={sky.cloud}
        ref={material}
        uniforms={uniforms}
        vertexShader={vertex}
        fragmentShader={fragment}
        transparent
        depthWrite={false}
      />
    </mesh>
  );
}
