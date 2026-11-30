'use client';

import { useMemo } from 'react';
import { BackSide, Color, Vector3 } from 'three';

import type { SkyPalette } from '@/features/three/sky';

/** Direction of the sun/moon. The camera looks down -z. */
export function sunDirection(sky: SkyPalette): Vector3 {
  const el = (sky.sunElevation * Math.PI) / 180;
  const az = (sky.sunAzimuth * Math.PI) / 180;
  return new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
}

const vertex = /* glsl */ `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragment = /* glsl */ `
  uniform vec3 zenith;
  uniform vec3 horizon;
  uniform vec3 haze;
  uniform vec3 sunColor;
  uniform vec3 sunDir;
  uniform float stars;
  varying vec3 vDir;

  float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }

  void main() {
    vec3 d = normalize(vDir);
    vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.45, d.y));
    col = mix(haze, col, smoothstep(-0.06, 0.07, d.y));
    float s = max(dot(d, sunDir), 0.0);
    col += sunColor * (smoothstep(0.9993, 0.9996, s) + pow(s, 160.0) * 0.35 + pow(s, 8.0) * 0.12);
    if (stars > 0.5 && d.y > 0.02) {
      vec3 p = d * 220.0;
      vec3 cell = floor(p);
      float dot_ = 1.0 - smoothstep(0.12, 0.38, length(fract(p) - 0.5));
      col += vec3(step(0.985, hash(cell)) * dot_ * (0.5 + hash(cell + 1.0))) * smoothstep(0.02, 0.2, d.y);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export function SkyDome({ sky }: { sky: SkyPalette }) {
  const uniforms = useMemo(
    () => ({
      zenith: { value: new Color(sky.zenith) },
      horizon: { value: new Color(sky.horizon) },
      haze: { value: new Color(sky.haze) },
      sunColor: { value: new Color(sky.sun) },
      sunDir: { value: sunDirection(sky) },
      stars: { value: sky.stars ? 1 : 0 },
    }),
    [sky],
  );
  return (
    <mesh frustumCulled={false}>
      <sphereGeometry args={[400, 32, 20]} />
      <shaderMaterial
        key={sky.zenith}
        uniforms={uniforms}
        vertexShader={vertex}
        fragmentShader={fragment}
        side={BackSide}
        depthWrite={false}
      />
    </mesh>
  );
}
