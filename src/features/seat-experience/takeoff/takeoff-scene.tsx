'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CanvasTexture, Vector3, type Group, type Mesh, type Sprite } from 'three';

import { brand } from '@/config/brand';
import { getLivery, type LiveryId } from '@/config/liveries';
import type { AircraftType } from '@/contracts/flight';
import { cabinStretch } from '@/features/three/aircraft/geometry';
import { ProceduralAircraft } from '@/features/three/aircraft/procedural-aircraft';
import type { TierSettings } from '@/features/three/quality';
import type { SkyPalette } from '@/features/three/sky';

import { easeInOut, unit } from '../cabin3d/cabin-geometry';

/** Seconds: runway roll, rotation, then the climb into cloud. */
export const TAKEOFF = { lift: 2.6, cloud: 5.2, end: 6.2 } as const;

export interface TakeoffSceneProps {
  aircraftType: AircraftType;
  liveryId: LiveryId;
  palette: SkyPalette;
  settings: TierSettings;
  onReady: () => void;
  onDone: () => void;
  onContextLost: () => void;
}

export default function TakeoffScene(props: TakeoffSceneProps) {
  const { settings, palette } = props;
  const dpr = Math.max(settings.dpr.min, Math.min(window.devicePixelRatio, settings.dpr.max));
  return (
    <Canvas
      aria-hidden="true"
      dpr={dpr}
      camera={{ position: [7, 1.4, -6], fov: 40, near: 0.3, far: 300 }}
      gl={{ antialias: settings.antialias, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={[palette.horizon]} />
      <fog attach="fog" args={[palette.haze, 25, 140]} />
      <hemisphereLight args={[palette.zenith, palette.land, palette.ambient * 1.6]} />
      <directionalLight position={[8, 10, -6]} color={palette.sun} intensity={palette.sunIntensity} />
      <Flight {...props} />
    </Canvas>
  );
}

/** A soft round puff, drawn once. */
function puffTexture(colour: string): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d');
  if (context) {
    const fade = context.createRadialGradient(64, 64, 6, 64, 64, 64);
    fade.addColorStop(0, `${colour}ee`);
    fade.addColorStop(0.55, `${colour}99`);
    fade.addColorStop(1, `${colour}00`);
    context.fillStyle = fade;
    context.fillRect(0, 0, 128, 128);
  }
  return new CanvasTexture(canvas);
}

const STRIPES = 40;
/** Nose and main wheels: [x, z]. */
const WHEELS = [
  [0, -2.1],
  [-0.5, 0.35],
  [0.5, 0.35],
] as const;

function Flight({
  aircraftType,
  liveryId,
  palette,
  settings,
  onReady,
  onDone,
  onContextLost,
}: TakeoffSceneProps) {
  const canvas = useThree((state) => state.gl.domElement);
  const plane = useRef<Group>(null);
  const gear = useRef<Group>(null);
  const stripes = useRef<(Mesh | null)[]>([]);
  const puffs = useRef<(Sprite | null)[]>([]);
  const time = useRef(0);
  const frames = useRef(0);
  const finished = useRef(false);
  const travelled = useRef(0);
  const target = useMemo(() => new Vector3(), []);
  const puff = useMemo(() => puffTexture(palette.cloud), [palette]);
  const clouds = useMemo(
    () =>
      Array.from({ length: settings.clouds }, (_, i) => ({
        x: ((i * 47) % 29) - 14,
        y: 3.5 + ((i * 31) % 9),
        z: -((i * 53) % 60),
        size: 3 + ((i * 7) % 5),
      })),
    [settings.clouds],
  );

  useEffect(
    () => () => {
      puff.dispose();
    },
    [puff],
  );
  useEffect(() => {
    const lost = (event: Event) => {
      event.preventDefault();
      onContextLost();
    };
    canvas.addEventListener('webglcontextlost', lost);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
    };
  }, [canvas, onContextLost]);

  useFrame(({ camera }, delta) => {
    const dt = Math.min(delta, 0.05);
    time.current += dt;
    frames.current += 1;
    if (frames.current === 3) onReady();
    const t = time.current;
    const roll = unit(t / TAKEOFF.lift);
    const climb = unit((t - TAKEOFF.lift) / (TAKEOFF.end - TAKEOFF.lift));
    const speed = 4 + 34 * roll * roll;
    travelled.current += speed * dt;

    // The aircraft stays near the origin; the world streams past it.
    const height = easeInOut(climb) * 7;
    const body = plane.current;
    if (body) {
      body.position.y = height + (climb === 0 ? Math.sin(t * 24) * 0.006 * roll : 0);
      body.rotation.x = 0.2 * easeInOut(unit((t - TAKEOFF.lift + 0.4) / 1.1));
      body.rotation.z = -0.42 * easeInOut(unit((t - 4.1) / 1.4));
    }
    if (gear.current) gear.current.visible = climb < 0.3;
    stripes.current.forEach((stripe, i) => {
      if (stripe) stripe.position.z = ((i * 4 + travelled.current) % (STRIPES * 4)) - STRIPES * 2;
    });
    puffs.current.forEach((sprite, i) => {
      const cloud = clouds[i];
      if (!sprite || !cloud) return;
      sprite.position.z = ((cloud.z + travelled.current * 0.45 + 200) % 60) - 45;
      sprite.visible = climb > 0.15;
    });

    // Chase camera: from ahead and beside on the runway, swinging behind in the climb.
    const swing = easeInOut(unit((t - 1.5) / 3.5));
    camera.position.set(7 - 2.5 * swing, 1.2 + height + 1.2 * swing, -6 + 14 * swing);
    target.set(0, height + 0.2, 0);
    camera.lookAt(target);

    if (t >= TAKEOFF.end && !finished.current) {
      finished.current = true;
      onDone();
    }
  });

  return (
    <>
      <group ref={plane}>
        <ProceduralAircraft
          shape={aircraftType.kind}
          stretch={cabinStretch(aircraftType)}
          livery={getLivery(liveryId)}
          segments={settings.segments}
          navLights={palette.navLights}
        />
        {/* Wheels, stowed once climbing. */}
        <group ref={gear}>
          {WHEELS.map(([x, z]) => (
            <group key={`${String(x)}:${String(z)}`} position={[x, 0, z]}>
              <mesh position={[0, -0.6, 0]}>
                <cylinderGeometry args={[0.03, 0.03, 0.62, 8]} />
                <meshStandardMaterial color="#9aa0a6" metalness={0.8} roughness={0.3} />
              </mesh>
              <mesh position={[0, -0.91, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.13, 0.13, 0.12, 16]} />
                <meshStandardMaterial color="#1c1e20" roughness={0.9} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
      {/* Ground, runway and its markings. */}
      <mesh position={[0, -1.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[400, 400]} />
        <meshStandardMaterial color={palette.land} roughness={1} />
      </mesh>
      <mesh position={[0, -1.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[11, 400]} />
        <meshStandardMaterial color="#3a3f43" roughness={0.9} />
      </mesh>
      {Array.from({ length: STRIPES }, (_, i) => (
        <group key={i}>
          <mesh
            ref={(node) => {
              stripes.current[i] = node;
            }}
            position={[0, -1.04, 0]}
          >
            <boxGeometry args={[0.22, 0.01, 1.8]} />
            {/* Runway centre line: painted white, so the lightest brand colour. */}
            <meshBasicMaterial color={brand.colors.ink} />
          </mesh>
        </group>
      ))}
      {[-5.2, 5.2].map((x) => (
        <mesh key={x} position={[x, -1.04, 0]}>
          <boxGeometry args={[0.12, 0.01, 400]} />
          <meshBasicMaterial color={brand.colors.thread} />
        </mesh>
      ))}
      {clouds.map((cloud, i) => (
        <sprite
          key={i}
          ref={(node) => {
            puffs.current[i] = node;
          }}
          position={[cloud.x, cloud.y, cloud.z]}
          scale={[cloud.size * 1.7, cloud.size, 1]}
          visible={false}
        >
          <spriteMaterial map={puff} transparent depthWrite={false} />
        </sprite>
      ))}
    </>
  );
}
