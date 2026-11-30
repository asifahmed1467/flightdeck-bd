import { Vector2 } from 'three';

/** The aircraft's heading (radians around +y; the model's nose points to -z). */
export const PLANE_YAW = 2.09;

/** Direction the world streams past (x, z): from the nose towards the tail. */
export const FLOW = new Vector2(Math.sin(PLANE_YAW), Math.cos(PLANE_YAW));
