import {
  BoxGeometry,
  ExtrudeGeometry,
  LatheGeometry,
  Path,
  Shape,
  Vector2,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CELL, MODULE_JOINT, type JourneyModule } from './journeyFormations';
import { gearRadii } from './concepts/gear';
import { ringCubes } from './ringCubes';
import type { ShapeSpec } from './concepts/types';

/**
 * Géométries des pièces de la Stack (PORT-3D-STACK-002), toutes aux dimensions
 * finales en unités monde : une pièce n'est jamais mise à l'échelle, donc
 * aucun chanfrein n'est déformé. Les géométries sont partagées par clé.
 */
const rect = (shape: Shape | Path, w: number, h: number): void => {
  const x = w / 2;
  const y = h / 2;
  shape.moveTo(-x, -y);
  shape.lineTo(x, -y);
  shape.lineTo(x, y);
  shape.lineTo(-x, y);
  shape.closePath();
};

/** Bloc chanfreiné ; un cadre porte une cavité traversante (largeur, hauteur en cellules). */
export function bevelledBox(
  w: number,
  h: number,
  d: number,
  cavity?: readonly [number, number]
): BufferGeometry {
  const bevel = Math.min(0.035, Math.min(w, h, d) * 0.14);
  const shape = new Shape();
  rect(shape, w - bevel * 2, h - bevel * 2);
  if (cavity) {
    const hole = new Path();
    rect(
      hole,
      cavity[0] * CELL + bevel * 2 - MODULE_JOINT,
      cavity[1] * CELL + bevel * 2 - MODULE_JOINT
    );
    shape.holes.push(hole);
  }
  const geometry = new ExtrudeGeometry(shape, {
    depth: d - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 1,
  });
  geometry.translate(0, 0, -(d - bevel * 2) / 2);
  return geometry;
}

const flat = (geometry: BufferGeometry): BufferGeometry => {
  const out = geometry.index ? geometry.toNonIndexed() : geometry;
  // Les attributs doivent être identiques pour fusionner : position, normale et uv seulement.
  for (const name of Object.keys(out.attributes))
    if (!['position', 'normal', 'uv'].includes(name)) out.deleteAttribute(name);
  return out;
};

/** Boîtier à broches : un corps plat et `pins` broches de chaque côté long (axe x). */
function chip(w: number, h: number, d: number, pins: number): BufferGeometry {
  const body = flat(bevelledBox(w * 0.84, h, d, undefined));
  const parts: BufferGeometry[] = [body];
  const length = w * 0.1;
  const width = Math.min(d / (pins * 2 + 1), 0.07);
  for (const side of [-1, 1])
    for (let k = 0; k < pins; k += 1) {
      const pin = flat(new BoxGeometry(length, h * 0.34, width));
      pin.translate(
        side * (w * 0.42 + length * 0.4),
        -h * 0.08,
        ((k + 0.5) / pins - 0.5) * d * 0.76
      );
      parts.push(pin);
    }
  return mergeGeometries(parts, false) ?? body;
}

/** Cylindre d'axe y (rayon w/2) à `rings` gorges, ou dôme quand `dome`. */
function turned(
  w: number,
  h: number,
  rings: number,
  dome: boolean,
  segments = 40
): BufferGeometry {
  const r = w / 2;
  const b = Math.min(0.03, r * 0.12);
  const points: Vector2[] = [new Vector2(0, -h / 2)];
  if (dome) {
    points.push(new Vector2(r, -h / 2));
    points.push(new Vector2(r, -h / 2 + h * 0.12));
    const steps = 8;
    for (let k = 1; k <= steps; k += 1) {
      const a = (k / steps) * (Math.PI / 2);
      points.push(
        new Vector2(r * Math.cos(a), -h / 2 + h * 0.12 + h * 0.88 * Math.sin(a))
      );
    }
  } else {
    points.push(new Vector2(r - b, -h / 2), new Vector2(r, -h / 2 + b));
    for (let g = 0; g < rings; g += 1) {
      const y = -h / 2 + ((g + 1) / (rings + 1)) * h;
      const gap = Math.min(0.05, h * 0.05);
      points.push(
        new Vector2(r, y - gap * 1.4),
        new Vector2(r * 0.9, y - gap * 0.7),
        new Vector2(r * 0.9, y + gap * 0.7),
        new Vector2(r, y + gap * 1.4)
      );
    }
    points.push(new Vector2(r, h / 2 - b), new Vector2(r - b, h / 2));
    points.push(new Vector2(0, h / 2));
  }
  return flat(new LatheGeometry(points, segments));
}

/** Plages angulaires (de −half à +half) des morceaux d'un secteur selon sa forme. */
function spans(
  half: number,
  form: 'solid' | 'split' | 'rings' | 'ribbed'
): Array<[number, number]> {
  if (form === 'solid' || form === 'rings') return [[-half, half]];
  if (form === 'split')
    return [
      [-half, -half * 0.2],
      [half * 0.2, half],
    ];
  const ribs = 4;
  const width = (half * 2) / (ribs * 2 - 1);
  return Array.from({ length: ribs }, (_, k): [number, number] => [
    -half + k * 2 * width,
    -half + k * 2 * width + width,
  ]);
}

/**
 * Secteur d'anneau d'axe y, centré sur +x et sur son hauteur : rayons `r0` à
 * `r1` en cellules, demi-angle `half`, hauteur `h`. Pivot sur l'axe.
 */
function arc(
  r0: number,
  r1: number,
  half: number,
  h: number,
  form: 'solid' | 'split' | 'rings' | 'ribbed'
): BufferGeometry {
  const bevel = Math.min(0.03, (r1 - r0) * CELL * 0.12);
  const inner = r0 * CELL + MODULE_JOINT / 2 + bevel;
  const outer = r1 * CELL - MODULE_JOINT / 2 - bevel;
  const height = h * CELL - MODULE_JOINT;
  const pieces = spans(half, form).map(([a0, a1]) => {
    // Le joint est retiré en longueur d'arc à chaque bord, converti en angle au rayon moyen.
    const trim = (MODULE_JOINT / 2 + bevel) / ((inner + outer) / 2);
    const shape = new Shape();
    shape.absarc(0, 0, outer, a0 + trim, a1 - trim, false);
    shape.absarc(0, 0, inner, a1 - trim, a0 + trim, true);
    shape.closePath();
    const geometry = new ExtrudeGeometry(shape, {
      depth: height - bevel * 2,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 10,
    });
    geometry.translate(0, 0, -(height - bevel * 2) / 2);
    // Extrusion selon z → hauteur selon y ; l'axe y de la forme devient −z.
    geometry.rotateX(-Math.PI / 2);
    return flat(geometry);
  });
  return mergeGeometries(pieces, false) ?? pieces[0];
}

/**
 * Roue dentée d'axe y, épaisseur `h` : dents trapézoïdales (0,6 pas à la base,
 * 0,3 en tête) sur un fond de denture droit, alésage circulaire. Le profil est
 * dessiné dans le plan xy puis couché : x reste x, y devient −z, l'épaisseur
 * suit y. Orientée « front », la roue regarde la caméra, dans le plan xy du monde.
 */
function gear(
  teeth: number,
  module: number,
  bore: number,
  h: number
): BufferGeometry {
  const { tip, root } = gearRadii(teeth, module);
  const bevel = Math.min(0.012, h * CELL * 0.08);
  const rTip = tip * CELL - bevel;
  const rRoot = root * CELL;
  const pitch = (Math.PI * 2) / teeth;
  const shape = new Shape();
  const at = (r: number, a: number): Vector2 =>
    new Vector2(Math.cos(a) * r, Math.sin(a) * r);
  let first = true;
  const push = (r: number, a: number): void => {
    const point = at(r, a);
    if (first) shape.moveTo(point.x, point.y);
    else shape.lineTo(point.x, point.y);
    first = false;
  };
  for (let k = 0; k < teeth; k += 1) {
    const a = k * pitch;
    push(rRoot, a - 0.3 * pitch);
    push(rTip, a - 0.15 * pitch);
    push(rTip, a + 0.15 * pitch);
    push(rRoot, a + 0.3 * pitch);
    push(rRoot, a + 0.5 * pitch);
  }
  shape.closePath();
  const hole = new Path();
  hole.absarc(0, 0, bore * CELL, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const depth = h * CELL - MODULE_JOINT - bevel * 2;
  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 48,
  });
  geometry.translate(0, 0, -depth / 2);
  geometry.rotateX(-Math.PI / 2);
  return geometry;
}

/**
 * Couronne de cubes dans le plan xy (axe z) : la chaîne de cubes de la couche
 * `body` (même chanfrein nul et même joint que les cubes de l'horloge), les
 * axes qui portent l'anneau intérieur, et pour `teeth` les dents et les
 * articulations. Les angles sont en degrés ; la chaîne s'efface devant les
 * modules technologiques et les articulations, qui font partie de l'anneau.
 */
function ringOfCubes(shape: Extract<ShapeSpec, { k: 'ring' }>): BufferGeometry {
  const pieces = ringCubes(shape).map((cube) => {
    const g = flat(new BoxGeometry(cube.sx, cube.sy, cube.sz));
    g.translate(cube.at, 0, 0);
    g.rotateZ(cube.angle);
    return g;
  });
  return mergeGeometries(pieces, false) ?? pieces[0];
}

/** Clé de partage : deux pièces de même forme et mêmes dimensions réutilisent la géométrie. */
export function geometryKey(module: JourneyModule): string {
  return `${JSON.stringify(module.shape)}:${module.size.join('x')}`;
}

/** Construit la géométrie d'un module (dimensions finales, joint retiré). */
export function buildPartGeometry(module: JourneyModule): BufferGeometry {
  const [w, h, d] = module.size;
  const shape: ShapeSpec = module.shape;
  const W = w * CELL - MODULE_JOINT;
  const H = h * CELL - MODULE_JOINT;
  const D = d * CELL - MODULE_JOINT;
  switch (shape.k) {
    case 'chip':
      return chip(W, H, D, shape.pins);
    case 'drum':
      return turned(W, H, shape.rings ?? 0, false, shape.seg);
    case 'dome':
      return turned(W, H, 0, true, shape.seg);
    case 'arc':
      return arc(shape.r0, shape.r1, shape.half, h, shape.form);
    case 'ring':
      return ringOfCubes(shape);
    case 'gear':
      return gear(shape.teeth, shape.module, shape.bore, h);
    default:
      return bevelledBox(W, H, D, shape.cavity);
  }
}
