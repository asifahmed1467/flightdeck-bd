'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { Color, Vector2, type ShaderMaterial } from 'three';

import type { SkyPalette } from '@/features/three/sky';

import { FLOW } from './flight-path';

const vertex = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

/* Braided rivers are the zero lines of domain-warped waves; fields are hashed cells. */
const fragment = /* glsl */ `
  uniform vec3 land;
  uniform vec3 landAlt;
  uniform vec3 river;
  uniform vec3 sand;
  uniform vec3 haze;
  uniform vec3 sunColor;
  uniform vec2 offset;
  varying vec3 vWorld;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
  }

  void main() {
    vec2 p = (vWorld.xz - offset) * 0.055;
    vec2 w = vec2(noise(p * 0.8), noise(p * 0.8 + 7.3)) - 0.5;
    float trunk = abs(sin(p.x * 0.55 + w.x * 3.4 + sin(p.y * 0.35) * 1.6));
    float branch = abs(sin(p.y * 0.9 + p.x * 0.35 + w.y * 5.0));
    float width = 0.16 + 0.1 * noise(p * 0.4);
    float water = max(1.0 - smoothstep(width, width + 0.03, trunk), 1.0 - smoothstep(0.07, 0.1, branch));
    float bank = max(1.0 - smoothstep(width + 0.06, width + 0.14, trunk), 1.0 - smoothstep(0.12, 0.2, branch));

    vec3 col = mix(land, landAlt, smoothstep(0.35, 0.7, noise(p * 1.6)));
    #ifdef DETAIL
      vec2 cell = floor((p + w * 0.3) * 6.0);
      col *= 0.86 + 0.28 * hash(cell);
      col = mix(col, landAlt, step(0.82, hash(cell + 3.1)));
      col = mix(col, land * 0.62, step(0.72, noise(p * 5.0)) * 0.7);
    #endif
    col = mix(col, sand, bank);
    float ripple = noise(p * 14.0 + offset * 0.2);
    col = mix(col, river + sunColor * pow(ripple, 6.0) * 0.35, water);

    float dist = length(vWorld.xz - cameraPosition.xz);
    col = mix(col, haze, smoothstep(35.0, 230.0, dist));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/** The stylised river delta far below, scrolling under the aircraft. */
export function Delta({ sky, detail, speed }: { sky: SkyPalette; detail: boolean; speed: number }) {
  const material = useRef<ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      land: { value: new Color(sky.land) },
      landAlt: { value: new Color(sky.landAlt) },
      river: { value: new Color(sky.river) },
      sand: { value: new Color(sky.sand) },
      haze: { value: new Color(sky.haze) },
      sunColor: { value: new Color(sky.sun) },
      offset: { value: new Vector2() },
    }),
    [sky],
  );

  useFrame((_state, delta) => {
    const offset = material.current?.uniforms['offset']?.value as Vector2 | undefined;
    offset?.addScaledVector(FLOW, speed * Math.min(delta, 0.1));
  });

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -14, -120]}>
      <planeGeometry args={[800, 320]} />
      <shaderMaterial
        key={`${sky.land}${String(detail)}`}
        ref={material}
        uniforms={uniforms}
        vertexShader={vertex}
        fragmentShader={fragment}
        defines={detail ? { DETAIL: '' } : {}}
      />
    </mesh>
  );
}
