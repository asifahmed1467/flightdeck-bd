/** Browser-only drawing of the 9:16 story image and the saved pass image. */
import { brand } from '@/config/brand';
import type { SkyPalette } from '@/features/three/sky';

import type { PassText } from './pass-fields';
import { qrModules } from './qr';

const colors = brand.colors;

function createCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available');
  return { canvas, ctx };
}

/** Waits for the page fonts, so Bangla is drawn with the right face. */
async function fontFamily(): Promise<string> {
  await document.fonts.ready;
  return getComputedStyle(document.body).fontFamily;
}

function stitches(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.save();
  ctx.strokeStyle = colors.thread;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.setLineDash([22, 18]);
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.stroke();
  ctx.restore();
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The image could not be encoded'));
    }, 'image/png');
  });
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Revoked later: some browsers read the URL after the click returns.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

export interface StoryInput {
  brand: string;
  headline: string;
  /** "Seat 7F · Seat Score 92" */
  detail: string;
  when: string;
  cta: string;
  link: string;
  sky: SkyPalette;
}

/** The 1080x1920 story: a headline, the view from an oval window and the invitation. */
export async function drawStory(input: StoryInput): Promise<Blob> {
  const family = await fontFamily();
  const { canvas, ctx } = createCanvas(1080, 1920);
  const text = (value: string, y: number, size: number, color: string, weight = 600) => {
    ctx.fillStyle = color;
    ctx.font = `${String(weight)} ${String(size)}px ${family}`;
    ctx.textAlign = 'center';
    ctx.fillText(value, 540, y, 940);
  };

  ctx.fillStyle = colors.primaryStrong;
  ctx.fillRect(0, 0, 1080, 1920);
  stitches(ctx, 36, 36, 1008, 1848, 48);
  text(input.brand, 170, 56, colors.onPrimary);
  text(input.headline, 300, 72, colors.onPrimary, 700);
  text(input.detail, 395, 50, colors.thread);

  // Window frame, then the sky inside it.
  const oval = (rx: number, ry: number) => {
    ctx.beginPath();
    ctx.roundRect(540 - rx, 960 - ry, rx * 2, ry * 2, rx * 0.85);
  };
  oval(350, 470);
  ctx.fillStyle = colors.surface;
  ctx.fill();
  ctx.save();
  oval(305, 425);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, 535, 0, 1385);
  sky.addColorStop(0, input.sky.zenith);
  sky.addColorStop(0.68, input.sky.horizon);
  sky.addColorStop(0.72, input.sky.land);
  sky.addColorStop(1, input.sky.landAlt);
  ctx.fillStyle = sky;
  ctx.fillRect(235, 535, 610, 850);
  if (input.sky.stars) {
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 60; i += 1) ctx.fillRect(250 + ((i * 197) % 580), 560 + ((i * 89) % 430), 3, 3);
  }
  ctx.fillStyle = input.sky.sun;
  ctx.beginPath();
  ctx.arc(700, 720, 55, 0, Math.PI * 2);
  ctx.fill();
  // A river on the delta below.
  ctx.strokeStyle = input.sky.river;
  ctx.lineWidth = 26;
  ctx.beginPath();
  ctx.moveTo(330, 1385);
  ctx.bezierCurveTo(660, 1290, 340, 1220, 640, 1145);
  ctx.stroke();
  ctx.fillStyle = input.sky.cloud;
  ctx.globalAlpha = 0.9;
  for (const [x, y, s] of [
    [330, 890, 1],
    [650, 1010, 1.35],
    [430, 1110, 0.7],
  ] as const) {
    for (const [dx, dy, r] of [
      [0, 0, 46],
      [55, -18, 58],
      [115, 4, 42],
    ] as const) {
      ctx.beginPath();
      ctx.ellipse(x + dx * s, y + dy * s, r * s * 1.25, r * s * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // Wing tip.
  ctx.fillStyle = colors.surfaceSunken;
  ctx.beginPath();
  ctx.moveTo(235, 1190);
  ctx.lineTo(620, 1060);
  ctx.lineTo(645, 1085);
  ctx.lineTo(235, 1340);
  ctx.fill();
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.moveTo(575, 1075);
  ctx.lineTo(630, 1000);
  ctx.lineTo(645, 1085);
  ctx.fill();
  ctx.restore();

  text(input.when, 1530, 42, colors.onPrimary, 500);
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.roundRect(240, 1600, 600, 120, 60);
  ctx.fill();
  text(input.cta, 1678, 50, colors.onAccent, 700);
  text(input.link.replace(/^https?:\/\//, ''), 1800, 34, colors.onPrimary, 500);
  return toBlob(canvas);
}

/** The pass as a picture to keep on the phone, QR code included. */
export async function drawPass(pass: PassText, qrToken: string, qrNote: string): Promise<Blob> {
  const family = await fontFamily();
  const { canvas, ctx } = createCanvas(1080, 1920);
  const text = (value: string, x: number, y: number, size: number, color: string, width = 920) => {
    ctx.fillStyle = color;
    ctx.font = `600 ${String(size)}px ${family}`;
    ctx.fillText(value, x, y, width);
  };
  ctx.fillStyle = colors.surfaceRaised;
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = colors.primary;
  ctx.fillRect(0, 0, 1080, 360);
  stitches(ctx, 30, 30, 1020, 1860, 40);
  text(pass.brand, 80, 120, 48, colors.onPrimary);
  text(`${pass.from} → ${pass.to}`, 80, 240, 100, colors.onPrimary);
  text(`${pass.fromCity} → ${pass.toCity}`, 80, 315, 40, colors.onPrimary);
  pass.fields.forEach((field, i) => {
    // The passenger name takes a full row; the rest sit in two columns.
    const slot = i === 0 ? 0 : i + 1;
    const x = 80 + (slot % 2) * 480;
    const y = 440 + Math.floor(slot / 2) * 120;
    const width = i === 0 ? 920 : 440;
    text(field.label, x, y, 30, colors.inkMuted, width);
    text(field.value, x, y + 55, 46, colors.ink, width);
  });
  const modules = qrModules(qrToken);
  const size = Math.floor(500 / modules.length);
  const left = (1080 - size * modules.length) / 2;
  const top = 1320;
  ctx.fillStyle = '#fff';
  ctx.fillRect(left, top, size * modules.length, size * modules.length);
  ctx.fillStyle = '#000';
  modules.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) ctx.fillRect(left + x * size, top + y * size, size, size);
    });
  });
  ctx.textAlign = 'center';
  text(qrNote, 540, 1860, 30, colors.inkMuted);
  return toBlob(canvas);
}
