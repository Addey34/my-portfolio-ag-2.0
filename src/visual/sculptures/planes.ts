import {
  ExtrudeGeometry,
  MeshBasicMaterial,
  Shape,
  type Group,
  type Material,
} from 'three';
import { box, piece } from './kit';

/** Plaques découpées et traits, communs au relief, à l'optique et à la lettre. */
export type Point = [number, number];
export function panel(
  g: Group,
  m: Material,
  pts: Point[],
  z: number,
  depth = 0.035,
  bevel = 0.006
) {
  const outline = new Shape();
  pts.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
  outline.closePath();
  return piece(
    g,
    new ExtrudeGeometry(outline, {
      depth,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    }),
    m,
    0,
    0,
    z
  );
}
export function line(
  g: Group,
  m: Material,
  a: Point,
  b: Point,
  z: number,
  r = 0.014
) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const bar = box(
    g,
    m,
    Math.hypot(dx, dy) + r,
    r,
    r,
    a[0] + dx / 2,
    a[1] + dy / 2,
    z,
    r * 0.35
  );
  bar.rotation.z = Math.atan2(dy, dx);
  return bar;
}
export function light(color: string) {
  return new MeshBasicMaterial({ color, toneMapped: false });
}
