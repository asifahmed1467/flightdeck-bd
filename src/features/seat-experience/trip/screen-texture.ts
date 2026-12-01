/** The moving-map screen in front of the passenger: the route as an arc with the aircraft on it. */
import { CanvasTexture, SRGBColorSpace } from 'three';

import { brand } from '@/config/brand';

export interface ScreenText {
  brandName: string;
  seat: string;
  from: string;
  to: string;
}

export function screenTexture({ brandName, seat, from, to }: ScreenText, progress: number): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 400;
  const c = canvas.getContext('2d');
  if (c) {
    const { suite, colors } = brand;
    c.fillStyle = suite.screen;
    c.fillRect(0, 0, 640, 400);
    c.strokeStyle = `${colors.primary}22`;
    c.lineWidth = 1;
    for (let x = 40; x < 640; x += 60) {
      c.beginPath();
      c.moveTo(x, 80);
      c.lineTo(x, 340);
      c.stroke();
    }
    c.font = '600 28px sans-serif';
    c.fillStyle = suite.brass;
    c.textBaseline = 'middle';
    c.fillText(brandName, 36, 44);
    c.textAlign = 'right';
    c.fillStyle = colors.ink;
    c.fillText(seat, 604, 44);

    const start = { x: 110, y: 270 };
    const end = { x: 530, y: 270 };
    const bend = { x: 320, y: 70 };
    c.setLineDash([10, 10]);
    c.lineWidth = 4;
    c.strokeStyle = colors.thread;
    c.beginPath();
    c.moveTo(start.x, start.y);
    c.quadraticCurveTo(bend.x, bend.y, end.x, end.y);
    c.stroke();
    c.setLineDash([]);
    const t = Math.min(0.97, Math.max(0.03, progress));
    const along = (a: number, b: number, d: number) => (1 - t) ** 2 * a + 2 * (1 - t) * t * b + t * t * d;
    const plane = { x: along(start.x, bend.x, end.x), y: along(start.y, bend.y, end.y) };
    const heading = Math.atan2(
      2 * (1 - t) * (bend.y - start.y) + 2 * t * (end.y - bend.y),
      2 * (1 - t) * (bend.x - start.x) + 2 * t * (end.x - bend.x),
    );
    c.save();
    c.translate(plane.x, plane.y);
    c.rotate(heading);
    c.fillStyle = colors.ink;
    c.beginPath();
    c.moveTo(24, 0);
    c.lineTo(-14, -16);
    c.lineTo(-7, 0);
    c.lineTo(-14, 16);
    c.closePath();
    c.fill();
    c.restore();
    c.textAlign = 'center';
    c.font = '800 44px sans-serif';
    for (const [point, code] of [
      [start, from],
      [end, to],
    ] as const) {
      c.fillStyle = colors.thread;
      c.beginPath();
      c.arc(point.x, point.y, 9, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = colors.ink;
      c.fillText(code, point.x, point.y + 46);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
