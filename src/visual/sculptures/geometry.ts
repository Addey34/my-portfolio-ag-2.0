import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  Matrix3,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Matrix4,
} from 'three';

/** Ce qu'une boîte arrondie a de commun avec toutes les autres, dimensions mises à part. */
interface BoxTemplate {
  /** Coin auquel appartient chaque sommet (−1 ou 1 par axe). */
  readonly corners: Float32Array;
  readonly normals: Float32Array;
  readonly index: ArrayLike<number>;
}

const templates = new Map<number, BoxTemplate>();

/** Boîte subdivisée dont chaque coin garde sa part de sphère (`segments` par quart de tour). */
function boxTemplate(segments: number): BoxTemplate {
  const known = templates.get(segments);
  if (known) return known;
  const cells = segments * 2 + 1;
  const cube = new BoxGeometry(1, 1, 1, cells, cells, cells);
  const corners = new Float32Array(cube.attributes.position.array);
  const normals = new Float32Array(corners.length);
  for (let i = 0; i < corners.length; i += 3) {
    // La cellule centrale, plate, se réduit à un point : il ne reste que l'arrondi.
    const arc = [0, 1, 2].map((axis) => {
      const at = corners[i + axis];
      return at - (Math.sign(at) * 0.5) / cells;
    });
    const length = Math.hypot(...arc);
    for (let axis = 0; axis < 3; axis++) {
      normals[i + axis] = arc[axis] / length;
      corners[i + axis] = Math.sign(corners[i + axis]);
    }
  }
  const template = { corners, normals, index: cube.index!.array };
  templates.set(segments, template);
  return template;
}

/**
 * Boîte aux arêtes arrondies, identique à `RoundedBoxGeometry` de Three.js mais
 * indexée (quatre fois moins de sommets) et tirée d'un gabarit : les sculptures
 * en comptent plusieurs centaines. Sans coordonnées de texture : aucune matière
 * n'en lit sur ces pièces.
 */
export function roundedBox(
  width: number,
  height: number,
  depth: number,
  segments: number,
  radius: number
): BufferGeometry {
  const { corners, normals, index } = boxTemplate(segments);
  const r = Math.min(width / 2, height / 2, depth / 2, radius);
  const flat = [width / 2 - r, height / 2 - r, depth / 2 - r];
  const positions = new Float32Array(corners.length);
  for (let i = 0; i < positions.length; i++)
    positions[i] = flat[i % 3] * corners[i] + normals[i] * r;
  // Copiées : une pièce peut être déplacée ou déformée dans ses propres données.
  return assemble(positions, normals.slice(), index);
}

/**
 * Couronne tournée : un anneau à pans, aux arêtes chanfreinées. Mêmes facettes
 * et mêmes normales qu'un anneau extrudé par Three.js, sans sa triangulation.
 */
export function turnedRing(
  outer: number,
  inner: number,
  depth: number,
  bevel: number,
  steps = 2,
  sides = 168
): BufferGeometry {
  // Profil fermé (rayon, hauteur) : la paroi du dehors, puis l'alésage à rebours.
  const lip = Array.from({ length: steps + 1 }, (_, i) => {
    const angle = (i / steps) * (Math.PI / 2);
    return [bevel * Math.sin(angle), bevel * Math.cos(angle)];
  });
  const wall = [
    ...lip.map(([out, z]) => [out, -z]),
    ...lip.reverse().map(([out, z]) => [out, depth + z]),
  ];
  const profile = [
    ...wall.map(([out, z]) => [outer + out, z]),
    ...wall.reverse().map(([out, z]) => [inner - out, z]),
  ];
  const half = Math.PI / sides;
  const count = profile.length * sides;
  const position = new Float32Array(count * 12);
  const normal = new Float32Array(count * 12);
  const index = new Uint32Array(count * 6);
  // Bords de chaque pan et direction de son milieu, communs à tout le profil.
  const rays = Array.from({ length: sides }, (_, i) =>
    [2 * i, 2 * i + 2, 2 * i + 1].flatMap((step) => [
      Math.cos(step * half),
      Math.sin(step * half),
    ])
  );
  let at = 0;
  profile.forEach(([r0, z0], j) => {
    const [r1, z1] = profile[(j + 1) % profile.length];
    // Chaque pan est plat : une seule normale, prise en son milieu.
    const fall = (r0 - r1) * Math.cos(half);
    const length = Math.hypot(z1 - z0, fall);
    const out = (z1 - z0) / length;
    for (const [x0, y0, x1, y1, x, y] of rays) {
      position.set(
        [
          ...[r0 * x0, r0 * y0, z0, r0 * x1, r0 * y1, z0],
          ...[r1 * x1, r1 * y1, z1, r1 * x0, r1 * y0, z1],
        ],
        at * 12
      );
      for (let k = 0; k < 4; k++)
        normal.set([x * out, y * out, fall / length], at * 12 + k * 3);
      index.set(
        [0, 1, 2, 0, 2, 3].map((corner) => at * 4 + corner),
        at * 6
      );
      at += 1;
    }
  });
  return assemble(position, normal, index);
}

const shared = new Map<string, BufferGeometry>();

/** Une géométrie pour toutes les pièces identiques : ne jamais la modifier sur place. */
function once(key: string, make: () => BufferGeometry): BufferGeometry {
  let form = shared.get(key);
  if (!form) shared.set(key, (form = make()));
  return form;
}

export const sharedRing = (
  radius: number,
  tube: number,
  around: number,
  along: number,
  arc: number
) =>
  once(
    ['anneau', radius, tube, around, along, arc].join(),
    () => new TorusGeometry(radius, tube, around, along, arc)
  );

export const sharedBall = (radius: number, across: number, down: number) =>
  once(
    ['bille', radius, across, down].join(),
    () => new SphereGeometry(radius, across, down)
  );

export const sharedRod = (radius: number, length: number, sides: number) =>
  once(
    ['tige', radius, length, sides].join(),
    () => new CylinderGeometry(radius, radius, length, sides)
  );

/**
 * Réunit des formes fixes de même matière en une seule, chacune à sa place.
 * Les originales restent intactes : elles peuvent servir ailleurs.
 */
export function mergeForms(
  forms: readonly BufferGeometry[],
  places: readonly Matrix4[] = []
): BufferGeometry {
  const sum = (count: (form: BufferGeometry) => number) =>
    forms.reduce((total, form) => total + count(form), 0);
  const vertices = sum((form) => form.attributes.position.count);
  const position = new Float32Array(vertices * 3);
  const normal = new Float32Array(vertices * 3);
  const index = new Uint32Array(
    sum((form) => (form.index ?? form.attributes.position).count)
  );
  const point = new Vector3();
  const turn = new Matrix3();
  let first = 0;
  let corner = 0;
  forms.forEach((form, i) => {
    const { count } = form.attributes.position;
    position.set(form.attributes.position.array, first * 3);
    normal.set(form.attributes.normal.array, first * 3);
    const place = places[i];
    if (place) {
      turn.getNormalMatrix(place);
      for (let k = first * 3; k < (first + count) * 3; k += 3) {
        point.fromArray(position, k).applyMatrix4(place).toArray(position, k);
        point.fromArray(normal, k).applyNormalMatrix(turn).toArray(normal, k);
      }
    }
    const corners = form.index?.array;
    const length = corners?.length ?? count;
    for (let k = 0; k < length; k++)
      index[corner++] = first + (corners ? corners[k] : k);
    first += count;
  });
  return assemble(position, normal, index);
}

function assemble(
  position: Float32Array,
  normal: Float32Array,
  index: ArrayLike<number>
): BufferGeometry {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(position, 3));
  geometry.setAttribute('normal', new BufferAttribute(normal, 3));
  // Deux octets par indice suffisent à la plupart des pièces.
  geometry.setIndex(
    new BufferAttribute(
      position.length / 3 > 65535
        ? new Uint32Array(index)
        : new Uint16Array(index),
      1
    )
  );
  return geometry;
}
