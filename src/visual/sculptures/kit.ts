import {
  Group,
  InstancedMesh,
  Line,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  Texture,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three';
import {
  mergeForms,
  roundedBox,
  sharedBall,
  sharedRing,
  sharedRod,
} from './geometry';

/** Pièces et matières communes aux sculptures des projets. */
const pi = Math.PI;
export function ease(x: number) {
  const u = Math.max(0, Math.min(1, x));
  return u * u * (3 - 2 * u);
}
export const metal = (color: string, m = 0.54, r = 0.29) =>
  new MeshStandardMaterial({ color, metalness: m, roughness: r });
export const ink = () => metal('#18243c'),
  silver = () => metal('#abbcd6', 0.72),
  gold = () => metal('#f3b266', 0.65);
export const glow = (color: string) => new MeshBasicMaterial({ color });
export function group(p: Group, x = 0, y = 0, z = 0) {
  const g = new Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
}
export function piece(
  p: Group,
  geo: BufferGeometry,
  m: Material,
  x = 0,
  y = 0,
  z = 0
) {
  const a = new Mesh(geo, m);
  a.position.set(x, y, z);
  p.add(a);
  return a;
}
/** Réunit par matière les pièces fixes et opaques d'un groupe. */
export function joinDetails(parent: Group) {
  const batches = new Map<string, Mesh<BufferGeometry, Material>[]>();
  for (const mesh of parent.children) {
    if (
      !(mesh instanceof Mesh) ||
      Array.isArray(mesh.material) ||
      mesh.material.transparent
    )
      continue;
    const key = mesh.material.uuid;
    const batch = batches.get(key) ?? [];
    batch.push(mesh);
    batches.set(key, batch);
  }
  for (const batch of batches.values()) {
    if (batch.length < 2) continue;
    for (const mesh of batch) mesh.updateMatrix();
    parent.remove(...batch);
    piece(
      parent,
      mergeForms(
        batch.map((mesh) => mesh.geometry),
        batch.map((mesh) => mesh.matrix)
      ),
      batch[0].material
    );
  }
}

export function box(
  p: Group,
  m: Material,
  w: number,
  h: number,
  d: number,
  x = 0,
  y = 0,
  z = 0,
  r = 0.025
) {
  return piece(
    p,
    roundedBox(w, h, d, Math.min(w, h, d) < 0.045 ? 1 : 2, r),
    m,
    x,
    y,
    z
  );
}
export function ring(
  p: Group,
  m: Material,
  r: number,
  b: number,
  x = 0,
  y = 0,
  z = 0,
  arc = 2 * pi
) {
  return piece(
    p,
    sharedRing(r, b, b < 0.025 ? 6 : 10, r < 0.3 ? 32 : 64, arc),
    m,
    x,
    y,
    z
  );
}
export function ball(p: Group, m: Material, r: number, x = 0, y = 0, z = 0) {
  return piece(
    p,
    r < 0.09 ? sharedBall(r, 14, 10) : sharedBall(r, 36, 22),
    m,
    x,
    y,
    z
  );
}
export function disk(
  p: Group,
  m: Material,
  r: number,
  h: number,
  x = 0,
  y = 0,
  z = 0
) {
  const a = piece(p, sharedRod(r, h, 40), m, x, y, z);
  a.rotation.x = pi / 2;
  return a;
}

/** Détache une sculpture et libère ses géométries, matières, textures et instances. */
export function disposeSculpture(root: Object3D): void {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  root.traverse((node) => {
    if (!(
      node instanceof Mesh ||
      node instanceof Points ||
      node instanceof Line
    ))
      return;
    if (node instanceof InstancedMesh) node.dispose();
    geometries.add(node.geometry);
    const list: Material[] = Array.isArray(node.material)
      ? node.material
      : [node.material];
    for (const material of list) materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    for (const value of Object.values(material))
      if (value instanceof Texture) value.dispose();
    material.dispose();
  }
  root.removeFromParent();
}
