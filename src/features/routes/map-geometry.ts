/** A simplified, hand-drawn outline of Bangladesh and the projection used for it. Pure. */

/** [longitude, latitude], clockwise from the north-western tip. Illustrative, not a survey. */
const OUTLINE: ReadonlyArray<readonly [number, number]> = [
  [88.4, 26.6],
  [89.0, 26.3],
  [89.7, 26.2],
  [89.85, 25.3],
  [90.6, 25.18],
  [91.6, 25.17],
  [92.4, 25.03],
  [92.2, 24.3],
  [91.7, 24.15],
  [91.2, 23.75],
  [91.35, 23.1],
  [91.6, 22.95],
  [91.8, 23.6],
  [92.2, 23.7],
  [92.6, 22.1],
  [92.65, 21.3],
  [92.35, 20.75],
  [92.05, 21.2],
  [91.85, 21.8],
  [91.75, 22.3],
  [91.4, 22.75],
  [90.8, 22.8],
  [90.9, 22.1],
  [90.5, 21.95],
  [90.1, 21.8],
  [89.5, 21.75],
  [89.05, 21.65],
  [88.95, 22.3],
  [88.75, 23.2],
  [88.55, 23.65],
  [88.75, 24.2],
  [88.05, 24.55],
  [88.15, 24.9],
  [88.45, 25.2],
  [88.1, 25.8],
];

const BOUNDS = { west: 87.8, east: 92.9, north: 26.85, south: 20.5 };
const SCALE = 100;
/** Degrees of longitude are shorter than degrees of latitude at about 23.7° north. */
const X_SCALE = SCALE * 0.916;

export const MAP_WIDTH = Math.round((BOUNDS.east - BOUNDS.west) * X_SCALE);
export const MAP_HEIGHT = Math.round((BOUNDS.north - BOUNDS.south) * SCALE);

export function project(lng: number, lat: number): { x: number; y: number } {
  return { x: (lng - BOUNDS.west) * X_SCALE, y: (BOUNDS.north - lat) * SCALE };
}

const point = ({ x, y }: { x: number; y: number }) => `${x.toFixed(1)} ${y.toFixed(1)}`;

export const OUTLINE_PATH = `M${OUTLINE.map(([lng, lat]) => point(project(lng, lat))).join('L')}Z`;

/** A gentle arc between two projected points, bowed to the left of travel. */
export function arcPath(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const control = {
    x: (from.x + to.x) / 2 + (to.y - from.y) * 0.18,
    y: (from.y + to.y) / 2 - (to.x - from.x) * 0.18,
  };
  return `M${point(from)}Q${point(control)} ${point(to)}`;
}
