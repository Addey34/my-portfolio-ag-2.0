import { Quaternion } from 'three';
import { CELL, MODULE_JOINT } from '../../journeyFormations';
import type { Layout, Place, Role, Xf } from '../xf';
import { newXf } from '../xf';

/**
 * PORT-3D-SOLUTIONS-001-R3 — validation mécanique du constructeur.
 *
 * Hors chemin de production : ce module n'est importé que par les tests et par
 * le mode diagnostic local. Il relit la scène telle que le moteur la produit
 * (chaque pièce est une boîte orientée aux dimensions visibles) et cherche :
 *   - toute pénétration entre pièces qui ne se touchent pas volontairement ;
 *   - toute traversée du plan du sol du studio ;
 *   - tout saut de position entre deux échantillons voisins (téléportation).
 *
 * Tolérances (cellules, 1 cellule = 0,3 unité monde) :
 *   PEN = 0,05 — pénétration admise entre deux boîtes en contact : à l'écran,
 *     le joint visible entre deux cubes (0,17 cellule) est plus de trois fois
 *     supérieur, elle n'est donc jamais visible ;
 *   STEP = 0,12 — déplacement maximal d'une pièce entre deux échantillons : la
 *     plus mince des pièces (rayons, 0,28 cellule) est ainsi toujours
 *     rencontrée au moins une fois par un échantillon, une pièce ne peut pas
 *     « tunneler » à travers elle.
 *
 * Limites de la détection : boîtes orientées exactes pour tous les cubes et
 * barres ; les modules « pod » sont des boîtes pleines (leur cavité n'est pas
 * modélisée : détection conservatrice) ; les chanfreins sont ignorés ; la
 * vérification est échantillonnée (pas adaptatif ≤ STEP), pas analytique.
 */
export const PEN = 0.05;
export const STEP = 0.12;

type Vec = [number, number, number];

export interface Box {
  c: Vec;
  /** Demi-dimensions. */
  h: Vec;
  /** Axes locaux (colonnes de la rotation). */
  u: [Vec, Vec, Vec];
  /** Rayon de la sphère englobante. */
  r: number;
  role: Role;
  /** Finition et rang dans la liste de la finition. */
  kind: 'g' | 'a' | 'o' | 'pod' | 'core';
  slot: number;
}

const q = new Quaternion();

/** Dimensions visibles d'une pièce, en cellules (le moteur donne la taille nominale). */
function visible(kind: Box['kind'], s: number): number {
  if (kind === 'pod') return Math.max(0.002, s * 1.25);
  if (kind === 'core') return Math.max(0.002, s * 0.833);
  return Math.max(0.002, s - MODULE_JOINT / CELL);
}

const KINDS = ['g', 'a', 'o', 'pod', 'core'] as const;

/** Boîte orientée d'une pièce émise par le moteur (dimensions visibles, repère de la scène). */
export function boxOfXf(
  xf: Xf,
  kind: Box['kind'],
  role: Role,
  slot: number
): Box {
  const h: Vec = [
    visible(kind, xf.sx) / 2,
    visible(kind, xf.sy) / 2,
    visible(kind, xf.sz) / 2,
  ];
  // Les pods et les cubes du noyau : la taille émise est un facteur de leur côté natif.
  if (kind === 'pod' || kind === 'core') {
    const unit = kind === 'pod' ? 1.25 : 0.833;
    h[0] = Math.max(0.001, xf.sx * unit) / 2;
    h[1] = Math.max(0.001, xf.sy * unit) / 2;
    h[2] = Math.max(0.001, xf.sz * unit) / 2;
  }
  q.set(xf.qx, xf.qy, xf.qz, xf.qw);
  const x = 1 - 2 * (q.y * q.y + q.z * q.z);
  const ux: Vec = [x, 2 * (q.x * q.y + q.z * q.w), 2 * (q.x * q.z - q.y * q.w)];
  const uy: Vec = [
    2 * (q.x * q.y - q.z * q.w),
    1 - 2 * (q.x * q.x + q.z * q.z),
    2 * (q.y * q.z + q.x * q.w),
  ];
  const uz: Vec = [
    2 * (q.x * q.z + q.y * q.w),
    2 * (q.y * q.z - q.x * q.w),
    1 - 2 * (q.x * q.x + q.y * q.y),
  ];
  return {
    c: [xf.x, xf.y, xf.z],
    h,
    u: [ux, uy, uz],
    r: Math.hypot(h[0], h[1], h[2]),
    role,
    kind,
    slot,
  };
}

/** Toutes les pièces visibles du constructeur à l'avancement `w`. */
export function sceneAt(layout: Layout, w: number, t = 0): Box[] {
  const boxes: Box[] = [];
  const xf = newXf();
  for (const kind of KINDS) {
    const list: Place[] = layout[kind === 'pod' ? 'pods' : kind];
    list.forEach((place, slot) => {
      place(t, xf, w);
      if (xf.sx < 1e-4 && xf.sy < 1e-4 && xf.sz < 1e-4) return;
      const role = layout.roles[kind][slot] ?? { c: 'ring' };
      boxes.push(boxOfXf(xf, kind, role, slot));
    });
  }
  return boxes;
}

const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Pénétration (positive) ou séparation (négative) entre deux boîtes orientées :
 * minimum des recouvrements sur les quinze axes séparateurs (SAT).
 */
export function overlap(a: Box, b: Box): number {
  const d: Vec = [b.c[0] - a.c[0], b.c[1] - a.c[1], b.c[2] - a.c[2]];
  let best = Infinity;
  const test = (axis: Vec): boolean => {
    const n = Math.hypot(axis[0], axis[1], axis[2]);
    if (n < 1e-6) return true;
    const l: Vec = [axis[0] / n, axis[1] / n, axis[2] / n];
    const ra =
      a.h[0] * Math.abs(dot(a.u[0], l)) +
      a.h[1] * Math.abs(dot(a.u[1], l)) +
      a.h[2] * Math.abs(dot(a.u[2], l));
    const rb =
      b.h[0] * Math.abs(dot(b.u[0], l)) +
      b.h[1] * Math.abs(dot(b.u[1], l)) +
      b.h[2] * Math.abs(dot(b.u[2], l));
    const o = ra + rb - Math.abs(dot(d, l));
    if (o < best) best = o;
    return o > 0;
  };
  for (let i = 0; i < 3; i += 1) {
    if (!test(a.u[i])) return best;
    if (!test(b.u[i])) return best;
  }
  for (let i = 0; i < 3; i += 1)
    for (let j = 0; j < 3; j += 1) {
      const x = a.u[i];
      const y = b.u[j];
      if (
        !test([
          x[1] * y[2] - x[2] * y[1],
          x[2] * y[0] - x[0] * y[2],
          x[0] * y[1] - x[1] * y[0],
        ])
      )
        return best;
    }
  return best;
}

// ------------------------------------------------------------------ sol du studio
/**
 * Plan du sol dans le repère de la sculpture. La sculpture se pose sur le sol du
 * studio (`FLOOR_Y`, avec un jeu `GAP`) ; sa hauteur d'emprise `extentH` et
 * son échelle `scale` fixent où est le sol dans ses coordonnées ; l'inclinaison
 * `pitch` du groupe fait pencher le plan.
 */
export interface FloorFrame {
  /** Hauteur (cellules) du pivot du groupe au-dessus du centre de la sculpture. */
  centreY: number;
  extentH: number;
  /** Échelle maximale (le jeu au sol, fixe en unités monde, est alors le plus petit en cellules). */
  scale: number;
  pitch: number;
}
export const FLOOR_GAP = 0.16;

/** Altitude (cellules, repère du sol) du point le plus bas d'une boîte, par rapport au sol : positive si elle est au-dessus. */
export function clearanceAboveFloor(box: Box, f: FloorFrame): number {
  const cp = Math.cos(f.pitch);
  const sp = Math.sin(f.pitch);
  // y' = (y + centreY)·cos p − z·sin p ; le plan du sol : y' = −H/2 − GAP/(scale·CELL).
  const floor = -f.extentH / 2 - FLOOR_GAP / (f.scale * CELL);
  const yOf = (p: Vec): number => (p[1] + f.centreY) * cp - p[2] * sp;
  let reach = 0;
  for (let i = 0; i < 3; i += 1) {
    const u = box.u[i];
    reach += box.h[i] * Math.abs(u[1] * cp - u[2] * sp);
  }
  return yOf(box.c) - reach - floor;
}

// ------------------------------------------------------------------ règles de contact
export type Kind =
  | 'floor'
  | 'arm-arm'
  | 'arm-piece'
  | 'arm-ring'
  | 'piece-piece'
  | 'piece-ring'
  | 'self'
  | 'jump';
export interface Violation {
  kind: Kind;
  w: number;
  depth: number;
  a: string;
  b: string;
}

export const label = (b: Box): string => {
  const r = b.role;
  if (r.c === 'ring') return `couronne:${b.kind}${b.slot}`;
  if (r.c === 'arm')
    return `bras${r.side}:${r.part}${r.link !== undefined ? r.link : ''}${r.idx !== undefined ? '.' + r.idx : ''}`;
  return `pièce${r.chunk}.${r.member}`;
};

/** Rang d'une pièce de bras le long de la chaîne épaule → doigts (pour exempter les voisines). */
function chainIndex(r: Extract<Role, { c: 'arm' }>): number {
  switch (r.part) {
    case 'shoulder':
      return 0;
    case 'seg':
      return 1 + (r.link ?? 0) * 6 + (r.idx ?? 0) + (r.link === 1 ? 0 : 0);
    case 'elbow':
      return 6;
    case 'wrist':
      return 12;
    case 'palm':
      return 13;
    default:
      return 14 + (r.idx ?? 0);
  }
}

export interface Context {
  /** Paquet tenu par chaque main (−1 si libre). */
  held: [number, number];
  floor?: FloorFrame;
  /** Contacts voulus supplémentaires : renvoie vrai pour exempter la paire. */
  allow?: (a: Box, b: Box) => boolean;
}

/** Cherche les violations d'une pose : pénétrations (> PEN) et traversée du sol. */
export function checkPose(
  boxes: Box[],
  w: number,
  ctx: Context,
  limit = PEN
): Violation[] {
  const out: Violation[] = [];
  const n = boxes.length;
  for (let i = 0; i < n; i += 1) {
    const a = boxes[i];
    if (ctx.floor) {
      const clear = clearanceAboveFloor(a, ctx.floor);
      if (clear < -limit)
        out.push({ kind: 'floor', w, depth: -clear, a: label(a), b: 'sol' });
    }
    for (let j = i + 1; j < n; j += 1) {
      const b = boxes[j];
      const dx = a.c[0] - b.c[0];
      const dy = a.c[1] - b.c[1];
      const dz = a.c[2] - b.c[2];
      const reach = a.r + b.r;
      if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
      const kind = pairKind(a, b, ctx);
      if (!kind) continue;
      if (ctx.allow?.(a, b)) continue;
      const o = overlap(a, b);
      if (o > limit) out.push({ kind, w, depth: o, a: label(a), b: label(b) });
    }
  }
  return out;
}

/** Nature de la paire, ou `null` si le contact est voulu (jamais une violation). */
export function pairKind(a: Box, b: Box, ctx: Context): Kind | null {
  const ra = a.role;
  const rb = b.role;
  if (ra.c === 'ring' && rb.c === 'ring') return null;
  if (ra.c === 'arm' && rb.c === 'arm') {
    if (ra.side === rb.side) {
      return Math.abs(chainIndex(ra) - chainIndex(rb)) <= 2 ? null : 'self';
    }
    return 'arm-arm';
  }
  if (ra.c === 'arm' || rb.c === 'arm') {
    const arm = (ra.c === 'arm' ? ra : rb) as Extract<Role, { c: 'arm' }>;
    const other = ra.c === 'arm' ? rb : ra;
    if (other.c === 'ring') return arm.part === 'shoulder' ? null : 'arm-ring';
    if (other.c === 'piece') {
      // La main tient son paquet : ses doigts, sa paume et son poignet le touchent voulument.
      if (
        ctx.held[arm.side] === other.chunk &&
        (arm.part === 'finger' || arm.part === 'palm')
      )
        return null;
      return 'arm-piece';
    }
    return null;
  }
  if (ra.c === 'piece' && rb.c === 'piece') {
    // Au sein d'un même paquet, les pièces suivent la disposition finale : contrôlée à part.
    return ra.chunk === rb.chunk ? null : 'piece-piece';
  }
  return 'piece-ring';
}

// ------------------------------------------------------------------ échantillonnage
export interface SweepOptions {
  floor?: FloorFrame;
  /** Pas d'avancement minimal et maximal. */
  dwMin?: number;
  dwMax?: number;
  t?: number;
  allow?: Context['allow'];
}

export interface SweepResult {
  samples: number;
  violations: Violation[];
  /** Plus grand déplacement d'une pièce entre deux échantillons, et où. */
  maxStep: { step: number; w: number; piece: string };
  /** Plus petit dégagement au sol (cellules) rencontré. */
  minFloor: number;
}

const stepOf = (a: Box[], b: Box[]): { step: number; piece: string } => {
  let max = 0;
  let piece = '';
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i += 1) {
    if (a[i].kind !== b[i].kind || a[i].slot !== b[i].slot) continue;
    const d = Math.hypot(
      a[i].c[0] - b[i].c[0],
      a[i].c[1] - b[i].c[1],
      a[i].c[2] - b[i].c[2]
    );
    if (d > max) {
      max = d;
      piece = label(a[i]);
    }
  }
  return { step: max, piece };
};

/**
 * Parcourt la construction de `w` = 0 à 1 par pas adaptatif : le pas se réduit
 * tant qu'une pièce se déplace de plus de STEP entre deux échantillons. Comme la
 * construction est une fonction pure de `w`, le démontage (w décroissant) passe
 * exactement par les mêmes poses : il est couvert par le même balayage.
 */
export function sweep(layout: Layout, options: SweepOptions = {}): SweepResult {
  const dwMin = options.dwMin ?? 0.0002;
  const dwMax = options.dwMax ?? 0.01;
  const t = options.t ?? 0;
  const violations: Violation[] = [];
  let samples = 0;
  let minFloor = Infinity;
  let maxStep = { step: 0, w: 0, piece: '' };
  const probeCtx = (w: number): Context => ({
    held: layout.probe(w).held,
    floor: options.floor,
    allow: options.allow,
  });
  let w = 0;
  let prev = sceneAt(layout, 0, t);
  const first = checkPose(prev, 0, probeCtx(0));
  violations.push(...first);
  samples += 1;
  let dw = dwMax;
  while (w < 1) {
    const next = Math.min(1, w + dw);
    const boxes = sceneAt(layout, next, t);
    const { step, piece } = stepOf(prev, boxes);
    if (step > STEP && dw > dwMin) {
      dw = Math.max(dwMin, dw / 2);
      continue;
    }
    if (step > maxStep.step) maxStep = { step, w: next, piece };
    samples += 1;
    violations.push(...checkPose(boxes, next, probeCtx(next)));
    if (options.floor)
      for (const b of boxes)
        minFloor = Math.min(minFloor, clearanceAboveFloor(b, options.floor));
    prev = boxes;
    w = next;
    if (step < STEP / 2) dw = Math.min(dwMax, dw * 1.5);
  }
  return { samples, violations, maxStep, minFloor };
}

/** Regroupe les violations par couple de pièces : pire profondeur et plage d'avancement. */
export function summarise(violations: Violation[]): {
  key: string;
  kind: Kind;
  worst: number;
  from: number;
  to: number;
  n: number;
}[] {
  const map = new Map<
    string,
    {
      key: string;
      kind: Kind;
      worst: number;
      from: number;
      to: number;
      n: number;
    }
  >();
  for (const v of violations) {
    const key = `${v.kind} ${v.a} × ${v.b}`;
    const e = map.get(key);
    if (!e)
      map.set(key, {
        key,
        kind: v.kind,
        worst: v.depth,
        from: v.w,
        to: v.w,
        n: 1,
      });
    else {
      e.worst = Math.max(e.worst, v.depth);
      e.from = Math.min(e.from, v.w);
      e.to = Math.max(e.to, v.w);
      e.n += 1;
    }
  }
  return [...map.values()].sort((x, y) => y.worst - x.worst);
}
