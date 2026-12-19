import { Euler, Quaternion } from 'three';
import { emit, neutralOf, type V3 } from '../constructeur';
import { newXf, type Role } from '../xf';
import {
  PEN,
  boxOfXf,
  clearanceAboveFloor,
  label,
  overlap,
  pairKind,
  type Box,
  type Context,
  type FloorFrame,
  type Kind as ViolationKind,
} from '../diag/mecanique';
import {
  GRAPHITE_PARTS,
  emitPart,
  newPose,
  roleOf,
  solvePose,
  type ArmPart,
  type ArmPose,
} from './arm';
import type { SceneSpec } from './compose';
import {
  REST_GRIP,
  newState,
  type Gesture,
  type Motion,
  type PieceSpec,
} from './geste';
import { liveBefore } from './chaine';
import { memberPose, newMember, partsOf } from './membres';
import { cellCenter, cellCount, ringParts } from './ring';

/**
 * PORT-3D-SOLUTIONS-001-R7 — contexte de validation d'un geste.
 *
 * Le contexte d'un geste est l'ensemble des volumes fixes qui l'entourent : la couronne, les
 * pièces déjà posées par les gestes qui le précèdent, les alvéoles du magasin non encore
 * vidées (les alvéoles vides et celles des gestes suivants y sont comptées pleines, de façon
 * conservatrice) et l'autre bras au poste. Il ne dépend que des gestes antérieurs et de la
 * déclaration du magasin : ajouter un geste ultérieur ne le modifie pas.
 */
export const PARTS: readonly ArmPart[] = [
  ...GRAPHITE_PARTS,
  { part: 'palm' },
  { part: 'shoulder' },
  { part: 'elbow' },
  { part: 'wrist' },
];

const xf = newXf();
const q = new Quaternion();
const member = newMember();

/** Boîtes d'une pièce posée à son emplacement final (une par volume). */
export function seatedBoxes(
  spec: PieceSpec,
  chunk: number,
  shiftY: number
): Box[] {
  const final = new Quaternion();
  if (spec.rot)
    final.setFromEuler(new Euler(spec.rot[0], spec.rot[1], spec.rot[2]));
  const p = {
    x: spec.seat[0],
    y: spec.seat[1],
    z: spec.seat[2],
    sx: spec.size[0],
    sy: spec.size[1],
    sz: spec.size[2],
    q: final,
  };
  return partsOf(spec).map((part, k) => {
    memberPose(spec, k, p, member);
    emit(
      xf,
      part.kind,
      member.pos[0],
      member.pos[1],
      member.pos[2],
      member.size,
      member.q,
      shiftY,
      part.tone ?? 0
    );
    return boxOfXf(xf, part.kind, { c: 'piece', chunk, member: k }, chunk);
  });
}

/**
 * Cube de réserve plein dans une alvéole (obstacle conservateur) : on prend le volume du module
 * (côté plein, sans jeu visible), le plus grand de toutes les finitions, quelle que soit la pièce
 * qui l'occupera.
 */
export function cellBox(
  scene: SceneSpec,
  slot: number,
  chunk: number,
  reserve: number
): Box {
  const c = cellCenter(scene.magazine, slot);
  q.identity();
  emit(
    xf,
    'pod',
    c[0],
    c[1],
    c[2],
    [reserve, reserve, reserve],
    q,
    scene.shiftY
  );
  return boxOfXf(xf, 'pod', { c: 'piece', chunk, member: 0 }, chunk);
}

/** Boîtes d'un bras à une pose. */
export function armBoxes(
  side: 0 | 1,
  pose: ArmPose,
  shiftY: number,
  parts: readonly ArmPart[] = PARTS
): Box[] {
  const out: Box[] = [];
  parts.forEach((part, i) => {
    emitPart(side, part, pose, shiftY, xf);
    out.push(
      boxOfXf(
        xf,
        part.part === 'seg' || part.part === 'finger'
          ? 'g'
          : part.part === 'palm'
            ? 'a'
            : 'pod',
        roleOf(side, part),
        i
      )
    );
  });
  return out;
}

/** Le bras au poste : pince ouverte, coudes levés. */
export function homeBoxes(scene: SceneSpec, side: 0 | 1): Box[] {
  const pose = newPose();
  solvePose(
    side,
    {
      wrist: scene.home[side],
      idle: 1,
      psi: 0,
      theta: 0,
      open: 1,
      grip: REST_GRIP,
      pre: 0,
    },
    pose
  );
  return armBoxes(side, pose, scene.shiftY);
}

/** Alvéoles garnies du magasin de la scène. */
export const cellsOf = (scene: SceneSpec): readonly number[] =>
  scene.cells ??
  Array.from({ length: cellCount(scene.magazine) }, (_, slot) => slot);

/** Le bras à la pose de départ commune (poignet au poste d'attente du constructeur). */
export function startBoxes(scene: SceneSpec, side: 0 | 1): Box[] {
  const pose = newPose();
  solvePose(
    side,
    {
      wrist: neutralOf(side),
      idle: 1,
      psi: 0,
      theta: 0,
      open: 1,
      grip: REST_GRIP,
      pre: 0,
    },
    pose
  );
  return armBoxes(side, pose, scene.shiftY);
}

/** Boîtes de la couronne. */
export function ringBoxes(shiftY: number): Box[] {
  const r = ringParts(shiftY);
  const out: Box[] = [];
  const add = (
    kind: 'g' | 'a' | 'o',
    places: typeof r.g,
    roles: Role[]
  ): void => {
    places.forEach((place, slot) => {
      place(0, xf, 0);
      out.push(boxOfXf(xf, kind, roles[slot], slot));
    });
  };
  add('g', r.g, r.roles.g);
  add('a', r.a, r.roles.a);
  add('o', r.o, r.roles.o);
  return out;
}

/**
 * Contexte de l'ouverture d'une main : couronne, magasin plein, l'autre bras à sa pose de départ et à son
 * poste (conservateur : les deux ouvertures sont symétriques, aucune ne rencontre l'autre).
 */
export function moveContextOf(
  scene: SceneSpec,
  side: 0 | 1,
  floor?: FloorFrame
): GestureContext {
  const stat: Box[] = [...ringBoxes(scene.shiftY)];
  for (const slot of cellsOf(scene))
    stat.push(cellBox(scene, slot, 1000 + slot, 0.6));
  const other = side === 0 ? 1 : 0;
  stat.push(...startBoxes(scene, other), ...homeBoxes(scene, other));
  return { stat, floor, side, chunk: -1 };
}

export interface GestureContext {
  /** Volumes fixes autour du geste. */
  stat: Box[];
  floor?: FloorFrame;
  /** Main qui porte, et indice de la pièce portée (rôle `chunk`). */
  side: 0 | 1;
  chunk: number;
}

/** Contexte du geste `index` : ne dépend que des gestes 0..index−1 et de la déclaration du magasin. */
export function contextOf(
  scene: SceneSpec,
  index: number,
  floor?: FloorFrame
): GestureContext {
  const spec = scene.pieces[index];
  const stat: Box[] = [...ringBoxes(scene.shiftY)];
  for (const j of liveBefore(scene.pieces, index))
    stat.push(...seatedBoxes(scene.pieces[j], j, scene.shiftY));
  const consumed = new Set<number>();
  for (let j = 0; j < index; j += 1)
    if (scene.pieces[j].again === undefined) consumed.add(scene.pieces[j].slot);
  const reserve = 0.6;
  for (const slot of cellsOf(scene)) {
    if (consumed.has(slot) || (spec.again === undefined && slot === spec.slot))
      continue;
    stat.push(cellBox(scene, slot, 1000 + slot, reserve));
  }
  stat.push(...homeBoxes(scene, spec.side === 0 ? 1 : 0));
  return { stat, floor, side: spec.side, chunk: index };
}

// ------------------------------------------------------------------ contrôle des volumes mobiles
export interface Hit {
  kind: ViolationKind;
  depth: number;
  a: string;
  b: string;
}

const ctxOf = (g: GestureContext, held: boolean): Context => ({
  held: g.side === 0 ? [held ? g.chunk : -1, -1] : [-1, held ? g.chunk : -1],
  floor: g.floor,
});

/**
 * Volumes mobiles (bras actif, pièce portée) contre le contexte fixe et entre eux. `margin`
 * élargit les boîtes : 0 pour la validation, > 0 pour chercher du jeu.
 */
export function hits(
  moving: readonly Box[],
  g: GestureContext,
  held: boolean,
  margin = 0,
  limit = PEN
): Hit[] {
  const ctx = ctxOf(g, held);
  const out: Hit[] = [];
  const test = (a: Box, b: Box): void => {
    const dx = a.c[0] - b.c[0];
    const dy = a.c[1] - b.c[1];
    const dz = a.c[2] - b.c[2];
    const reach = a.r + b.r + margin;
    if (dx * dx + dy * dy + dz * dz > reach * reach) return;
    const kind = pairKind(a, b, ctx);
    if (!kind) return;
    const o = overlap(a, b) + margin;
    if (o > limit) out.push({ kind, depth: o, a: label(a), b: label(b) });
  };
  for (let i = 0; i < moving.length; i += 1) {
    const a = moving[i];
    if (g.floor) {
      const clear = clearanceAboveFloor(a, g.floor) - margin;
      if (clear < -limit)
        out.push({ kind: 'floor', depth: -clear, a: label(a), b: 'sol' });
    }
    for (const b of g.stat) test(a, b);
    for (let j = i + 1; j < moving.length; j += 1) test(a, moving[j]);
  }
  return out;
}

/**
 * Pénalité lisse d'un ensemble de volumes mobiles : somme des carrés des pénétrations élargies
 * de `margin` (cherche du jeu autour de zéro). Sert de coût aux programmations dynamiques.
 */
export function penalty(
  moving: readonly Box[],
  g: GestureContext,
  held: boolean,
  margin: number
): number {
  const ctx = ctxOf(g, held);
  let sum = 0;
  const test = (a: Box, b: Box): void => {
    const dx = a.c[0] - b.c[0];
    const dy = a.c[1] - b.c[1];
    const dz = a.c[2] - b.c[2];
    const reach = a.r + b.r + margin;
    if (dx * dx + dy * dy + dz * dz > reach * reach) return;
    if (!pairKind(a, b, ctx)) return;
    const o = overlap(a, b) + margin;
    if (o > 0) sum += o * o;
  };
  for (let i = 0; i < moving.length; i += 1) {
    const a = moving[i];
    if (g.floor) {
      const clear = clearanceAboveFloor(a, g.floor) - margin;
      if (clear < 0) sum += clear * clear;
    }
    for (const b of g.stat) test(a, b);
    for (let j = i + 1; j < moving.length; j += 1) test(a, moving[j]);
  }
  return sum;
}

/** Boîtes de la pièce portée à un état de geste (une par volume). */
export function pieceBoxes(
  gesture: Gesture,
  state: ReturnType<typeof newState>,
  chunk: number,
  shiftY: number
): Box[] {
  const spec = gesture.spec;
  return partsOf(spec).map((part, k) => {
    memberPose(spec, k, state.piece, member);
    emit(
      xf,
      part.kind,
      member.pos[0],
      member.pos[1],
      member.pos[2],
      member.size,
      member.q,
      shiftY
    );
    return boxOfXf(xf, part.kind, { c: 'piece', chunk, member: k }, chunk);
  });
}

/** Volumes mobiles d'un geste à l'instant local `tau` : le bras actif et la pièce. */
export function movingAt(
  gesture: Motion,
  tau: number,
  chunk: number,
  shiftY: number,
  st = newState(),
  pose = newPose(),
  over?: { theta?: number; psi?: number }
): { boxes: Box[]; held: boolean; state: ReturnType<typeof newState> } {
  gesture.at(tau, st, over);
  solvePose(gesture.side, st.cmd, pose);
  const boxes = armBoxes(gesture.side, pose, shiftY);
  if (gesture.carries)
    boxes.push(...pieceBoxes(gesture as Gesture, st, chunk, shiftY));
  return { boxes, held: st.held, state: st };
}

/** Sommets d'une boîte (pour borner le déplacement de chaque point entre deux échantillons). */
function corners(b: Box): number[] {
  const out: number[] = [];
  for (const sx of [-1, 1])
    for (const sy of [-1, 1])
      for (const sz of [-1, 1])
        for (let a = 0; a < 3; a += 1)
          out.push(
            b.c[a] +
              sx * b.h[0] * b.u[0][a] +
              sy * b.h[1] * b.u[1][a] +
              sz * b.h[2] * b.u[2][a]
          );
  return out;
}

/** Plus grand déplacement d'un point d'une boîte mobile entre deux échantillons. */
export function pointStep(a: readonly Box[], b: readonly Box[]): number {
  let max = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    const ca = corners(a[i]);
    const cb = corners(b[i]);
    for (let k = 0; k < 8; k += 1)
      max = Math.max(
        max,
        Math.hypot(
          ca[3 * k] - cb[3 * k],
          ca[3 * k + 1] - cb[3 * k + 1],
          ca[3 * k + 2] - cb[3 * k + 2]
        )
      );
  }
  return max;
}

export type { V3 };
