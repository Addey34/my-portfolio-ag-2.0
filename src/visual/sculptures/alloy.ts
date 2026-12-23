import {
  BufferGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  Vector2,
} from 'three';
import { roundedBox } from './geometry';

/** Lames, rubans et alliages du monogramme, de l'horloge et du portique. */
export const tau = 2 * Math.PI;
export function alloy(color: number, emissive = 0, metalness = 0.6) {
  return new MeshStandardMaterial({
    color,
    emissive,
    metalness,
    roughness: 0.29,
  });
}
export function palette() {
  return {
    ink: alloy(0x233145),
    silver: alloy(0xb7cddd),
    gold: alloy(0xf49b45, 0x542000),
    hot: alloy(0xffbb61, 0xff790e, 0.25),
    ice: alloy(0xbcecff, 0x73caff, 0.22),
  };
}
export type Finish = ReturnType<typeof alloy>;
export function part(
  g: Group,
  geo: BufferGeometry,
  m: Finish,
  x = 0,
  y = 0,
  z = 0
) {
  const o = new Mesh(geo, m);
  o.position.set(x, y, z);
  g.add(o);
  return o;
}
export function box(
  g: Group,
  m: Finish,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number
) {
  return part(
    g,
    roundedBox(w, h, d, 2, Math.min(0.018, w / 4, h / 4, d / 4)),
    m,
    x,
    y,
    z
  );
}
export function blade(
  g: Group,
  m: Finish,
  points: number[][],
  z: number,
  d: number,
  b = 0.009
) {
  const path = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  return part(
    g,
    new ExtrudeGeometry(path, {
      depth: d,
      bevelSegments: 3,
      bevelSize: b,
      bevelThickness: b,
    }),
    m,
    0,
    0,
    z
  );
}
// Une section fermée suit les deux bords du ruban. Le filet sombre et la
// nervure sont usinés dans le profil, y compris dans les courbes du G.
export type Rail = [number, number, number, number, number];
export function ribbon(
  group: Group,
  rails: Rail[],
  face: Finish,
  edge: Finish,
  core: Finish,
  inlay: Finish
) {
  const profile: [number, number, Finish][] = [
    [0, -0.16, core],
    [0, -0.117, inlay],
    [0, -0.1, core],
    [0, -0.042, edge],
    [0.046, 0, face],
    [0.28, 0.034, edge],
    [0.31, 0.033, core],
    [0.34, 0.011, inlay],
    [0.392, 0.011, core],
    [0.42, 0.033, face],
    [0.91, 0, edge],
    [1, -0.027, core],
    [1, -0.1, inlay],
    [1, -0.117, core],
    [1, -0.16, core],
  ];
  const batches = new Map<Finish, number[]>();
  function emit(m: Finish, ...v: number[][]) {
    const buf = batches.get(m) ?? [];
    batches.set(m, buf);
    for (const point of v) buf.push(...point);
  }
  const rings = rails.map(([ax, ay, bx, by, z]) =>
    profile.map(([u, h]) => [ax + (bx - ax) * u, ay + (by - ay) * u, z + h])
  );
  for (let j = 0; j < profile.length; j++) {
    const k = (j + 1) % profile.length;
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1],
        b = rings[i];
      emit(profile[j][2], a[j], a[k], b[j], b[j], a[k], b[k]);
    }
    for (const cap of [rings[0], rings[rings.length - 1]]) {
      const mid = cap[0].map(
        (x, i) => (x + cap[14][i]) * 0.5 + (i === 2 ? 0.072 : 0)
      );
      emit(edge, mid, cap[j], cap[k]);
    }
  }
  for (const [m, buf] of batches) {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(buf, 3));
    geo.computeVertexNormals();
    m.side = DoubleSide;
    part(group, geo, m);
  }
}
