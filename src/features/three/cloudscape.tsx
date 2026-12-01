'use client';

import { Environment, Lightformer } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BackSide,
  CanvasTexture,
  Color,
  MathUtils,
  SRGBColorSpace,
  Vector3,
  type Group,
  type Sprite,
} from 'three';

import type { SkyPalette } from './sky';

interface Props {
  palette: SkyPalette;
  /** Cloud clusters (quality tier). */
  clusters: number;
  /** Puffs per cluster (quality tier). */
  puffs: number;
  /** No drifting (reduced motion). */
  still: boolean;
  /** Height of the cloud tops. */
  level: number;
  /** Size of the world: scales cloud spread and size. */
  scale?: number;
}

/** Radius of the sky dome; keep the camera's far plane beyond it. */
export const SKY_RADIUS = 320;

/** A repeatable pseudo-random number in [0, 1), so every visit draws the same sky. */
const noise = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

const vertexShader = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 uZenith;
  uniform vec3 uHorizon;
  uniform vec3 uHaze;
  uniform vec3 uSun;
  uniform vec3 uSunDirection;
  varying vec3 vDirection;
  void main() {
    vec3 d = normalize(vDirection);
    float up = clamp(d.y, 0.0, 1.0);
    vec3 colour = mix(uHorizon, uZenith, pow(up, 0.55));
    // Below the horizon: haze deepening towards the sea of cloud.
    colour = mix(colour, mix(uHaze, uZenith, clamp(-d.y * 1.4, 0.0, 0.75)), smoothstep(0.0, -0.12, d.y));
    float facing = max(dot(d, uSunDirection), 0.0);
    colour += uSun * (pow(facing, 900.0) * 1.4 + pow(facing, 24.0) * 0.32 + pow(facing, 4.0) * 0.1);
    gl_FragColor = vec4(colour, 1.0);
    #include <colorspace_fragment>
  }
`;

/** One soft, lumpy puff: lit on top, shaded underneath. */
function puffTexture(light: string, shade: string): CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    for (let i = 0; i < 38; i++) {
      const spread = noise(i + 1);
      const x = size / 2 + (noise(i + 40) - 0.5) * size * 0.55;
      const y = size / 2 + (spread - 0.5) * size * 0.32;
      const r = size * (0.1 + noise(i + 80) * 0.14);
      const tint = new Color(light).lerp(new Color(shade), MathUtils.clamp(spread * 1.25 - 0.2, 0, 1));
      const rgb = tint.getStyle(SRGBColorSpace).replace(/^rgb\(|\)$/g, '');
      const fade = context.createRadialGradient(x, y, 0, x, y, r);
      fade.addColorStop(0, `rgba(${rgb},0.55)`);
      fade.addColorStop(0.6, `rgba(${rgb},0.25)`);
      fade.addColorStop(1, `rgba(${rgb},0)`);
      context.fillStyle = fade;
      context.fillRect(0, 0, size, size);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * Above the weather: a sky dome with a sun, a drifting sea of cloud below, and soft
 * reflections so paint and glass pick up the sky. Everything is drawn in code.
 */
export function Cloudscape({ palette, clusters, puffs, still, level, scale = 1 }: Props) {
  const sun = useMemo(() => {
    const elevation = MathUtils.degToRad(Math.max(4, palette.sunElevation));
    const azimuth = MathUtils.degToRad(palette.sunAzimuth);
    return new Vector3(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      -Math.cos(azimuth) * Math.cos(elevation),
    );
  }, [palette]);
  const uniforms = useMemo(
    () => ({
      uZenith: { value: new Color(palette.zenith) },
      uHorizon: { value: new Color(palette.horizon) },
      uHaze: { value: new Color(palette.haze) },
      uSun: { value: new Color(palette.sun) },
      uSunDirection: { value: sun },
    }),
    [palette, sun],
  );
  const texture = useMemo(() => puffTexture(palette.cloud, palette.cloudShade), [palette]);
  useEffect(
    () => () => {
      texture.dispose();
    },
    [texture],
  );

  const depth = 220 * scale;
  const cloud = useMemo(
    () =>
      Array.from({ length: clusters * puffs * 3 }, (_, i) => {
        const group = Math.floor(i / puffs);
        const size = (9 + noise(i + 7) * 14) * scale;
        return {
          x: (noise(group + 3) - 0.5) * 200 * scale + (noise(i + 11) - 0.5) * 16 * scale,
          y: level - noise(group + 19) * 7 * scale + (noise(i + 23) - 0.5) * 2 * scale,
          z: (noise(group + 5) - 0.5) * depth + (noise(i + 31) - 0.5) * 12 * scale,
          width: size * 1.7,
          height: size * 0.8,
          opacity: 0.55 + noise(i + 43) * 0.4,
        };
      }),
    [clusters, puffs, level, scale, depth],
  );

  const sprites = useRef<(Sprite | null)[]>([]);
  const travelled = useRef(0);
  const dome = useRef<Group>(null);
  const place = (offset: number) => {
    cloud.forEach((puff, i) => {
      const sprite = sprites.current[i];
      if (!sprite) return;
      // The aircraft stays put; the cloud streams towards the tail and wraps round.
      const z = ((((puff.z + offset + depth / 2) % depth) + depth) % depth) - depth / 2;
      sprite.position.set(puff.x, puff.y, z);
    });
  };
  useLayoutEffect(() => {
    place(travelled.current);
  });
  useFrame(({ camera }, delta) => {
    dome.current?.position.copy(camera.position);
    if (still) return;
    travelled.current += Math.min(delta, 0.05) * 3.2 * scale;
    place(travelled.current);
  });

  return (
    <>
      <group ref={dome}>
        <mesh renderOrder={-10} frustumCulled={false} raycast={() => null}>
          <sphereGeometry args={[SKY_RADIUS, 32, 20]} />
          <shaderMaterial
            uniforms={uniforms}
            vertexShader={vertexShader}
            fragmentShader={fragmentShader}
            side={BackSide}
            depthWrite={false}
            depthTest={false}
          />
        </mesh>
      </group>
      {cloud.map((puff, i) => (
        <sprite
          key={i}
          ref={(node) => {
            sprites.current[i] = node;
          }}
          scale={[puff.width, puff.height, 1]}
          raycast={() => null}
        >
          <spriteMaterial map={texture} transparent depthWrite={false} opacity={puff.opacity} fog={false} />
        </sprite>
      ))}
      {/* Reflections: the sky above, the bright cloud below and the low sun. */}
      <Environment resolution={64} frames={1}>
        <color attach="background" args={[palette.zenith]} />
        <Lightformer position={[0, -4, 0]} rotation={[Math.PI / 2, 0, 0]} scale={14} intensity={0.9} color={palette.cloud} />
        <Lightformer position={[0, 0, -8]} scale={[20, 3, 1]} intensity={1.2} color={palette.horizon} />
        <Lightformer position={[sun.x * 7, sun.y * 7 + 1, sun.z * 7]} scale={3} intensity={4} color={palette.sun} />
        <Lightformer position={[0, 6, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={8} intensity={0.8} color="#ffffff" />
      </Environment>
    </>
  );
}
