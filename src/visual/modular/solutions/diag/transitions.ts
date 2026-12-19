import { Euler, Quaternion, Vector3 } from 'three';
import { CELL, MODULE_JOINT } from '../../journeyFormations';
import { MODULAIRE_CONCEPT } from '../../concepts/modulaire';
import { ringCubes } from '../../ringCubes';
import type { PieceKind } from '../blend';
import type { Layout, Xf } from '../layouts';
import { newXf } from '../xf';
import { boxOfXf, type Box } from './mecanique';

/**
 * PORT-3D-SOLUTIONS-001-R11 — qualification mécanique des transitions de Solutions.
 *
 * Hors chemin de production (tests et diagnostics). Reproduit ce que `SolutionsMatter` demande à
 * `solvePiece` : chaque cube libre des couronnes du gyroscope part de sa pose dans la Stack et
 * rejoint sa place dans la réalisation ; les jumeaux naissent de leur parent à l'échelle zéro.
 * La Stack est synthétisée à partir des vraies couronnes (rayon, cubes, tailles), inclinées comme
 * le gyroscope : ce n'est pas une capture de la scène, mais la même matière au même endroit.
 */
export const KINDS: readonly PieceKind[] = ['g', 'a', 'o', 'pod', 'core'];
const FINISH: Record<string, 'g' | 'a' | 'o'> = {
  body: 'g',
  pin: 'g',
  tooth: 'a',
  knuckle: 'o',
};

export interface StackPiece {
  kind: PieceKind;
  /** Rang dans la liste de la finition (donne la place dans la réalisation). */
  slot: number;
  /** Identifiant global (retard, arc) : décalage de la finition + rang. */
  id: number;
  stack: Xf;
}

const q = new Quaternion();
const v = new Vector3();

/** Pièces de la Stack et leurs jumeaux, dans l'ordre de `SolutionsMatter`. */
export function stackPieces(layouts: readonly Layout[]): StackPiece[] {
  const ring: Record<'g' | 'a' | 'o', Xf[]> = { g: [], a: [], o: [] };
  let c = 0;
  for (const extra of MODULAIRE_CONCEPT.extras) {
    if (extra.shape.k !== 'ring') continue;
    // Couronnes inclinées l'une par rapport à l'autre, comme le gyroscope.
    const tilt = new Quaternion().setFromEuler(
      new Euler(0.5 + c * 0.9, c * 0.7, c * 0.3, 'XYZ')
    );
    for (const cube of ringCubes(extra.shape)) {
      const xf = newXf();
      v.set(Math.cos(cube.angle) * cube.at, Math.sin(cube.angle) * cube.at, 0);
      v.applyQuaternion(tilt);
      q.setFromAxisAngle(new Vector3(0, 0, 1), cube.angle).premultiply(tilt);
      xf.x = v.x;
      xf.y = v.y;
      xf.z = v.z;
      xf.sx = cube.sx;
      xf.sy = cube.sy;
      xf.sz = cube.sz;
      xf.qx = q.x;
      xf.qy = q.y;
      xf.qz = q.z;
      xf.qw = q.w;
      ring[FINISH[cube.kind]].push(xf);
    }
    c += 1;
  }
  const out: StackPiece[] = [];
  let offset = 0;
  for (const kind of ['g', 'a', 'o'] as const) {
    const list = ring[kind];
    const total = Math.max(list.length, ...layouts.map((l) => l[kind].length));
    for (let i = 0; i < total; i += 1) {
      let stack: Xf;
      if (i < list.length) stack = list[i];
      else {
        stack = newXf();
        const parent = list[(i * 7) % Math.max(1, list.length)];
        Object.assign(stack, parent);
        stack.sx = stack.sy = stack.sz = 0;
      }
      out.push({ kind, slot: i, id: offset + i, stack });
    }
    offset += total;
  }
  // Modules et cubes du noyau : repris tels quels sur le gyroscope (positions réparties sur la couronne 0).
  for (const kind of ['pod', 'core'] as const) {
    const key = kind === 'pod' ? 'pods' : 'core';
    const total = Math.max(0, ...layouts.map((l) => l[key].length));
    for (let i = 0; i < total; i += 1) {
      const xf = newXf();
      const a = (i / Math.max(1, total)) * Math.PI * 2;
      const r = kind === 'pod' ? 7 * CELL : 1.6 * CELL;
      xf.x = Math.cos(a) * r;
      xf.y = Math.sin(a) * r * 0.5;
      xf.z = Math.sin(a) * r;
      xf.sx = xf.sy = xf.sz = kind === 'pod' ? 1 : CELL * 0.9;
      out.push({ kind, slot: i, id: i, stack: xf });
    }
  }
  return out;
}

/** Boîte (cellules) d'une pose émise par `solvePiece` (unités monde du groupe), ou `null` si la pièce est résorbée. */
export function boxOfWorld(
  kind: PieceKind,
  xf: Xf,
  centreY: number,
  role: Box['role'],
  slot: number
): Box | null {
  if (xf.sx < 1e-4 && xf.sy < 1e-4 && xf.sz < 1e-4) return null;
  const free = kind !== 'pod' && kind !== 'core';
  // Cube libre : la taille émise est le côté visible (monde) ; `boxOfXf` attend le côté nominal en cellules.
  const side = (s: number): number =>
    free ? s / CELL + MODULE_JOINT / CELL : s;
  const cells: Xf = {
    ...xf,
    x: xf.x / CELL,
    y: xf.y / CELL - centreY,
    z: xf.z / CELL,
    sx: side(xf.sx),
    sy: side(xf.sy),
    sz: side(xf.sz),
  };
  return boxOfXf(cells, kind, role, slot);
}

export interface Echantillon {
  boxes: Box[];
  /** Pose de chaque pièce (même ordre que `pieces`), pour la continuité. */
  poses: Xf[];
}

/** Toutes les pièces visibles pour un état donné ; `solve` est `solvePiece` du monde de la graine testée. */
export function sceneOfState(
  pieces: readonly StackPiece[],
  layouts: readonly Layout[],
  solve: (
    kind: PieceKind,
    id: number,
    slot: number,
    stack: Xf,
    out: Xf
  ) => void,
  centreY: number,
  roleFrom: number
): Echantillon {
  const boxes: Box[] = [];
  const poses: Xf[] = [];
  const layout = layouts[roleFrom];
  pieces.forEach((p, n) => {
    const out = (poses[n] ??= newXf());
    solve(p.kind, p.id, p.slot, p.stack, out);
    const base = layout.roles[p.kind][p.slot];
    // Les volumes d'une même pièce composite gardent leur paquet (leur contact est voulu, contrôlé à part) ;
    // une matière sans rôle dans cette réalisation est un paquet à elle seule.
    const role: Box['role'] = base ?? {
      c: 'piece',
      chunk: 1000 + n,
      member: 0,
    };
    const box = boxOfWorld(p.kind, out, centreY, role, p.slot);
    if (box) boxes.push(box);
  });
  return { boxes, poses };
}
