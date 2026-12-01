/** Paints what is outside one cabin window, for the 3D trip preview. */
import type { Livery } from '@/config/liveries';
import type { SkyPalette } from '@/features/three/sky';

import type { WindowSight } from '../window/window-model';

import type { Stage } from './journey';

export const WINDOW_W = 192;
export const WINDOW_H = 256;

/** Where the horizon sits (share of the height) and how fast the view streams past. */
const VIEW: Record<Stage, { horizon: number; speed: number; cloud: number; ground: boolean }> = {
  taxi: { horizon: 0.55, speed: 14, cloud: 0.2, ground: true },
  takeoff: { horizon: 0.72, speed: 120, cloud: 0.6, ground: true },
  cruise: { horizon: 0.46, speed: 22, cloud: 1, ground: false },
  descent: { horizon: 0.5, speed: 40, cloud: 0.85, ground: false },
  landing: { horizon: 0.56, speed: 110, cloud: 0.2, ground: true },
};

export interface WindowFrame {
  stage: Stage;
  palette: SkyPalette;
  sight: WindowSight;
  livery: Livery;
  jet: boolean;
  /** Only the passenger's own window shows the wing in its exact place. */
  own: boolean;
  /** Seconds. Constant for a still picture. */
  time: number;
}

function sky(c: CanvasRenderingContext2D, frame: WindowFrame, horizon: number) {
  const { palette, sight } = frame;
  const fill = c.createLinearGradient(0, 0, 0, WINDOW_H);
  fill.addColorStop(0, palette.zenith);
  fill.addColorStop(horizon, palette.horizon);
  fill.addColorStop(1, palette.haze);
  c.fillStyle = fill;
  c.fillRect(0, 0, WINDOW_W, WINDOW_H);
  if (palette.stars) {
    c.fillStyle = palette.sun;
    for (let i = 0; i < 24; i += 1) c.fillRect((i * 71) % WINDOW_W, (i * 37) % 130, 2, 2);
  }
  if (sight.sunInView || palette.stars) {
    const x = WINDOW_W * (sight.drift === 'left' ? 0.3 : 0.7);
    const y = WINDOW_H * Math.max(0.12, 0.55 - palette.sunElevation * 0.007);
    const glow = c.createRadialGradient(x, y, 4, x, y, 70);
    glow.addColorStop(0, palette.sun);
    glow.addColorStop(0.25, `${palette.sun}99`);
    glow.addColorStop(1, `${palette.sun}00`);
    c.fillStyle = glow;
    c.fillRect(0, 0, WINDOW_W, WINDOW_H);
  }
}

/** Horizontal position of something streaming past, wrapped around the window. */
function drifted(start: number, speed: number, frame: WindowFrame): number {
  const span = WINDOW_W + 160;
  const way = frame.sight.drift === 'left' ? -1 : 1;
  return ((((start + way * speed * frame.time) % span) + span) % span) - 80;
}

function land(c: CanvasRenderingContext2D, frame: WindowFrame, horizon: number) {
  const { palette, stage } = frame;
  const view = VIEW[stage];
  const top = horizon * WINDOW_H + 18;
  c.fillStyle = palette.land;
  c.fillRect(0, top, WINDOW_W, WINDOW_H - top);
  c.strokeStyle = palette.river;
  c.lineWidth = 5;
  c.beginPath();
  c.moveTo(0, top + 30);
  c.bezierCurveTo(60, top + 8, 120, top + 58, WINDOW_W, top + 26);
  c.stroke();
  // Fields close by on the ground, far patches from the air.
  c.fillStyle = view.ground ? '#4a4f52' : palette.landAlt;
  if (view.ground) c.fillRect(0, WINDOW_H - 34, WINDOW_W, 34);
  for (let i = 0; i < 5; i += 1) {
    const x = drifted(i * 70, view.speed * (view.ground ? 1.6 : 0.5), frame);
    if (view.ground) {
      c.fillStyle = palette.sand;
      c.fillRect(x, WINDOW_H - 18, 30, 4);
      c.fillStyle = palette.landAlt;
      c.fillRect(x + 20, top - 4, 12, 10);
    } else {
      c.fillRect(x, top + 6 + ((i * 17) % 40), 34, 7);
    }
  }
}

function clouds(c: CanvasRenderingContext2D, frame: WindowFrame) {
  const view = VIEW[frame.stage];
  for (let i = 0; i < 6; i += 1) {
    const depth = (i % 3) + 1;
    const x = drifted(i * 61, view.speed * depth * 0.5, frame);
    const y = 60 + depth * 34 + ((i * 23) % 30);
    const r = 9 * depth;
    c.globalAlpha = view.cloud * (0.45 + depth * 0.15);
    for (const [dx, dy, size, colour] of [
      [0, 4, 1.1, frame.palette.cloudShade],
      [-r, 0, 0.8, frame.palette.cloud],
      [r, 1, 0.9, frame.palette.cloud],
      [0, -r * 0.45, 1, frame.palette.cloud],
    ] as const) {
      c.fillStyle = colour;
      c.beginPath();
      c.ellipse(x + dx, y + dy, r * size * 1.3, r * size * 0.6, 0, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.globalAlpha = 1;
}

/** Drawn for a left window (nose to the right) and mirrored for the right side. */
function wing(c: CanvasRenderingContext2D, frame: WindowFrame) {
  const { sight, livery, jet } = frame;
  c.save();
  if (sight.drift === 'right') {
    c.translate(WINDOW_W, 0);
    c.scale(-1, 1);
  }
  c.translate(sight.wingOffset * 90, 0);
  const shape = jet
    ? [
        [230, 262],
        [150, 250],
        [22, 168],
        [48, 166],
        [230, 208],
      ]
    : [
        [220, 20],
        [14, 70],
        [10, 80],
        [40, 82],
        [220, 74],
      ];
  c.beginPath();
  shape.forEach(([x = 0, y = 0], i) => {
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  });
  c.closePath();
  const metal = c.createLinearGradient(0, jet ? 160 : 20, 0, jet ? 260 : 90);
  metal.addColorStop(0, livery.body);
  metal.addColorStop(1, livery.engine);
  c.fillStyle = metal;
  c.fill();
  c.strokeStyle = livery.primary;
  c.lineWidth = 3;
  c.stroke();
  if (jet) {
    c.fillStyle = livery.primary;
    c.beginPath();
    c.moveTo(22, 168);
    c.lineTo(10, 132);
    c.lineTo(22, 132);
    c.lineTo(48, 166);
    c.fill();
  }
  c.fillStyle = livery.engine;
  c.beginPath();
  c.ellipse(jet ? 140 : 120, jet ? 266 : 86, jet ? 36 : 40, jet ? 17 : 15, 0, 0, Math.PI * 2);
  c.fill();
  if (sight.propeller) {
    c.translate(160, 86);
    c.scale(0.4, 1);
    c.fillStyle = '#2b2f3326';
    c.beginPath();
    c.arc(0, 0, 78, 0, Math.PI * 2);
    c.fill();
    // Slow on the ground, a blur at power.
    c.rotate(frame.time * (frame.stage === 'taxi' ? 6 : 17));
    c.fillStyle = '#2b2f33aa';
    for (let blade = 0; blade < 6; blade += 1) {
      c.rotate(Math.PI / 3);
      c.beginPath();
      c.ellipse(0, -40, 6, 38, 0, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = livery.secondary;
    c.beginPath();
    c.arc(0, 0, 11, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

/** A faint reflection of the cabin lights on the inner pane. */
function reflection(c: CanvasRenderingContext2D) {
  const shine = c.createLinearGradient(0, 0, WINDOW_W, WINDOW_H);
  shine.addColorStop(0.2, '#ffffff00');
  shine.addColorStop(0.32, '#ffffff30');
  shine.addColorStop(0.4, '#ffffff05');
  shine.addColorStop(0.5, '#ffffff1c');
  shine.addColorStop(0.62, '#ffffff00');
  c.fillStyle = shine;
  c.fillRect(0, 0, WINDOW_W, WINDOW_H);
}

const scatter = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

/** Seen from above: a sea of soft cloud from the horizon down, nearer puffs larger and faster. */
function cloudSea(c: CanvasRenderingContext2D, frame: WindowFrame, horizon: number) {
  const { palette } = frame;
  const view = VIEW[frame.stage];
  const top = horizon * WINDOW_H;
  const deck = c.createLinearGradient(0, top - 6, 0, WINDOW_H);
  deck.addColorStop(0, `${palette.haze}00`);
  deck.addColorStop(0.06, palette.cloud);
  deck.addColorStop(1, palette.cloudShade);
  c.fillStyle = deck;
  c.fillRect(0, top - 6, WINDOW_W, WINDOW_H - top + 6);
  for (let i = 0; i < 110; i += 1) {
    const near = (i / 110) ** 1.4;
    const r = 5 + near * 34;
    // Scattered, not in files: a repeatable pseudo-random place for each puff.
    const x = drifted(scatter(i) * 400, view.speed * (0.15 + near), frame);
    const y = top + 3 + near * (WINDOW_H - top) + scatter(i + 200) * 14;
    for (const [dy, colour] of [
      [r * 0.22, palette.cloudShade],
      [-r * 0.1, palette.cloud],
    ] as const) {
      const puff = c.createRadialGradient(x, y + dy, 0, x, y + dy, r);
      puff.addColorStop(0, `${colour}e6`);
      puff.addColorStop(0.55, `${colour}99`);
      puff.addColorStop(1, `${colour}00`);
      c.save();
      c.translate(0, y + dy);
      c.scale(1, 0.5);
      c.translate(0, -(y + dy));
      c.fillStyle = puff;
      c.fillRect(x - r, y + dy - r, r * 2, r * 2);
      c.restore();
    }
  }
}

export function paintWindow(c: CanvasRenderingContext2D, frame: WindowFrame): void {
  const view = VIEW[frame.stage];
  // Painted in 192x256 units, whatever the real size of the canvas.
  c.setTransform(c.canvas.width / WINDOW_W, 0, 0, c.canvas.height / WINDOW_H, 0, 0);
  sky(c, frame, view.horizon);
  if (view.ground) {
    land(c, frame, view.horizon);
    clouds(c, frame);
  } else cloudSea(c, frame, view.horizon);
  if (frame.own && frame.sight.wing) wing(c, frame);
  reflection(c);
}
