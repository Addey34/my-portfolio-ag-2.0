import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { CELL, MODULE_JOINT } from '../journeyFormations';
import type { Layout, Place, PlanTables, Probe, Role, ShapeId, Xf } from './xf';

/**
 * PORT-3D-SOLUTIONS-001-R2 — le constructeur, perfectionné.
 *
 * Une sculpture mécanique unique : une couronne de cubes (le gyroscope déplié
 * en moyeu, inclinée vers le visiteur), deux bras articulés faits de cubes et de
 * modules, et un magasin de matière tenu dans la couronne. Les mêmes pièces
 * forment le constructeur pour les quatre prestations ; seul son comportement
 * change. Chaque comportement est un scénario (`Script`) : des paquets de
 * matière que les mains prélèvent dans le magasin et posent à leur place,
 * éventuellement en se les passant, puis des manipulations (torsion de couches
 * ou de blocs) de la réalisation terminée.
 *
 * Geste d'une main : approche du paquet, pince qui se règle sur la pièce
 * saisie (prise par le dessus, jamais dans la matière), transport, descente
 * d'emboîtement, ouverture, retrait. Le paquet peut tourner pendant le trajet.
 *
 * Tout est une fonction pure de l'avancement `w` (0 : matière au repos, bras
 * repliés ; 1 : réalisation terminée, bras en position de repos) : le même `w`
 * donne la même image, la construction se joue donc aussi à l'envers. Aucun
 * objet n'est créé dans le chemin d'une image.
 */
export type V3 = readonly [number, number, number];
type Vec = [number, number, number];
export type Kind = 'g' | 'a' | 'o' | 'pod' | 'core';

/** Une pièce de la réalisation, dans le repère local de son paquet (cellules). */
export interface Member {
  kind: Kind;
  size: V3;
  at: V3;
  tone?: number;
  /** Teinte après le passage de main : la pièce a été « traitée ». */
  tone2?: number;
  glow?: number;
  /** Rotation de la pièce dans le magasin (radians) ; elle s'aligne à la prise. */
  tilt?: V3;
  /** Orientation finale de la pièce dans la réalisation (Euler, radians) ; identité par défaut. */
  rot?: V3;
  /** La pièce s'éclaire à chaque passage de module de main en main (porte de traitement). */
  pulse?: boolean;
  /** Circulation symbolique : l'éclat de la pièce parcourt la réalisation terminée (phase en tours). */
  flow?: number;
}

/**
 * Réglage d'un geste (un paquet, une main), choisi hors ligne par le planificateur sous contraintes
 * (`diag/assemblage.diag.test.ts`) : prise, pré-saisie et dégagement qui évitent l'ouvrage déjà posé.
 */
export interface ActionTune {
  /** Pièce saisie (indice dans le paquet) et décalage latéral de la pince. */
  grip?: { m: number; lat: number };
  /** Point de pré-saisie, relatif à la prise. */
  pre?: V3;
  /** Point de dégagement après la pose, relatif à la pose. */
  lift?: V3;
  /** Trajet du paquet choisi hors ligne : déploiement, hauteur du sommet, position du sommet, course d'insertion. */
  route?: { ga: number; lift: number; frac: number; len?: number };
}

/** Un paquet de matière, porté d'un seul geste (ou de deux, avec passage de main). */
export interface Chunk {
  /** Réglages hors ligne du geste de chaque main : [main gauche, main droite]. */
  tune?: [ActionTune | undefined, ActionTune | undefined];
  /** Main qui le prélève : 0 gauche, 1 droite. */
  side: 0 | 1;
  /** Position finale du centre du paquet. */
  anchor: V3;
  members: Member[];
  /**
   * Passage de main : point de rencontre et main qui termine le geste. `axis` (normale du cadre franchi),
   * `lead` (longueur d'alignement) et `through` (paquet traversé) permettent au module de passer
   * droit dans l'ouverture d'une structure déjà posée.
   */
  via?: {
    at: V3;
    side: 0 | 1;
    axis?: V3;
    lead?: number;
    pass?: V3;
    through?: number[];
  };
  /** Direction d'insertion (par défaut : par le dessus) et distance de la dernière approche. */
  insert?: V3;
  insertLen?: number;
  /** Rotation autour de la verticale que le paquet perd en route (radians). */
  spin?: number;
  /** Paquets qui doivent être posés (mains retirées) avant que celui-ci soit approché ; par défaut, le précédent. */
  after?: number[];
  /** Le geste peut commencer pendant que l'autre main travaille : à n'utiliser que si le validateur l'admet. */
  parallel?: boolean;
}

/** Torsion d'un sous-ensemble de la réalisation par une main. */
export interface Twist {
  axis: 0 | 1 | 2;
  pivot: V3;
  /** Pièces concernées, d'après leur position courante. */
  layer: (x: number, y: number, z: number) => boolean;
  w0: number;
  w1: number;
  side: 0 | 1;
  /** Pièce que la main tient pendant la torsion : [paquet, pièce]. */
  grip: readonly [number, number];
  dir?: 1 | -1;
  /** Écartement du bloc pendant la manipulation (il se dégage, tourne, se réemboîte). */
  out?: V3;
  /** Angle total (radians) ; un quart de tour par défaut. */
  angle?: number;
}

export interface Script {
  id: ShapeId;
  view: { yaw: number; pitch: number };
  extent: { w: number; h: number };
  /** Décalage vertical de toute la sculpture (centrage dans le cadre). */
  shiftY: number;
  /** Hauteur de la réalisation au-dessus de son repère d'écriture. */
  lift: number;
  chunks: Chunk[];
  twists?: Twist[];
  /** Position de repos des mains, réalisation terminée. */
  rest: readonly [V3, V3];
  /** Avancement où s'achève la pose des paquets (le reste : manipulations). */
  placeEnd?: number;
  /** Durée de la construction (ms). */
  duration?: number;
}

// ------------------------------------------------------------ repère du constructeur
export const HUB_Z = -0.5;
/** Hauteur de la couronne : sous la réalisation, qu'elle ne masque pas. */
export const HUB_Y = -2.4;
export const RING_R = 2.7;
export const LINK = 6.6;
/** Inclinaison de la couronne vers le visiteur (radians autour de x). */
export const TILT = -0.42;
export const SHOULDER_X = 4.4;
/** Position d'attente des mains : pinces levées devant le magasin, coudes écartés. */
const NEUTRAL: readonly [V3, V3] = [
  [-3.2, HUB_Y + 5.4, 3.8],
  [3.2, HUB_Y + 5.4, 3.8],
];
export const MAGAZINE: V3 = [0, HUB_Y, HUB_Z];
/** Longueur des doigts : du poignet à la pointe de la pince. */
export const TIP = 2.4;
/** Direction des doigts (du poignet vers la pointe) pour la main gauche ; miroir pour la droite. */
export const FD: Vec = [0.43, -0.735, -0.525];
/** Réglages de la mécanique, mis au point avec le validateur (diag/). */
export const TUNE = {
  exit: 2.4,
  margin: 0.6,
  hover: 0.8,
  retreatUp: 1.2,
  f0: 0.08,
  seat: 1.2,
  reach: 1.3,
  carry: 1.3,
  linkR: 0.75,
  ringHalf: 0.75,
  floorMargin: 0.3,
  armGap: 1.6,
  frame: 1.2,
};
const F0 = 0.12;

/** Arête d'un cube du magasin (cellules). */
export const RESERVE = 0.6;
/** Arête au magasin : un module penché y est plus petit, pour que ses angles ne touchent pas les voisins. */
export const reserveOf = (m: Member): number =>
  m.tilt ? RESERVE * 0.62 : RESERVE;

const smooth = (v: number): number => {
  const k = Math.min(1, Math.max(0, v));
  return k * k * (3 - 2 * k);
};
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number, out: Vec): void => {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
};
const dist3 = (a: V3, b: V3): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Décalage du poignet par rapport à la pointe de la pince. */
export const holdOf = (side: 0 | 1): V3 => {
  const m = side === 0 ? 1 : -1;
  return [-FD[0] * m * TIP, -FD[1] * TIP, -FD[2] * TIP];
};
/** Épaule d'un bras. */
export const shoulderOf = (side: 0 | 1): V3 => [
  side === 0 ? -SHOULDER_X : SHOULDER_X,
  HUB_Y,
  HUB_Z,
];
export const neutralOf = (side: 0 | 1): V3 => NEUTRAL[side];

// ------------------------------------------------------------ chemins lissés
/** Spline de Hermite à tangentes finies : continue en vitesse, immobile à ses extrémités. */
export interface Path {
  pts: Vec[];
  ts: number[];
}
export function makePath(
  points: readonly V3[],
  weights: readonly number[]
): Path {
  const pts = points.map((p): Vec => [p[0], p[1], p[2]]);
  const len: number[] = [];
  for (let k = 0; k < pts.length - 1; k += 1)
    len.push(Math.max(0.6, dist3(pts[k], pts[k + 1])) * (weights[k] ?? 1));
  const sum = len.reduce((a, b) => a + b, 0);
  const ts = [0];
  let acc = 0;
  for (const l of len) {
    acc += l;
    ts.push(acc / sum);
  }
  return { pts, ts };
}
export function pathAt(path: Path, u: number, out: Vec): void {
  const { pts, ts } = path;
  const n = pts.length;
  if (u <= 0 || n === 1) {
    out[0] = pts[0][0];
    out[1] = pts[0][1];
    out[2] = pts[0][2];
    return;
  }
  if (u >= 1) {
    const e = pts[n - 1];
    out[0] = e[0];
    out[1] = e[1];
    out[2] = e[2];
    return;
  }
  let k = 0;
  while (k < n - 2 && u > ts[k + 1]) k += 1;
  const h = ts[k + 1] - ts[k];
  const s = (u - ts[k]) / h;
  const s2 = s * s;
  const s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1;
  const h10 = s3 - 2 * s2 + s;
  const h01 = -2 * s3 + 3 * s2;
  const h11 = s3 - s2;
  for (let a = 0; a < 3; a += 1) {
    const m0 =
      k === 0 ? 0 : (pts[k + 1][a] - pts[k - 1][a]) / (ts[k + 1] - ts[k - 1]);
    const m1 =
      k + 1 === n - 1 ? 0 : (pts[k + 2][a] - pts[k][a]) / (ts[k + 2] - ts[k]);
    out[a] =
      h00 * pts[k][a] + h10 * h * m0 + h01 * pts[k + 1][a] + h11 * h * m1;
  }
}

// ------------------------------------------------------------ bras (cinématique inverse)
export interface Arm {
  s: Vector3;
  e: Vector3;
  w: Vector3;
}
/** Réglage expérimental du pôle du coude (travail), mis au point avec le validateur. */
export const POLE_WORK: [number, number, number] = [1.2, 0.2, -0.2];
/** Direction du coude au repos : vers l'extérieur et un peu vers l'arrière. */
export const IDLE_POLE: [number, number, number] = [1.0, 0.3, -0.3];
const tDir = new Vector3();
const tPole = new Vector3();
const tPerp = new Vector3();

/** Pose un bras à deux segments égaux sur la cible (la cible est ramenée à la portée). */
export function solveArm(
  side: 0 | 1,
  target: V3,
  arm: Arm,
  idle = 0,
  psi = 0
): void {
  const sh = shoulderOf(side);
  arm.s.set(sh[0], sh[1], sh[2]);
  tDir.set(target[0] - sh[0], target[1] - sh[1], target[2] - sh[2]);
  const dist = tDir.length();
  if (dist > 1e-6) tDir.multiplyScalar(1 / dist);
  else tDir.set(0, 0, 1);
  const reach = Math.min(2 * LINK - 0.05, Math.max(0.7, dist));
  arm.w.copy(tDir).multiplyScalar(reach).add(arm.s);
  const half = reach / 2;
  const bulge = Math.sqrt(Math.max(0, LINK * LINK - half * half));
  const sign = side === 0 ? -1 : 1;
  // Au travail, le coude s'écarte vers l'extérieur ; au repos, il se lève : les bras forment un V devant le magasin.
  tPole.set(
    sign * lerp(POLE_WORK[0], IDLE_POLE[0], idle),
    lerp(POLE_WORK[1], IDLE_POLE[1], idle),
    lerp(POLE_WORK[2], IDLE_POLE[2], idle)
  );
  tPerp.copy(tPole).addScaledVector(tDir, -tPole.dot(tDir));
  // Singularité du pôle : quand le bras s'aligne sur la direction du coude, le plan du coude tournerait d'un
  // coup. On y mêle progressivement une direction de secours (vers l'avant), toujours définie ici, de sorte
  // que le coude pivote de façon continue.
  const plen = tPerp.length();
  if (plen < 0.6) {
    tAux.set(0, 0, 1).addScaledVector(tDir, -tDir.z);
    tPerp.addScaledVector(tAux, 1.2 * (1 - plen / 0.6));
  }
  if (tPerp.lengthSq() < 1e-6) tPerp.set(0, 1, 0);
  tPerp.normalize();
  if (psi !== 0) {
    // Pivot du coude autour de l'axe épaule → poignet : choisi à la compilation pour dégager le bras.
    tPole.crossVectors(tDir, tPerp);
    tPerp.multiplyScalar(Math.cos(psi)).addScaledVector(tPole, Math.sin(psi));
  }
  arm.e.copy(arm.s).addScaledVector(tDir, half).addScaledVector(tPerp, bulge);
}

// ------------------------------------------------------------ dégagement du bras (planification du coude)
interface Aabb {
  lo: Vec;
  hi: Vec;
}
/** Distance d'un point à une boîte alignée. */
function pointBox(x: number, y: number, z: number, b: Aabb): number {
  const dx = Math.max(b.lo[0] - x, 0, x - b.hi[0]);
  const dy = Math.max(b.lo[1] - y, 0, y - b.hi[1]);
  const dz = Math.max(b.lo[2] - z, 0, z - b.hi[2]);
  return Math.hypot(dx, dy, dz);
}
/** Enfoncement (cellules) d'un segment épais dans un ensemble de boîtes : 0 si dégagé. */
function segmentPenalty(
  a: Vector3,
  b: Vector3,
  radius: number,
  boxes: readonly Aabb[],
  skip: number
): number {
  let pen = 0;
  const n = 10;
  for (let i = skip; i <= n; i += 1) {
    const t = i / n;
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const z = a.z + (b.z - a.z) * t;
    for (const box of boxes) {
      const d = pointBox(x, y, z, box);
      if (d < radius) pen += (radius - d) * (radius - d);
    }
  }
  return pen;
}
/** Distance minimale entre deux segments échantillonnés (bras contre bras). */
function segmentGap(
  a0: Vector3,
  a1: Vector3,
  b0: Vector3,
  b1: Vector3
): number {
  let best = Infinity;
  for (let i = 0; i <= 6; i += 1) {
    const ta = i / 6;
    const x = a0.x + (a1.x - a0.x) * ta;
    const y = a0.y + (a1.y - a0.y) * ta;
    const z = a0.z + (a1.z - a0.z) * ta;
    for (let j = 0; j <= 6; j += 1) {
      const tb = j / 6;
      const d = Math.hypot(
        x - (b0.x + (b1.x - b0.x) * tb),
        y - (b0.y + (b1.y - b0.y) * tb),
        z - (b0.z + (b1.z - b0.z) * tb)
      );
      if (d < best) best = d;
    }
  }
  return best;
}

/** Angle d'une table, ramené dans [−π, π) : c'est la valeur que la planification a évaluée. */
function angleAt(table: Float64Array, w: number): number {
  const a = interpPsi(table, w);
  return a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
}
/** Valeur lissée (Catmull-Rom) d'une table d'angles échantillonnée sur [0, 1]. */
function interpPsi(table: Float64Array, w: number): number {
  const n = table.length - 1;
  const x = Math.min(1, Math.max(0, w)) * n;
  const k = Math.min(n - 1, Math.floor(x));
  const t = x - k;
  const p0 = table[Math.max(0, k - 1)];
  const p1 = table[k];
  const p2 = table[k + 1];
  const p3 = table[Math.min(n, k + 2)];
  return (
    0.5 *
    (2 * p1 +
      (p2 - p0) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
  );
}

// ------------------------------------------------------------ magasin de matière
/** Pas de la grille du magasin (cellules) : un cube de réserve visible mesure 0,43. */
export const PITCH = RESERVE + 0.08;
/** Rayons d'alu derrière le magasin : dans le plan de la couronne, en retrait. */
const SPOKE_Z = -0.95;
const SPOKE_HALF = 0.14;
/** Vrai si un cube de réserve en `c` (repère de la couronne) toucherait un rayon. */
function hitsSpoke(lx: number, ly: number, lz: number): boolean {
  const reserveHalf = (RESERVE - MODULE_JOINT / CELL) / 2;
  const reach = SPOKE_HALF + reserveHalf;
  if (Math.abs(lz - SPOKE_Z) >= reach) return false;
  return Math.abs(lx) < reach || Math.abs(ly) < reach;
}
/**
 * Cellules du magasin : une tranche serrée de petits cubes (5 × 5 sur trois couches),
 * dans le repère incliné de la couronne, tenue devant les rayons. Chaque cube peut sortir
 * vers l'avant sans en toucher un autre, et la tranche tient dans le vide de la couronne.
 */
function magazineCells(count: number): V3[] {
  const cells: V3[] = [];
  const out = new Vector3();
  for (let iz = 0; iz < 4; iz += 1)
    for (let iy = -2; iy <= 2; iy += 1)
      for (let ix = -2; ix <= 2; ix += 1) {
        const lx = ix * PITCH;
        const ly = iy * PITCH;
        const lz = iz * PITCH;
        if (Math.abs(ix) === 2 && Math.abs(iy) === 2) continue;
        if (hitsSpoke(lx, ly, lz)) continue;
        ringPoint(lx, ly, lz, out);
        cells.push([out.x, out.y, out.z]);
      }
  return cells.slice(0, count);
}

/** Normale de la couronne (vers la caméra) : axe de sortie du magasin. */
export const NRING: V3 = (() => {
  const a = new Vector3();
  const b = new Vector3();
  ringPoint(0, 0, 0, a);
  ringPoint(0, 0, 1, b);
  b.sub(a).normalize();
  return [b.x, b.y, b.z];
})();

// ------------------------------------------------------------ compilation d'un scénario
interface Seg {
  side: 0 | 1;
  t0: number;
  t1: number;
  /** Chemin lissé du repère du paquet pendant ce tronçon. */
  path?: Path;
}
interface Action {
  side: 0 | 1;
  /** Paquet que la main tient pendant ce geste. */
  chunk: number;
  a0: number;
  pick: number;
  place: number;
  /** Fin du retrait : la main est libre. */
  end: number;
  /** Largeur de la pièce que la pince saisit (cellules). */
  width: number;
  /** Position du poignet à la saisie, à la pose et après le retrait (calculées une fois). */
  pickPos: Vec;
  placePos: Vec;
  retreat: Vec;
  /** Position de pré-saisie, et chemins d'approche et de retrait. */
  pre: Vec;
  approach: Path | null;
  away: Path | null;
  /** Écrit la position du poignet à l'avancement `w`. */
  carry: (w: number, out: Vec) => void;
}
interface ChunkState {
  pos: Vec;
  prog: number;
  grasp: number;
  /** Croissance du paquet pendant le transport (0 : compact, 1 : à taille finale). */
  grow: number;
  f: number;
  /** Rotation courante autour de la verticale (radians). */
  spin: number;
}
interface Rig {
  arms: [Arm, Arm];
  open: [number, number];
  /** Position voulue du poignet (avant ramener à la portée). */
  want: [Vec, Vec];
  holding: [boolean, boolean];
  /** Part du repos (coudes levés) : 1 hors travail, 0 en plein geste. */
  idle: [number, number];
  /** Écartement des doigts refermés (largeur de la pièce tenue). */
  grip: [number, number];
  /** Pré-fermeture des doigts pendant l'approche (0 à 1). */
  pre: [number, number];
  /** Lacet de la pince autour de la verticale (radians). */
  theta: [number, number];
  chunks: ChunkState[];
}

export const SIZE_UNIT: Record<Kind, number> = {
  g: 1,
  a: 1,
  o: 1,
  pod: 1.25,
  core: 0.833,
};
/** Nombre de pièces du constructeur lui-même, par finition. */
export const RIG_COUNT: Record<Kind, number> = {
  g: 40,
  a: 12,
  o: 4,
  pod: 6,
  core: 0,
};

const qa = new Quaternion();
const qb = new Quaternion();
const qr = new Quaternion();
const qT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), TILT);
const vA = new Vector3();
const vB = new Vector3();
const vC = new Vector3();
const vD = new Vector3();
const vE = new Vector3();
const mB = new Matrix4();
const AXIS_Y = new Vector3(0, 1, 0);
const tAux = new Vector3();
const qy = new Quaternion();
const fdT = new Vector3();
const spT = new Vector3();
const liT = new Vector3();
const hqT = new Quaternion();

export function emit(
  o: Xf,
  kind: Kind,
  x: number,
  y: number,
  z: number,
  size: V3,
  q: Quaternion,
  shiftY: number,
  tone = 0,
  glow = 0
): void {
  const unit = SIZE_UNIT[kind];
  o.x = x;
  o.y = y + shiftY;
  o.z = z;
  o.sx = size[0] / unit;
  o.sy = size[1] / unit;
  o.sz = size[2] / unit;
  o.qx = q.x;
  o.qy = q.y;
  o.qz = q.z;
  o.qw = q.w;
  o.tone = tone;
  // Le graphite et l'alu reçoivent un léger éclat pour rester lisibles en petit (mobile).
  o.glow = Math.max(glow, kind === 'g' || kind === 'a' ? 0.3 : 0);
}

/** Base orthonormée (x = axe, y ≈ haut) en quaternion. */
export function basis(axis: Vector3, out: Quaternion): void {
  vA.copy(axis).normalize();
  vB.set(0, 1, 0);
  if (Math.abs(vA.dot(vB)) > 0.98) vB.set(0, 0, 1);
  vB.addScaledVector(vA, -vB.dot(vA)).normalize();
  vC.crossVectors(vA, vB);
  mB.makeBasis(vA, vB, vC);
  out.setFromRotationMatrix(mB);
}

/** Pose d'un point du plan de la couronne (inclinée), centre de la couronne pour origine. */
export function ringPoint(
  lx: number,
  ly: number,
  lz: number,
  out: Vector3
): void {
  const c = Math.cos(TILT);
  const s = Math.sin(TILT);
  out.set(lx, ly * c - lz * s + HUB_Y, ly * s + lz * c + HUB_Z);
}

/**
 * Adapte un scénario à un cadre plus étroit (portrait) : la réalisation
 * rétrécit autour de son axe, le constructeur garde sa taille et ses bras.
 */
export function fitScript(source: Script, k: number, z0: number): Script {
  const sc = (p: V3): V3 => [p[0] * k, p[1] * k, z0 + (p[2] - z0) * k];
  const un = (x: number, y: number, z: number): [number, number, number] => [
    x / k,
    y / k,
    z0 + (z - z0) / k,
  ];
  return {
    ...source,
    chunks: source.chunks.map((c) => ({
      ...c,
      anchor: sc(c.anchor),
      via: c.via ? { ...c.via, at: sc(c.via.at) } : undefined,
      members: c.members.map((m) => ({
        ...m,
        at: [m.at[0] * k, m.at[1] * k, m.at[2] * k] as V3,
        size: [m.size[0] * k, m.size[1] * k, m.size[2] * k] as V3,
      })),
    })),
    rest: [sc(source.rest[0]), sc(source.rest[1])],
    twists: source.twists?.map((t) => ({
      ...t,
      pivot: sc(t.pivot),
      out: t.out ? ([t.out[0] * k, t.out[1] * k, t.out[2] * k] as V3) : t.out,
      layer: (x: number, y: number, z: number) => {
        const p = un(x, y, z);
        return t.layer(p[0], p[1], p[2]);
      },
    })),
  };
}

export type { PlanTables };

export function compile(source: Script, plan?: PlanTables): Layout {
  const up = (p: V3): V3 => [p[0], p[1] + source.lift, p[2]];
  const script: Script = {
    ...source,
    chunks: source.chunks.map((c) => ({
      ...c,
      anchor: up(c.anchor),
      via: c.via ? { ...c.via, at: up(c.via.at) } : undefined,
    })),
    rest: [up(source.rest[0]), up(source.rest[1])],
    twists: source.twists?.map((t) => ({
      ...t,
      pivot: up(t.pivot),
      layer: (x: number, y: number, z: number) =>
        t.layer(x, y - source.lift, z),
    })),
  };
  const { chunks } = script;
  const shiftY = script.shiftY;
  // -- prise : pour chaque paquet et chaque main, la pièce que la pince saisit par le dessus.
  interface Grip {
    m: number;
    /** Décalage latéral le long du paquet (la pince se tient vers son bord, côté de la main). */
    lat: number;
    /** Largeur de la pièce entre les doigts. */
    width: number;
  }
  const grips: [Grip, Grip][] = chunks.map((chunk) => {
    const pick = (side: 0 | 1): Grip => {
      const sign = side === 0 ? -1 : 1;
      let best = 0;
      let bestScore = -Infinity;
      chunk.members.forEach((def, m) => {
        const score =
          def.at[1] +
          def.size[1] / 2 +
          sign * def.at[0] * 0.15 -
          0.2 * Math.abs(def.at[2]);
        if (score > bestScore) {
          bestScore = score;
          best = m;
        }
      });
      const forced = chunk.tune?.[side]?.grip;
      if (forced) {
        const f = chunk.members[forced.m];
        return {
          m: forced.m,
          lat: forced.lat,
          width: Math.min(f.size[0], f.size[2]),
        };
      }
      const def = chunk.members[best];
      const lat = sign * Math.max(0.45, Math.min(4.5, def.size[0] / 2 - 0.9));
      return {
        m: best,
        lat:
          def.size[0] < 1.4 && chunk.members.length === 1 ? sign * 0.45 : lat,
        width: Math.min(def.size[0], def.size[2]),
      };
    };
    return [pick(0), pick(1)];
  });
  // -- planification : chaque main enchaîne ses gestes, les deux mains travaillent en parallèle.
  const REACH = TUNE.reach;
  const CARRY = TUNE.carry;
  const REL = 0.55;
  const cursor = [0, 0];
  const raw: Seg[][] = [];
  /** Fin (geste terminé, main retirée) de chaque paquet, pour les attentes `after`. */
  const clear: number[] = [];
  let totalTime = 0;
  chunks.forEach((chunk, i) => {
    const sides = chunk.via ? [chunk.side, chunk.via.side] : [chunk.side];
    const list: Seg[] = [];
    let ready = 0;
    for (const j of chunk.after ?? (chunk.parallel || i === 0 ? [] : [i - 1]))
      ready = Math.max(ready, (clear[j] ?? 0) + REACH);
    sides.forEach((side) => {
      const t0 = Math.max(cursor[side] + REACH, ready);
      const t1 = t0 + CARRY;
      cursor[side] = t1 + REL;
      ready = t1 + 0.1;
      totalTime = Math.max(totalTime, t1);
      list.push({
        side,
        t0,
        t1,
      });
    });
    clear[i] = list[list.length - 1].t1 + REL;
    raw.push(list);
  });
  const placeEnd = script.placeEnd ?? 0.9;
  const scale = placeEnd / (totalTime + REL);
  const segs: Seg[][] = raw.map((list) =>
    list.map((s) => ({ ...s, t0: s.t0 * scale, t1: s.t1 * scale }))
  );
  const reach = REACH * scale;
  const rel = REL * scale;
  const pickOrder = segs.map((list) => list[0].t0);

  // -- magasin : tranche de cubes de réserve tenue dans la couronne, épluchée par l'avant.
  const total = chunks.reduce((n, c) => n + c.members.length, 0);
  const cells = magazineCells(total);
  const slabBox: { lo: Vec; hi: Vec } = {
    lo: [Infinity, Infinity, Infinity],
    hi: [-Infinity, -Infinity, -Infinity],
  };
  for (const c of cells)
    for (let a = 0; a < 3; a += 1) {
      slabBox.lo[a] = Math.min(slabBox.lo[a], c[a] - RESERVE / 2);
      slabBox.hi[a] = Math.max(slabBox.hi[a], c[a] + RESERVE / 2);
    }
  // Les paquets sont servis dans l'ordre de leur prise et prélèvent la couche la plus
  // avancée vers la caméra, le long de la normale de la couronne : ce qui reste du magasin
  // est toujours derrière eux, aucun cube ne traverse un autre pour sortir.
  const takeOrder = chunks
    .map((_, i) => i)
    .sort((a, b) => (pickOrder[a] ?? a) - (pickOrder[b] ?? b));
  const slots: V3[][] = chunks.map(() => []);
  const free = cells.slice();
  for (const i of takeOrder) {
    const chunk = chunks[i];
    const sign = chunk.side === 0 ? -1 : 1;
    const front = (p: V3): number =>
      (p[0] - MAGAZINE[0]) * NRING[0] +
      (p[1] - MAGAZINE[1]) * NRING[1] +
      (p[2] - MAGAZINE[2]) * NRING[2];
    free.sort(
      (p, q) =>
        Math.round((front(q) - front(p)) * 10) ||
        sign * (p[0] - q[0]) * -1 ||
        p[1] - q[1] ||
        p[2] - q[2]
    );
    slots[i] = free.splice(0, chunk.members.length);
  }
  const reserve: V3[] = slots.map((list) => {
    const c: Vec = [0, 0, 0];
    for (const p of list) {
      c[0] += p[0] / list.length;
      c[1] += p[1] / list.length;
      c[2] += p[2] / list.length;
    }
    return c;
  });

  // -- emprise finale de chaque paquet (dégagement du transport)
  interface Bounds {
    lo: Vec;
    hi: Vec;
  }
  const bounds: Bounds[] = chunks.map((chunk) => {
    const b: Bounds = {
      lo: [Infinity, Infinity, Infinity],
      hi: [-Infinity, -Infinity, -Infinity],
    };
    for (const m of chunk.members) {
      // Rayon englobant pour les pièces tournées (conservateur).
      const half = m.rot || m.tilt ? Math.max(...m.size) / 2 : null;
      for (let a = 0; a < 3; a += 1) {
        const h = half ?? m.size[a] / 2;
        b.lo[a] = Math.min(b.lo[a], chunk.anchor[a] + m.at[a] - h);
        b.hi[a] = Math.max(b.hi[a], chunk.anchor[a] + m.at[a] + h);
      }
    }
    return b;
  });
  /** Hauteur de transit du paquet `i` : au-dessus de tout ce qui est déjà posé sur son passage. */
  // Boîtes alignées de chaque pièce à sa place finale (les pièces tournées : cube englobant, conservateur).
  const memberBoxes = chunks.map((chunk) =>
    chunk.members.map((m): Aabb => {
      const half = m.rot || m.tilt ? Math.max(...m.size) / 2 : null;
      const h = (a: number): number => half ?? m.size[a] / 2;
      return {
        lo: [
          chunk.anchor[0] + m.at[0] - h(0),
          chunk.anchor[1] + m.at[1] - h(1),
          chunk.anchor[2] + m.at[2] - h(2),
        ],
        hi: [
          chunk.anchor[0] + m.at[0] + h(0),
          chunk.anchor[1] + m.at[1] + h(1),
          chunk.anchor[2] + m.at[2] + h(2),
        ],
      };
    })
  );
  const transitY = (
    i: number,
    from: V3,
    to: V3,
    placedBefore: number[]
  ): number => {
    const b = bounds[i];
    const hx = (b.hi[0] - b.lo[0]) / 2 + 0.05;
    const hz = (b.hi[2] - b.lo[2]) / 2 + 0.05;
    const bottom = b.lo[1] - chunks[i].anchor[1];
    let y = to[1];
    const x0 = Math.min(from[0], to[0]) - hx;
    const x1 = Math.max(from[0], to[0]) + hx;
    const z0 = Math.min(from[2], to[2]) - hz;
    const z1 = Math.max(from[2], to[2]) + hz;
    for (const j of placedBefore)
      for (const o of memberBoxes[j]) {
        if (o.hi[0] < x0 || o.lo[0] > x1 || o.hi[2] < z0 || o.lo[2] > z1)
          continue;
        y = Math.max(y, o.hi[1] + TUNE.margin - bottom);
      }
    return y;
  };

  // -- chemins des paquets : sortie par l'avant du magasin, transit dégagé, descente d'emboîtement.
  //    Chaque trajet est choisi parmi des candidats (hauteur et position du sommet, moment où le paquet
  //    se déploie) : celui dont l'emprise mobile ne pénètre aucun paquet déjà posé, au plus simple.
  const growStart: number[] = chunks.map(() => 0.12);
  const growOf = (prog: number, ga: number): number =>
    smooth((prog - ga) / 0.4);
  const boxPen = (
    lo: Vec,
    hi: Vec,
    o: { lo: Vec; hi: Vec },
    inflate: number
  ): number => {
    let depth = Infinity;
    for (let a = 0; a < 3; a += 1) {
      const d =
        Math.min(hi[a], o.hi[a] + inflate) - Math.max(lo[a], o.lo[a] - inflate);
      if (d <= 0) return 0;
      depth = Math.min(depth, d);
    }
    return depth;
  };
  const pathPenalty = (
    i: number,
    k: number,
    count: number,
    path: Path,
    ga: number,
    placedBefore: number[],
    side: 0 | 1
  ): number => {
    const b = bounds[i];
    const an = chunks[i].anchor;
    const pos: Vec = [0, 0, 0];
    const lo: Vec = [0, 0, 0];
    const hi: Vec = [0, 0, 0];
    let pen = 0;
    for (let n = 0; n <= 48; n += 1) {
      const u = n / 48;
      pathAt(path, u, pos);
      const f = lerp(TUNE.f0, 1, growOf((k + u) / count, ga));
      for (let a = 0; a < 3; a += 1) {
        lo[a] = pos[a] + (b.lo[a] - an[a]) * f;
        hi[a] = pos[a] + (b.hi[a] - an[a]) * f;
      }
      // Les derniers centièmes sont l'emboîtement voulu : la pièce vient au contact de son support.
      const inflate = u > 0.9 ? -0.12 : 0.18;
      // Le poignet (au-dessus de la face supérieure du paquet) doit rester à portée de l'épaule.
      const sh = shoulderOf(side);
      const reachD = Math.hypot(
        pos[0] - sh[0],
        hi[1] + 2.6 - sh[1],
        pos[2] - sh[2]
      );
      if (reachD > 11.2) pen += reachD - 11.2;
      for (const j of placedBefore)
        for (const o of memberBoxes[j]) pen += boxPen(lo, hi, o, inflate);
      // Le magasin : un paquet qui se déploie ne doit pas encore être dans la matière qui y attend.
      if (u > 0.08) pen += boxPen(lo, hi, slabBox, 0.05);
    }
    return pen;
  };
  segs.forEach((list, i) => {
    const chunk = chunks[i];
    const placedBefore: number[] = [];
    segs.forEach((other, j) => {
      if (j !== i && other[other.length - 1].t1 + rel <= list[0].t1)
        placedBefore.push(j);
    });
    const start: V3 = reserve[i];
    const exit: V3 = [
      start[0] + NRING[0] * TUNE.exit,
      start[1] + NRING[1] * TUNE.exit,
      start[2] + NRING[2] * TUNE.exit,
    ];
    let bestGrow = 0.12;
    let bestScore = Infinity;
    list.forEach((seg, k) => {
      const last = k === list.length - 1;
      const from: V3 = k === 0 ? exit : chunk.via ? chunk.via.at : exit;
      const goal: V3 = last ? chunk.anchor : (chunk.via as { at: V3 }).at;
      const dirIn: V3 = chunk.insert ?? [0, 1, 0];
      const forced = chunk.tune?.[seg.side]?.route;
      const lenIn = forced?.len ?? chunk.insertLen ?? TUNE.hover;
      const hover: V3 = last
        ? [
            goal[0] + dirIn[0] * lenIn,
            goal[1] + dirIn[1] * lenIn,
            goal[2] + dirIn[2] * lenIn,
          ]
        : goal;
      const via = chunk.via;
      const pb =
        via?.through === undefined
          ? placedBefore
          : placedBefore.filter((j) => !via.through?.includes(j));
      // Insertion latérale ou frontale : le trajet se règle par le plus simple, sans sommet imposé.
      const apexY = chunk.insert
        ? Math.max(from[1], hover[1])
        : transitY(i, from, hover, pb);
      const base: V3 = k === 0 ? exit : from;
      // Alignement sur l'axe de l'ouverture traversée : le module la franchit droit, par son centre.
      let gateIn: V3[] = [];
      if (via?.axis && k === 0) {
        const ax = via.axis;
        const lead = via.lead ?? 3.2;
        const c: V3 = via.pass ?? via.at;
        const toward =
          (exit[0] - c[0]) * ax[0] +
            (exit[1] - c[1]) * ax[1] +
            (exit[2] - c[2]) * ax[2] >=
          0
            ? 1
            : -1;
        gateIn = [
          [
            c[0] + toward * ax[0] * lead,
            c[1] + toward * ax[1] * lead,
            c[2] + toward * ax[2] * lead,
          ],
          c,
        ];
      }
      let chosen: Path | null = null;
      let chosenCost = Infinity;
      for (const ga of forced ? [forced.ga] : [0.12, 0.3, 0.5])
        for (const lift of forced ? [forced.lift] : [0, 0.8, 1.6, 2.4])
          for (const frac of forced ? [forced.frac] : [0.5, 0.15]) {
            const pts: V3[] = [];
            const wts: number[] = [];
            if (k === 0) {
              pts.push(start, exit);
              wts.push(1);
            } else pts.push(from);
            const top = Math.max(apexY, base[1], hover[1]) + lift;
            if (top > Math.max(base[1], hover[1]) + 0.05) {
              pts.push([
                base[0] + (hover[0] - base[0]) * frac,
                top,
                base[2] + (hover[2] - base[2]) * frac,
              ]);
              wts.push(1);
            }
            for (const g of gateIn) {
              pts.push(g);
              wts.push(1);
            }
            pts.push(hover);
            wts.push(1);
            if (last) {
              pts.push(goal);
              wts.push(TUNE.seat);
            }
            const path = makePath(pts, wts);
            const pen = pathPenalty(i, k, list.length, path, ga, pb, seg.side);
            const cost =
              pen * 100 +
              lift * 0.3 +
              (ga - 0.12) * 0.8 +
              (frac < 0.3 ? 0.1 : 0);
            if (cost < chosenCost) {
              chosenCost = cost;
              chosen = path;
              if (cost < bestScore) {
                bestScore = cost;
                bestGrow = ga;
              }
            }
          }
      seg.path = chosen ?? undefined;
    });
    growStart[i] = bestGrow;
  });
  const spinOf = (i: number, prog: number): number =>
    (chunks[i].spin ?? 0) * (1 - smooth(prog / 0.68));
  const chunkAt = (i: number, w: number, out: ChunkState): void => {
    const list = segs[i];
    let prog = 0;
    out.pos[0] = reserve[i][0];
    out.pos[1] = reserve[i][1];
    out.pos[2] = reserve[i][2];
    for (let k = 0; k < list.length; k += 1) {
      const seg = list[k];
      const u = clamp01((w - seg.t0) / (seg.t1 - seg.t0));
      if (u <= 0) break;
      pathAt(seg.path as Path, u, out.pos);
      prog += u / list.length;
      if (u < 1) break;
    }
    out.prog = prog;
    const first = list[0];
    out.grasp = smooth((w - first.t0) / (0.3 * (first.t1 - first.t0)));
    out.grow = growOf(prog, growStart[i]);
    out.f = lerp(TUNE.f0, 1, out.grow);
    out.spin = spinOf(i, prog);
  };

  // -- pièces : tilt, rotation des couches, position finale d'une pièce
  const twists = script.twists ?? [];
  const tilts: Quaternion[][] = chunks.map((chunk) =>
    chunk.members.map((m) =>
      m.tilt
        ? new Quaternion().setFromEuler(
            new Euler(m.tilt[0], m.tilt[1], m.tilt[2])
          )
        : new Quaternion()
    )
  );
  const finals: Quaternion[][] = chunks.map((chunk) =>
    chunk.members.map((m) =>
      m.rot
        ? new Quaternion().setFromEuler(new Euler(m.rot[0], m.rot[1], m.rot[2]))
        : new Quaternion()
    )
  );
  /** Instants (avancement) où un module change de main : la porte s'éclaire alors. */
  const handOvers: number[] = [];
  segs.forEach((list) => {
    if (list.length > 1) handOvers.push((list[0].t1 + list[1].t0) / 2);
  });
  const scratch: ChunkState = {
    pos: [0, 0, 0],
    prog: 0,
    grasp: 0,
    grow: 0,
    f: F0,
    spin: 0,
  };
  const member = (
    i: number,
    m: number,
    w: number,
    cs: ChunkState,
    p: Vector3,
    q: Quaternion
  ): void => {
    const def = chunks[i].members[m];
    const slot = slots[i][m];
    const ox = def.at[0] * cs.f;
    const oy = def.at[1] * cs.f;
    const oz = def.at[2] * cs.f;
    const c = Math.cos(cs.spin);
    const s = Math.sin(cs.spin);
    const bx = cs.pos[0] + ox * c + oz * s;
    const by = cs.pos[1] + oy;
    const bz = cs.pos[2] - ox * s + oz * c;
    p.set(
      lerp(slot[0], bx, cs.grasp),
      lerp(slot[1], by, cs.grasp),
      lerp(slot[2], bz, cs.grasp)
    );
    q.copy(tilts[i][m]).slerp(finals[i][m], cs.grasp);
    if (cs.spin !== 0) {
      qr.setFromAxisAngle(AXIS_Y, cs.spin * cs.grasp);
      q.premultiply(qr);
    }
    for (const tw of twists) {
      if (w <= tw.w0) continue;
      if (!tw.layer(p.x, p.y, p.z)) continue;
      const u = clamp01((w - tw.w0) / (tw.w1 - tw.w0));
      const alpha = smooth(u) * (tw.angle ?? Math.PI / 2) * (tw.dir ?? 1);
      vD.set(
        tw.axis === 0 ? 1 : 0,
        tw.axis === 1 ? 1 : 0,
        tw.axis === 2 ? 1 : 0
      );
      p.x -= tw.pivot[0];
      p.y -= tw.pivot[1];
      p.z -= tw.pivot[2];
      p.applyAxisAngle(vD, alpha);
      p.x += tw.pivot[0];
      p.y += tw.pivot[1];
      p.z += tw.pivot[2];
      if (tw.out) {
        const bump = Math.sin(Math.PI * u);
        p.x += tw.out[0] * bump;
        p.y += tw.out[1] * bump;
        p.z += tw.out[2] * bump;
      }
      qr.setFromAxisAngle(vD, alpha);
      q.premultiply(qr);
    }
  };
  const tmpP = new Vector3();
  const tmpQ = new Quaternion();

  // -- actions des mains : approche, saisie par le dessus (paquets) ou par le bord (torsions), retrait
  /** Pointe de la pince, posée sur la face supérieure de la pièce prise, côté de la main. */
  const tipOfChunk = (
    i: number,
    side: 0 | 1,
    w: number,
    cs: ChunkState,
    out: Vec
  ): void => {
    const g = grips[i][side];
    const def = chunks[i].members[g.m];
    member(i, g.m, w, cs, tmpP, tmpQ);
    const sizeY = lerp(reserveOf(def), def.size[1], cs.grow);
    const lat = g.lat * cs.grow;
    out[0] = tmpP.x + lat * Math.cos(cs.spin);
    out[1] = tmpP.y + sizeY / 2 + 0.08;
    out[2] = tmpP.z - lat * Math.sin(cs.spin);
  };
  const actions: Action[][] = [[], []];
  const addAction = (
    act: Omit<
      Action,
      'pickPos' | 'placePos' | 'retreat' | 'end' | 'pre' | 'approach' | 'away'
    >,
    pre: (pick: Vec, out: Vec) => void,
    tune?: ActionTune
  ): void => {
    const full: Action = {
      ...act,
      end: act.place + rel,
      pickPos: [0, 0, 0],
      placePos: [0, 0, 0],
      retreat: [0, 0, 0],
      pre: [0, 0, 0],
      approach: null,
      away: null,
    };
    full.carry(act.pick, full.pickPos);
    full.carry(act.place, full.placePos);
    pre(full.pickPos, full.pre);
    if (tune?.pre) {
      full.pre[0] = full.pickPos[0] + tune.pre[0];
      full.pre[1] = full.pickPos[1] + tune.pre[1];
      full.pre[2] = full.pickPos[2] + tune.pre[2];
    }
    const sign = act.side === 0 ? -1 : 1;
    // Après la pose, la main se dégage vers le haut puis gagne son poste d'attente, hors de la réalisation :
    // la main qui n'agit pas ne reste jamais au-dessus ou à l'intérieur de ce qui se construit.
    const lift: [number, number, number] = [
      full.placePos[0] + sign * 0.6,
      full.placePos[1] + TUNE.retreatUp,
      full.placePos[2] + 0.5,
    ];
    if (tune?.lift) {
      lift[0] = full.placePos[0] + tune.lift[0];
      lift[1] = full.placePos[1] + tune.lift[1];
      lift[2] = full.placePos[2] + tune.lift[2];
    }
    const park = script.rest[act.side];
    full.retreat[0] = park[0];
    full.retreat[1] = park[1];
    full.retreat[2] = park[2];
    full.away = makePath([full.placePos, lift, park], [1, 1.3]);
    actions[act.side].push(full);
  };
  segs.forEach((list, i) => {
    list.forEach((seg, segIndex) => {
      const hold = holdOf(seg.side);
      addAction(
        {
          side: seg.side,
          chunk: i,
          a0: seg.t0 - reach,
          pick: seg.t0,
          place: seg.t1,
          width: grips[i][seg.side].width,
          carry: (w, out) => {
            chunkAt(i, w, scratch);
            tipOfChunk(i, seg.side, w, scratch, out);
            out[0] += hold[0];
            out[1] += hold[1];
            out[2] += hold[2];
          },
        },
        (pick, out) => {
          if (segIndex > 0) {
            // Réception d'un module en main : la seconde main arrive de son côté, un peu au-dessus.
            out[0] = pick[0] + (seg.side === 0 ? -2.0 : 2.0);
            out[1] = pick[1] + 1.4;
            out[2] = pick[2] + 0.6;
            return;
          }
          // Pré-saisie : au-dessus et en avant de la pièce, sur l'axe de sortie du magasin.
          out[0] = pick[0] + NRING[0] * 1.6;
          out[1] = pick[1] + 1.2 + NRING[1] * 1.6;
          out[2] = pick[2] + NRING[2] * 1.6;
        },
        chunks[i].tune?.[seg.side]
      );
    });
  });
  twists.forEach((tw) => {
    const hold = holdOf(tw.side);
    // Bord saisi : composante la plus grande du vecteur pivot → pièce (hors axe de rotation), mesurée à la saisie.
    chunkAt(tw.grip[0], tw.w0, scratch);
    member(tw.grip[0], tw.grip[1], tw.w0, scratch, tmpP, tmpQ);
    const rel3 = [
      tmpP.x - tw.pivot[0],
      tmpP.y - tw.pivot[1],
      tmpP.z - tw.pivot[2],
    ];
    const free = [0, 1, 2].filter((a) => a !== tw.axis);
    let bestAxis = free[0];
    for (const a of free)
      if (Math.abs(rel3[a]) > Math.abs(rel3[bestAxis]) + 1e-6) bestAxis = a;
    const edge = { axis: bestAxis, sign: rel3[bestAxis] >= 0 ? 1 : -1 };
    addAction(
      {
        side: tw.side,
        chunk: tw.grip[0],
        a0: tw.w0 - 0.05,
        pick: tw.w0,
        place: tw.w1,
        width: 1.0,
        carry: (w, out) => {
          chunkAt(tw.grip[0], w, scratch);
          member(tw.grip[0], tw.grip[1], w, scratch, tmpP, tmpQ);
          // Prise par le bord de la rangée : la pince vient de l'extérieur du réseau, perpendiculairement à l'axe.
          // Le bord (axe et sens) est fixé une fois pour toutes à l'instant de la saisie : la main ne saute pas
          // d'un bord à l'autre quand deux composantes s'égalent.
          out[0] = tmpP.x + (edge.axis === 0 ? edge.sign * 0.95 : 0) + hold[0];
          out[1] = tmpP.y + (edge.axis === 1 ? edge.sign * 0.95 : 0) + hold[1];
          out[2] = tmpP.z + (edge.axis === 2 ? edge.sign * 0.95 : 0) + hold[2];
        },
      },
      (pick, out) => {
        vE.set(
          pick[0] - tw.pivot[0],
          pick[1] - tw.pivot[1],
          pick[2] - tw.pivot[2]
        )
          .normalize()
          .multiplyScalar(1.6);
        out[0] = pick[0] + vE.x;
        out[1] = pick[1] + vE.y + 0.8;
        out[2] = pick[2] + vE.z;
      }
    );
  });
  // Les gestes d'une main s'enchaînent : le suivant attend que le retrait du précédent soit fini.
  const order = (a: Action, b: Action): number => a.a0 - b.a0;
  actions[0].sort(order);
  actions[1].sort(order);
  for (const side of [0, 1] as const)
    actions[side].forEach((act, k) => {
      if (k > 0) {
        const before = actions[side][k - 1];
        act.a0 = Math.max(act.a0, before.end);
        act.a0 = Math.min(act.a0, act.pick - 0.005);
      }
      // Le tout début est un vrai repos : les mains ne partent qu'après un court instant.
      if (k === 0) act.a0 = Math.min(Math.max(act.a0, 0.03), act.pick - 0.005);
      const from: V3 = k === 0 ? NEUTRAL[side] : actions[side][k - 1].retreat;
      act.approach = makePath([from, act.pre, act.pickPos], [1, 1]);
    });
  const lastEnd = Math.max(
    0.5,
    ...actions[0].map((a) => a.end),
    ...actions[1].map((a) => a.end)
  );
  const restAt = Math.min(0.96, lastEnd);

  const handAt = (side: 0 | 1, w: number, out: Vec): void => {
    let prev: V3 = NEUTRAL[side];
    for (const act of actions[side]) {
      if (w < act.a0) break;
      if (w < act.pick) {
        pathAt(act.approach as Path, (w - act.a0) / (act.pick - act.a0), out);
        return;
      }
      if (w < act.place) {
        act.carry(w, out);
        return;
      }
      if (w < act.end) {
        pathAt(act.away as Path, (w - act.place) / (act.end - act.place), out);
        return;
      }
      prev = act.retreat;
    }
    out[0] = prev[0];
    out[1] = prev[1];
    out[2] = prev[2];
  };
  const restFrom: [Vec, Vec] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  handAt(0, restAt, restFrom[0]);
  handAt(1, restAt, restFrom[1]);
  const hand = (side: 0 | 1, w: number, out: Vec): void => {
    if (w < restAt) {
      handAt(side, w, out);
      return;
    }
    mix3(
      restFrom[side],
      script.rest[side],
      smooth((w - restAt) / (1 - restAt)),
      out
    );
  };
  /** Hors travail (avant le premier geste, après le dernier), la main est au repos : coudes levés. */
  const idleOf = (side: 0 | 1, w: number): number => {
    const list = actions[side];
    const first = list.length ? list[0].a0 : 1;
    const start = 1 - smooth((w - first) / 0.08);
    const end = smooth((w - restAt) / Math.max(0.02, 1 - restAt));
    return Math.max(start, end);
  };
  /** Fermeture de la pince : 1 quand elle tient (de la saisie à la pose). */
  const gripOf = (side: 0 | 1, w: number): number => {
    let closed = 0;
    for (const act of actions[side]) {
      const c =
        smooth((w - (act.pick - 0.012)) / 0.02) *
        (1 - smooth((w - act.place) / 0.02));
      closed = Math.max(closed, c);
    }
    return closed;
  };
  /** Pré-fermeture pendant l'approche : les doigts se règlent sur la pièce avant de descendre. */
  const preshapeOf = (side: 0 | 1, w: number): number => {
    for (const act of actions[side])
      if (w >= act.a0 && w < act.pick)
        return smooth(
          (w - (act.a0 + 0.4 * (act.pick - act.a0))) /
            (0.5 * (act.pick - act.a0))
        );
    return 0;
  };

  // -- planification du coude : angle de pivot par avancement, choisi pour dégager sol, couronne,
  //    pièces déjà posées et autre bras (programmation dynamique, résultat lissé et déterministe).
  const PSI_N = 24;
  const PSI_SAMPLES = 140;
  // Plan de travail : incliné comme la scène (le sol descend vers le spectateur), à FLOOR_GAP sous la réalisation.
  const pitchF = script.view.pitch + 0.06;
  const floorBase = -script.extent.h / 2 - 0.16 / (1.22 * CELL);
  /** Hauteur minimale (repère du script) d'un centre de module à la profondeur z, pour rester au-dessus du plan. */
  const floorAt = (z: number, reach: number): number =>
    (floorBase + reach + z * Math.sin(pitchF)) / Math.cos(pitchF) - shiftY;
  // La couronne (inclinée) est représentée par ses cubes : le coude les contourne, la pince atteint le centre.
  const hubBoxes: Aabb[] = [];
  {
    const pt = new Vector3();
    for (let a = 0; a < 24; a += 1) {
      const ang = (a * Math.PI * 2) / 24;
      ringPoint(
        Math.cos(ang) * (RING_R + 0.2),
        Math.sin(ang) * (RING_R + 0.2),
        0,
        pt
      );
      hubBoxes.push({
        lo: [pt.x - TUNE.ringHalf, pt.y - TUNE.ringHalf, pt.z - TUNE.ringHalf],
        hi: [pt.x + TUNE.ringHalf, pt.y + TUNE.ringHalf, pt.z + TUNE.ringHalf],
      });
    }
  }
  const placedAt = segs.map((list) => list[list.length - 1].t1);
  const twistStart = twists.length ? Math.min(...twists.map((t) => t.w0)) : 2;
  // Signature géométrique du scénario (boîtes finales, instants de pose, torsions) : garde le plan précalculé honnête.
  let sig = 0;
  for (const list of memberBoxes)
    for (const b of list)
      for (let a = 0; a < 3; a += 1)
        sig += b.lo[a] * (a + 1) + b.hi[a] * (a + 2);
  for (const t of placedAt) sig += t * 7;
  sig += twistStart * 11 + script.extent.w * 13 + script.extent.h * 17;
  sig = Math.round(sig * 1e4) / 1e4;
  const usePlan = plan !== undefined && Math.abs(plan.sig - sig) < 1e-3;
  const activeBoxes = (w: number, out: Aabb[]): void => {
    out.length = 0;
    for (const b of hubBoxes) out.push(b);
    chunks.forEach((_, j) => {
      if (w >= placedAt[j] - 0.01) for (const b of memberBoxes[j]) out.push(b);
    });
    if (w >= twistStart - 0.02) {
      // La réalisation tourne sur elle-même : on la traite d'un bloc, élargi.
      const lo: Vec = [Infinity, Infinity, Infinity];
      const hi: Vec = [-Infinity, -Infinity, -Infinity];
      for (const list of memberBoxes)
        for (const b of list)
          for (let a = 0; a < 3; a += 1) {
            lo[a] = Math.min(lo[a], b.lo[a] - 0.8);
            hi[a] = Math.max(hi[a], b.hi[a] + 0.8);
          }
      out.push({ lo, hi });
    }
  };
  // -- orientation de la pince : lacet de la main autour de la verticale de la pointe, choisi par
  //    pose pour que poignet, paume et doigts restent dégagés des pièces posées.
  const THETA_N = 16;
  const thetaTable: [Float64Array, Float64Array] = [
    new Float64Array(PSI_SAMPLES + 1),
    new Float64Array(PSI_SAMPLES + 1),
  ];
  const holdDelta = (side: 0 | 1, theta: number, out: Vec): void => {
    const h = holdOf(side);
    const c = Math.cos(theta);
    const sn = Math.sin(theta);
    out[0] = h[0] * c + h[2] * sn - h[0];
    out[1] = 0;
    out[2] = -h[0] * sn + h[2] * c - h[2];
  };
  if (!usePlan) {
    const boxes: Aabb[] = [];
    const wrist: Vec = [0, 0, 0];
    const dl: Vec = [0, 0, 0];
    const pts = [
      new Vector3(),
      new Vector3(),
      new Vector3(),
      new Vector3(),
      new Vector3(),
    ];
    for (const side of [0, 1] as const) {
      const sign = side === 0 ? -1 : 1;
      const fd0 = new Vector3(-sign * FD[0], FD[1], FD[2]).normalize();
      const cost: Float64Array[] = [];
      const hold0 = holdOf(side);
      for (let k = 0; k <= PSI_SAMPLES; k += 1) {
        const w = k / PSI_SAMPLES;
        activeBoxes(w, boxes);
        boxes.shift(); // la couronne n'intervient pas : la pince reste devant
        hand(side, w, wrist);
        const idle = idleOf(side, w);
        const row = new Float64Array(THETA_N);
        for (let c = 0; c < THETA_N; c += 1) {
          const theta = ((c - THETA_N / 2 + 0.5) * 2 * Math.PI) / THETA_N;
          holdDelta(side, theta * (1 - idle), dl);
          const wx = wrist[0] + dl[0];
          const wy = wrist[1];
          const wz = wrist[2] + dl[2];
          qy.setFromAxisAngle(AXIS_Y, theta * (1 - idle));
          fdT.copy(fd0).applyQuaternion(qy);
          spT.crossVectors(fdT, AXIS_Y).normalize();
          pts[0].set(wx, wy, wz);
          pts[1].set(wx + fdT.x * 1.1, wy + fdT.y * 1.1, wz + fdT.z * 1.1);
          pts[2].set(wx + fdT.x * 1.75, wy + fdT.y * 1.75, wz + fdT.z * 1.75);
          pts[3].copy(pts[2]).addScaledVector(spT, 0.9);
          pts[4].copy(pts[2]).addScaledVector(spT, -0.9);
          let pen = 0;
          for (let q = 0; q < pts.length; q += 1) {
            const r = q < 2 ? 0.75 : 0.5;
            for (const b of boxes) {
              const d = pointBox(pts[q].x, pts[q].y, pts[q].z, b);
              if (d < r) pen += (r - d) * (r - d);
            }
          }
          // Au-delà de ±45°, la pince ne serait plus orientée comme la pièce qu'elle prend.
          row[c] =
            pen * 10 +
            0.01 * Math.abs(theta) +
            3 * idle * Math.abs(theta) +
            8 * Math.max(0, Math.abs(theta) - 0.8) ** 2;
        }
        cost.push(row);
      }
      const acc: Float64Array[] = [Float64Array.from(cost[0])];
      const from: Int8Array[] = [new Int8Array(THETA_N)];
      for (let k = 1; k <= PSI_SAMPLES; k += 1) {
        const row = new Float64Array(THETA_N);
        const arg = new Int8Array(THETA_N);
        for (let c = 0; c < THETA_N; c += 1) {
          let best = Infinity;
          for (let d = -2; d <= 2; d += 1) {
            const q = (c + d + THETA_N) % THETA_N;
            // Franchir ±π change l'angle réel dès que la main n'est pas libre (fondu du repos) : interdit.
            const wrap = c + d < 0 || c + d >= THETA_N ? 1 : 0;
            const v =
              acc[k - 1][q] +
              0.075 * Math.abs(d) +
              wrap * 1000 * idleOf(side, k / PSI_SAMPLES);
            if (v < best) {
              best = v;
              arg[c] = q;
            }
          }
          row[c] = best + cost[k][c];
        }
        acc.push(row);
        from.push(arg);
      }
      let c = 0;
      for (let q = 1; q < THETA_N; q += 1)
        if (acc[PSI_SAMPLES][q] < acc[PSI_SAMPLES][c]) c = q;
      const path = new Array<number>(PSI_SAMPLES + 1).fill(0);
      for (let k = PSI_SAMPLES; k >= 0; k -= 1) {
        path[k] = c;
        if (k > 0) c = from[k][c];
      }
      const table = thetaTable[side];
      let prev = 0;
      for (let k = 0; k <= PSI_SAMPLES; k += 1) {
        const raw = ((path[k] - THETA_N / 2 + 0.5) * 2 * Math.PI) / THETA_N;
        let delta = raw - prev;
        while (delta > Math.PI) delta -= 2 * Math.PI;
        while (delta < -Math.PI) delta += 2 * Math.PI;
        prev += delta;
        table[k] = prev;
      }
      for (let pass = 0; pass < 8; pass += 1) {
        const copyT = Float64Array.from(table);
        for (let k = 1; k < PSI_SAMPLES; k += 1)
          table[k] = 0.25 * copyT[k - 1] + 0.5 * copyT[k] + 0.25 * copyT[k + 1];
      }
      void hold0;
    }
  }
  /** Position voulue du poignet : trajet de la pointe plus décalage de la pince orientée. */
  const wristTarget = (side: 0 | 1, w: number, out: Vec): number => {
    hand(side, w, out);
    const idle = idleOf(side, w);
    const theta = angleAt(thetaTable[side], w) * (1 - idle);
    const dl: Vec = scratchDelta;
    holdDelta(side, theta, dl);
    out[0] += dl[0];
    out[2] += dl[2];
    return theta;
  };
  const scratchDelta: Vec = [0, 0, 0];
  const psiTable: [Float64Array, Float64Array] = [
    new Float64Array(PSI_SAMPLES + 1),
    new Float64Array(PSI_SAMPLES + 1),
  ];
  /** Poses du bras gauche à chaque échantillon : le bras droit les évite. */
  const leftPoses: [Vector3, Vector3, Vector3][] = [];
  const planElbow = (side: 0 | 1): void => {
    const trial: Arm = { s: new Vector3(), e: new Vector3(), w: new Vector3() };
    const tipA = new Vector3();
    const tipB = new Vector3();
    const boxes: Aabb[] = [];
    const target: Vec = [0, 0, 0];
    const cost: Float64Array[] = [];
    for (let k = 0; k <= PSI_SAMPLES; k += 1) {
      const w = k / PSI_SAMPLES;
      activeBoxes(w, boxes);
      wristTarget(side, w, target);
      const idle = idleOf(side, w);
      const row = new Float64Array(PSI_N);
      for (let c = 0; c < PSI_N; c += 1) {
        const psi = ((c - PSI_N / 2 + 0.5) * 2 * Math.PI) / PSI_N;
        solveArm(side, target, trial, idle, psi * (1 - idle));
        let pen =
          segmentPenalty(trial.s, trial.e, TUNE.linkR, boxes, 3) +
          segmentPenalty(trial.e, trial.w, TUNE.linkR, boxes, 0);
        for (const p of [trial.e, trial.w]) {
          const low = floorAt(p.z, TUNE.linkR + TUNE.floorMargin) - p.y;
          if (low > 0) pen += 50 + low * low * 400;
          // Le bras reste dans le cadrage : ni coude ni poignet ne frôlent le bord de l'image.
          const wide =
            Math.abs(p.x) + TUNE.linkR - (script.extent.w / 2 + TUNE.frame);
          if (wide > 0) pen += wide * wide * 4;
        }
        // Les doigts ne doivent pas se replier contre l'avant-bras.
        {
          const sign = side === 0 ? -1 : 1;
          qy.setFromAxisAngle(
            AXIS_Y,
            angleAt(thetaTable[side], w) * (1 - idle)
          );
          fdT
            .set(-sign * FD[0], FD[1], FD[2])
            .normalize()
            .applyQuaternion(qy);
          spT.crossVectors(fdT, AXIS_Y).normalize();
          // Paume, puis les quatre cubes de doigts (deux par pince) : tous à distance de l'avant-bras.
          tipA.copy(trial.w).addScaledVector(fdT, 1.1);
          pen +=
            Math.max(0, 1.6 - segmentGap(tipA, tipA, trial.e, trial.w)) ** 2;
          for (const d of [1.75, 2.5])
            for (const f of [-1, 1]) {
              tipB
                .copy(trial.w)
                .addScaledVector(fdT, d)
                .addScaledVector(spT, f * 1.3);
              pen +=
                Math.max(0, 1.75 - segmentGap(tipB, tipB, trial.e, trial.w)) **
                2;
            }
        }
        if (side === 1) {
          const l = leftPoses[k];
          pen +=
            Math.max(
              0,
              TUNE.armGap - segmentGap(trial.s, trial.e, l[0], l[1])
            ) **
              2 +
            Math.max(
              0,
              TUNE.armGap - segmentGap(trial.e, trial.w, l[1], l[2])
            ) **
              2 +
            Math.max(
              0,
              TUNE.armGap - segmentGap(trial.e, trial.w, l[0], l[1])
            ) **
              2 +
            Math.max(
              0,
              TUNE.armGap - segmentGap(trial.s, trial.e, l[1], l[2])
            ) **
              2;
        }
        row[c] = pen * 10 + 0.004 * Math.abs(psi) + 3 * idle * Math.abs(psi);
      }
      cost.push(row);
    }
    // Programmation dynamique : transitions limitées à deux pas d'angle.
    const acc: Float64Array[] = [Float64Array.from(cost[0])];
    const from: Int8Array[] = [new Int8Array(PSI_N)];
    for (let k = 1; k <= PSI_SAMPLES; k += 1) {
      const row = new Float64Array(PSI_N);
      const arg = new Int8Array(PSI_N);
      for (let c = 0; c < PSI_N; c += 1) {
        let best = Infinity;
        for (let d = -4; d <= 4; d += 1) {
          const q = (c + d + PSI_N) % PSI_N;
          const wrap = c + d < 0 || c + d >= PSI_N ? 1 : 0;
          const v =
            acc[k - 1][q] +
            0.04 * Math.abs(d) +
            wrap * 1000 * idleOf(side, k / PSI_SAMPLES);
          if (v < best) {
            best = v;
            arg[c] = q;
          }
        }
        row[c] = best + cost[k][c];
      }
      acc.push(row);
      from.push(arg);
    }
    let c = 0;
    for (let q = 1; q < PSI_N; q += 1)
      if (acc[PSI_SAMPLES][q] < acc[PSI_SAMPLES][c]) c = q;
    const path = new Array<number>(PSI_SAMPLES + 1).fill(0);
    for (let k = PSI_SAMPLES; k >= 0; k -= 1) {
      path[k] = c;
      if (k > 0) c = from[k][c];
    }
    // Angles déroulés (sans saut de 2π), puis lissage : le coude ne claque jamais.
    const table = psiTable[side];
    let prev = 0;
    for (let k = 0; k <= PSI_SAMPLES; k += 1) {
      const raw = ((path[k] - PSI_N / 2 + 0.5) * 2 * Math.PI) / PSI_N;
      let delta = raw - prev;
      while (delta > Math.PI) delta -= 2 * Math.PI;
      while (delta < -Math.PI) delta += 2 * Math.PI;
      prev += delta;
      table[k] = prev;
    }
    for (let pass = 0; pass < 1; pass += 1) {
      const copyT = Float64Array.from(table);
      for (let k = 1; k < PSI_SAMPLES; k += 1)
        table[k] = 0.25 * copyT[k - 1] + 0.5 * copyT[k] + 0.25 * copyT[k + 1];
    }
  };
  if (!usePlan) planElbow(0);
  if (!usePlan) {
    const arm: Arm = { s: new Vector3(), e: new Vector3(), w: new Vector3() };
    const target: Vec = [0, 0, 0];
    for (let k = 0; k <= PSI_SAMPLES; k += 1) {
      const w = k / PSI_SAMPLES;
      wristTarget(0, w, target);
      const idle = idleOf(0, w);
      solveArm(0, target, arm, idle, angleAt(psiTable[0], w) * (1 - idle));
      leftPoses.push([arm.s.clone(), arm.e.clone(), arm.w.clone()]);
    }
  }
  if (!usePlan) planElbow(1);
  // Les tables sont arrondies (1e-4 rad) : plan calculé et plan rejoué donnent exactement les mêmes poses.
  const round4 = (t: Float64Array): number[] =>
    Array.from(t, (v) => Math.round(v * 1e4) / 1e4 + 0);
  if (usePlan && plan) {
    for (const side of [0, 1] as const) {
      thetaTable[side].set(plan.theta[side]);
      psiTable[side].set(plan.psi[side]);
    }
  } else {
    for (const side of [0, 1] as const) {
      thetaTable[side].set(round4(thetaTable[side]));
      psiTable[side].set(round4(psiTable[side]));
    }
  }
  const planOut: PlanTables = {
    sig,
    psi: [round4(psiTable[0]), round4(psiTable[1])],
    theta: [round4(thetaTable[0]), round4(thetaTable[1])],
  };

  // -- état du constructeur à l'avancement w (mémorisé : toutes les pièces le partagent)
  const rig: Rig = {
    arms: [
      { s: new Vector3(), e: new Vector3(), w: new Vector3() },
      { s: new Vector3(), e: new Vector3(), w: new Vector3() },
    ],
    open: [1, 1],
    want: [
      [0, 0, 0],
      [0, 0, 0],
    ],
    holding: [false, false],
    idle: [1, 1],
    grip: [0.6, 0.6],
    pre: [0, 0],
    theta: [0, 0],
    chunks: chunks.map(() => ({
      pos: [0, 0, 0],
      prog: 0,
      grasp: 0,
      grow: 0,
      f: F0,
      spin: 0,
    })),
  };
  let memo = Number.NaN;
  const solve = (w: number): Rig => {
    if (w === memo) return rig;
    memo = w;
    for (const side of [0, 1] as const) {
      rig.theta[side] = wristTarget(side, w, rig.want[side]);
      const idle = idleOf(side, w);
      rig.idle[side] = idle;
      const psi0 = angleAt(psiTable[side], w) * (1 - idle);
      solveArm(side, rig.want[side], rig.arms[side], idle, psi0);
      // Garde-fou : si le coude passait sous le plan de travail, on pivote le coude, du plus petit angle
      // qui le dégage, autour de l'axe épaule → poignet (la main n'en bouge pas).
      const arm = rig.arms[side];
      const slack = (): number => arm.e.y - floorAt(arm.e.z, 1.3);
      if (slack() < 0) {
        // Plus petit pivot (de l'un ou l'autre côté) qui remet le coude au-dessus du plan : continu quand
        // le dépassement est faible, ce que le planificateur de coude garantit en amont.
        let found = psi0;
        search: for (let d = 0.04; d <= Math.PI; d += 0.04)
          for (const sg of [1, -1]) {
            solveArm(side, rig.want[side], arm, idle, psi0 + sg * d);
            if (slack() >= 0) {
              found = psi0 + sg * d;
              break search;
            }
          }
        solveArm(side, rig.want[side], arm, idle, found);
      }
      const closed = gripOf(side, w);
      rig.open[side] = 1 - closed;
      rig.pre[side] = preshapeOf(side, w);
      rig.holding[side] = closed > 0.5;
      // Écartement des doigts refermés : la largeur de la dernière pièce saisie.
      let width = 0.6;
      for (const act of actions[side]) if (w >= act.a0) width = act.width;
      rig.grip[side] = Math.max(0.3, Math.min(2, width));
    }
    chunks.forEach((_, i) => chunkAt(i, w, rig.chunks[i]));
    return rig;
  };
  const heldOf = (side: 0 | 1, w: number): number => {
    for (const act of actions[side]) {
      const c =
        smooth((w - (act.pick - 0.012)) / 0.02) *
        (1 - smooth((w - act.place) / 0.02));
      if (c > 0.5) return act.chunk;
    }
    return -1;
  };
  const probe = (w: number): Probe => {
    const r = solve(w);
    return {
      held: [heldOf(0, w), heldOf(1, w)],
      miss: [
        r.arms[0].w.distanceTo(vC.set(...r.want[0])),
        r.arms[1].w.distanceTo(vC.set(...r.want[1])),
      ],
      holding: [r.holding[0], r.holding[1]],
      want: [r.want[0], r.want[1]],
    };
  };

  // -- pièces du constructeur
  const g: Place[] = [];
  const a: Place[] = [];
  const o: Place[] = [];
  const pods: Place[] = [];
  const core: Place[] = [];
  const lists: Record<Kind, Place[]> = { g, a, o, pod: pods, core };
  const roles: Record<Kind, Role[]> = {
    g: [],
    a: [],
    o: [],
    pod: [],
    core: [],
  };

  // Couronne inclinée : 12 cubes graphite, 8 dents d'alu, 4 articulations orange, 2 rayons d'alu derrière le magasin.
  const ringAt = (k: number): number => (k * Math.PI * 2) / 16;
  const ringQ = (ang: number, out: Quaternion): void => {
    out.setFromAxisAngle(vA.set(0, 0, 1), ang);
    out.premultiply(qT);
  };
  for (let k = 0; k < 16; k += 1) {
    if (k % 4 === 0) continue;
    const ang = ringAt(k);
    roles.g.push({ c: 'ring' });
    g.push((_t, out) => {
      ringQ(ang + Math.PI / 2, qa);
      ringPoint(Math.cos(ang) * RING_R, Math.sin(ang) * RING_R, 0, vC);
      emit(out, 'g', vC.x, vC.y, vC.z, [1.25, 1.0, 1.0], qa, shiftY);
    });
  }
  for (let k = 0; k < 8; k += 1) {
    const ang = ((k + 0.5) * Math.PI * 2) / 8;
    roles.a.push({ c: 'ring' });
    a.push((_t, out) => {
      ringQ(ang, qa);
      ringPoint(
        Math.cos(ang) * (RING_R + 1.0),
        Math.sin(ang) * (RING_R + 1.0),
        0,
        vC
      );
      emit(out, 'a', vC.x, vC.y, vC.z, [0.95, 0.95, 1.0], qa, shiftY);
    });
  }
  // Rayons : deux barres d'alu dans le plan de la couronne, derrière le magasin.
  for (const along of [0, 1]) {
    roles.a.push({ c: 'ring' });
    a.push((_t, out) => {
      ringQ(along === 0 ? 0 : Math.PI / 2, qa);
      ringPoint(0, 0, -0.95, vC);
      emit(
        out,
        'a',
        vC.x,
        vC.y,
        vC.z,
        [2 * RING_R - 0.5, 0.28, 0.28],
        qa,
        shiftY
      );
    });
  }
  for (let k = 0; k < 16; k += 4) {
    const ang = ringAt(k);
    roles.o.push({ c: 'ring' });
    o.push((_t, out) => {
      ringQ(ang + Math.PI / 2, qa);
      ringPoint(Math.cos(ang) * RING_R, Math.sin(ang) * RING_R, 0, vC);
      emit(out, 'o', vC.x, vC.y, vC.z, [1.25, 1.15, 1.15], qa, shiftY);
    });
  }
  // Bras : épaule (module), deux segments de cinq cubes, coude (module), poignet (module), main.
  const upper: Place[][] = [[], []];
  const armRoles: Role[][] = [[], []];
  for (const side of [0, 1] as const) {
    const sign = side === 0 ? -1 : 1;
    const fd = new Vector3(-sign * FD[0], FD[1], FD[2]).normalize();
    const spread = new Vector3()
      .crossVectors(fd, new Vector3(0, 1, 0))
      .normalize();
    const lift = new Vector3().crossVectors(spread, fd);
    const hq = new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(fd, lift, spread)
    );
    // Segments : deux fois cinq cubes graphite.
    for (let link = 0; link < 2; link += 1)
      for (let c = 0; c < 5; c += 1) {
        armRoles[side].push({
          c: 'arm',
          side,
          part: 'seg',
          link,
          idx: c,
        });
        upper[side].push((_t, out, w) => {
          const r = solve(w).arms[side];
          const from = link === 0 ? r.s : r.e;
          const to = link === 0 ? r.e : r.w;
          vE.copy(to).sub(from);
          const len = vE.length();
          basis(vE, qb);
          const f = 0.16 + (0.68 * (c + 0.5)) / 5;
          emit(
            out,
            'g',
            from.x + vE.x * f,
            from.y + vE.y * f,
            from.z + vE.z * f,
            [(0.68 * len) / 5, 0.95, 0.95],
            qb,
            shiftY
          );
        });
      }
    // Mains : paume d'alu, deux doigts de deux cubes qui se referment sur la pièce.
    /** Repère de la main pour un lacet donné : direction des doigts, écartement, base. */
    const frameOf = (theta: number): void => {
      qy.setFromAxisAngle(AXIS_Y, theta);
      fdT.copy(fd).applyQuaternion(qy);
      spT.copy(spread).applyQuaternion(qy);
      liT.copy(lift).applyQuaternion(qy);
      hqT.copy(hq).premultiply(qy);
    };
    const palm: Place = (_t, out, w) => {
      const s = solve(w);
      const r = s.arms[side];
      frameOf(s.theta[side]);
      emit(
        out,
        'a',
        r.w.x + fdT.x * 1.1,
        r.w.y + fdT.y * 1.1,
        r.w.z + fdT.z * 1.1,
        [1.1, 1.0, 1.0],
        hqT,
        shiftY
      );
    };
    roles.a.push({ c: 'arm', side, part: 'palm' });
    a.push(palm);
    const fingers: Place[] = [];
    for (const f of [-1, 1])
      for (let j = 0; j < 2; j += 1) {
        armRoles[side].push({
          c: 'arm',
          side,
          part: 'finger',
          idx: (f < 0 ? 0 : 2) + j,
        });
        fingers.push((_t, out, w) => {
          const s = solve(w);
          const r = s.arms[side];
          const closed = 1 - s.open[side];
          frameOf(s.theta[side]);
          // Ouverte : doigts écartés ; fermée : de part et d'autre de la pièce, bouts rentrés.
          // Tête de préhension compacte : fermée, les doigts se posent sur la face supérieure, à l'intérieur de
          // son emprise, bouts à fleur de la face — plus aucun doigt ne descend le long des flancs de la pièce,
          // donc aucun voisin de la pièce posée n'est heurté par la pince.
          const gap =
            Math.max(0.62, s.grip[side] / 2 - 0.1) * closed +
            (s.grip[side] / 2 + lerp(0.95, 0.55, s.pre[side])) * (1 - closed);
          const d = 1.75 + 0.12 * closed + j * (0.75 - 0.5 * closed);
          const inward = 0;
          qa.setFromAxisAngle(vA.copy(liT), -f * (0.35 * closed + 0.12) * j);
          qa.premultiply(hqT);
          emit(
            out,
            'g',
            r.w.x + fdT.x * d + spT.x * (gap - inward) * f,
            r.w.y + fdT.y * d + spT.y * (gap - inward) * f,
            r.w.z + fdT.z * d + spT.z * (gap - inward) * f,
            [0.85, 0.5, 0.5],
            qa,
            shiftY
          );
        });
      }
    upper[side].push(...fingers);
    // Modules : épaule, coude, poignet.
    roles.pod[side] = { c: 'arm', side, part: 'shoulder' };
    roles.pod[2 + side] = { c: 'arm', side, part: 'elbow' };
    roles.pod[4 + side] = { c: 'arm', side, part: 'wrist' };
    pods[side] = (_t, out, w) => {
      const r = solve(w).arms[side];
      qa.identity();
      emit(out, 'pod', r.s.x, r.s.y, r.s.z, [1.3, 1.3, 1.3], qa, shiftY);
    };
    pods[2 + side] = (_t, out, w) => {
      const r = solve(w).arms[side];
      basis(vA.copy(r.w).sub(r.s), qb);
      emit(out, 'pod', r.e.x, r.e.y, r.e.z, [1.25, 1.25, 1.25], qb, shiftY);
    };
    pods[4 + side] = (_t, out, w) => {
      const s = solve(w);
      const r = s.arms[side];
      frameOf(s.theta[side]);
      emit(out, 'pod', r.w.x, r.w.y, r.w.z, [1.05, 1.05, 1.05], hqT, shiftY);
    };
  }
  // Ordre stable des cubes de bras : gauche puis droite, segments puis doigts.
  for (const side of [0, 1] as const) {
    g.push(...upper[side]);
    roles.g.push(...armRoles[side]);
  }
  // Les modules d'épaule précèdent : indices 0, 1 ; coudes 2, 3 ; poignets 4, 5.
  for (let i = 0; i < 6; i += 1) if (!pods[i]) pods[i] = () => undefined;

  // -- pièces de la réalisation
  chunks.forEach((chunk, i) => {
    chunk.members.forEach((def, m) => {
      const kind = def.kind;
      roles[kind].push({ c: 'piece', chunk: i, member: m });
      lists[kind].push((t, out, w) => {
        const s = solve(w);
        const cs = s.chunks[i];
        member(i, m, w, cs, vC, qa);
        const sizeProg = cs.grow;
        const size: V3 = [
          lerp(reserveOf(def), def.size[0], sizeProg),
          lerp(reserveOf(def), def.size[1], sizeProg),
          lerp(reserveOf(def), def.size[2], sizeProg),
        ];
        let glow = def.glow ?? 0;
        let tone = def.tone ?? 0;
        if (chunk.via) {
          const l = segs[i];
          const mid = (l[0].t1 + l[1].t0) / 2;
          const bump = Math.max(0, 1 - Math.abs(w - mid) / 0.05);
          glow = Math.max(glow, bump * bump);
          if (def.tone2 !== undefined && w > mid) tone = def.tone2;
        }
        if (def.pulse) {
          for (const mid of handOvers) {
            const bump = Math.max(0, 1 - Math.abs(w - mid) / 0.045);
            glow = Math.max(glow, bump * bump * 0.9);
          }
        }
        if (def.flow !== undefined) {
          // Circulation symbolique : une impulsion remonte la réalisation terminée.
          const done = smooth((w - 0.95) / 0.05);
          const ph = t * 0.45 - def.flow;
          const pulse = Math.max(0, Math.sin(ph * Math.PI * 2)) ** 6;
          glow = Math.max(glow, done * pulse * 1.1);
        }
        emit(out, kind, vC.x, vC.y, vC.z, size, qa, shiftY, tone, glow);
      });
    });
  });

  return {
    id: script.id,
    duration: script.duration ?? 7000,
    probe,
    view: script.view,
    extent: script.extent,
    g,
    a,
    o,
    pods,
    core,
    roles,
    plan: planOut,
    windows: [0, 1].flatMap((side) =>
      actions[side].map((a) => ({
        side: side as 0 | 1,
        chunk: a.chunk,
        a0: a.a0,
        pick: a.pick,
        place: a.place,
        end: a.end,
      }))
    ),
  };
}
