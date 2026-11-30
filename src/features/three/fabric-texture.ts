/**
 * Woven seat fabric with nokshi running stitches, drawn on a canvas. Mostly white, so a
 * material's colour tints it. Original art; nothing is downloaded.
 */
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

const SIZE = 256;
let cached: CanvasTexture | null = null;

function weave(context: CanvasRenderingContext2D) {
  context.fillStyle = '#d9d9d9';
  context.fillRect(0, 0, SIZE, SIZE);
  for (let y = 0; y < SIZE; y += 4) {
    for (let x = 0; x < SIZE; x += 4) {
      const over = ((x + y) / 4) % 2 === 0;
      const grain = (over ? 232 : 200) + (((x * 31 + y * 17) % 13) - 6);
      context.fillStyle = `rgb(${String(grain)},${String(grain)},${String(grain)})`;
      context.fillRect(x, y, over ? 4 : 2, over ? 2 : 4);
    }
  }
}

/** Rows of running stitches around a four-petal motif. */
function stitches(context: CanvasRenderingContext2D) {
  const c = SIZE / 2;
  context.strokeStyle = '#ffffff';
  context.lineWidth = 3;
  context.lineCap = 'round';
  context.setLineDash([10, 7]);
  for (const y of [20, SIZE - 20]) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(SIZE, y);
    context.stroke();
  }
  for (const r of [34, 52]) {
    context.beginPath();
    context.moveTo(c, c - r);
    context.quadraticCurveTo(c + 8, c - 8, c + r, c);
    context.quadraticCurveTo(c + 8, c + 8, c, c + r);
    context.quadraticCurveTo(c - 8, c + 8, c - r, c);
    context.quadraticCurveTo(c - 8, c - 8, c, c - r);
    context.stroke();
  }
}

export function fabricTexture(): CanvasTexture {
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (context) {
    weave(context);
    stitches(context);
  }
  cached = new CanvasTexture(canvas);
  cached.colorSpace = SRGBColorSpace;
  cached.wrapS = cached.wrapT = RepeatWrapping;
  cached.anisotropy = 4;
  return cached;
}
