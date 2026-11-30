import { ExtrudeGeometry, Shape } from 'three';

/** Shared dimensions of the procedural aircraft (scene units, ~5 m each). */
export const FUSELAGE_RADIUS = 0.38;

export type AircraftShape = 'turboprop' | 'jet';

export interface ShapeSpec {
  /** Length of the cylindrical cabin section. */
  cabinLength: number;
  wing: {
    /** Planform of one half-wing: [spanwise x, chordwise y (forward +)]. */
    planform: [number, number][];
    y: number;
    z: number;
    thickness: number;
  };
  fin: { length: number; height: number; zFront: number };
  stabiliser: { span: number; rootChord: number; tipChord: number; tTail: boolean };
}

export const shapeSpecs: Record<AircraftShape, ShapeSpec> = {
  // High wing, T-tail, two wing-mounted turboprops.
  turboprop: {
    cabinLength: 5.2,
    wing: {
      planform: [
        [0, 0.52],
        [4.5, 0.26],
        [4.5, -0.2],
        [0, -0.48],
      ],
      y: FUSELAGE_RADIUS * 0.82,
      z: -0.35,
      thickness: 0.09,
    },
    fin: { length: 1.7, height: 1.55, zFront: 1.85 },
    stabiliser: { span: 1.5, rootChord: 0.62, tipChord: 0.34, tTail: true },
  },
  // Low swept wing, two under-wing turbofans, conventional tail.
  jet: {
    cabinLength: 6.4,
    wing: {
      planform: [
        [0, 0.95],
        [4.3, -0.95],
        [4.3, -1.25],
        [0, -0.85],
      ],
      y: -FUSELAGE_RADIUS * 0.55,
      z: 0.25,
      thickness: 0.1,
    },
    fin: { length: 1.9, height: 1.7, zFront: 2.35 },
    stabiliser: { span: 1.7, rootChord: 0.8, tipChord: 0.32, tTail: false },
  },
};

/** Body length each shape is drawn for, in metres. */
const DRAWN_FOR: Record<AircraftShape, number> = { turboprop: 27.2, jet: 39.5 };

/** How much longer than the base shape this type's cabin is. */
export function cabinStretch(type: { kind: AircraftShape; specs: { lengthM: number } }): number {
  return type.specs.lengthM / DRAWN_FOR[type.kind];
}

/** Extruded panel from a polygon, centred on its thickness. `rounded` softens the edges. */
export function panelGeometry(
  points: [number, number][],
  thickness: number,
  rounded = false,
): ExtrudeGeometry {
  const shape = new Shape();
  points.forEach(([x, y], index) => {
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: rounded,
    bevelThickness: thickness * 0.35,
    bevelSize: thickness * 0.35,
    bevelOffset: -thickness * 0.35,
    bevelSegments: 3,
  });
  geometry.translate(0, 0, -thickness / 2);
  return geometry;
}

/**
 * Tail fin in unit coordinates so the extrude UVs span 0..1 and the livery
 * tail texture maps onto it directly (x = 0 leading side, y = 1 tip).
 */
export function finGeometry(): ExtrudeGeometry {
  return panelGeometry(
    [
      [0, 0],
      [0.55, 1],
      [0.95, 1],
      [1, 0],
    ],
    1,
  );
}
