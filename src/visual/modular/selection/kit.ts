import type { Xf } from '../solutions/xf';
import type { Live } from '../magnotes/model';
import type { RunSlot } from '../aigen/model';
import type { DiagFrame } from '../siteguardian/model';

/**
 * PORT-3D-SELECTION-002 — boîte à outils de composition de Sélection.
 *
 * Une composition est une liste de cubes par finition (graphite, alu, accent),
 * chacun décrit par une fonction pure de l'état (`SelFrame`) : même état, même
 * image. Les unités sont les cellules du parcours (1 cellule = `CELL`), le
 * repère est celui des réalisations de Solutions : x à droite, y vers le haut,
 * z vers la caméra, origine au centre de l'emprise, sol en `y = −h / 2`.
 *
 * Les cubes sont rangés dans des modules (une miniature, une structure) dont la
 * place — position, échelle, orientation — est elle-même une fonction pure de
 * l'état : c'est ainsi que la sélection et le départ vers Galaxy déplacent des
 * ensembles entiers sans que chaque cube ait à le savoir.
 */
export type Fin = 'g' | 'a' | 'o';

export interface SelFrame {
  /** Temps en secondes (figé à 0 en mouvement réduit). */
  time: number;
  /** Mise en avant de chaque projet, de 0 à 1 (déjà lissée par le directeur). */
  focus: readonly number[];
  /** Cadre étroit (portrait). */
  compact: boolean;
  /** Départ vers Galaxy : 0 (composition entière) à 1 (repliée sur Galaxy). */
  leave: number;
  /** Galaxy : rayons affichés des trois orbites (Terre, Jupiter, Neptune), normalisés sur Neptune. */
  radii?: readonly number[];
  /** Galaxy : départ vers le chapitre suivant, 0 (composition entière) à 1 (repliée). */
  depart?: number;
  /** MagNotes : projection montrée, de 0 (canvas) à 3 (cyclique : 1 Kanban, 2 chronologie, 3 = canvas). */
  proj?: number;
  /** MagNotes : réglages de l'atelier pour N01 à N03, leur état précédent et l'avancement de l'un vers l'autre. */
  live?: Live;
  liveFrom?: Live;
  liveK?: number;
  /** AIGen : états des tâches du laboratoire d'exécution (absent : cycle de démonstration). */
  run?: readonly RunSlot[];
  /** SiteGuardian : état du laboratoire de résilience (absent : cycle de démonstration). */
  diag?: DiagFrame;
  /** Contact : pose de la dernière pièce, de 0 (suspendue) à 1 (posée) ; absent : posée. */
  seat?: number;
}

/** Place d'un cube : écrit position, taille (cellules), orientation, teinte et éclat dans `o`. */
export type SelPlace = (f: SelFrame, o: Xf) => void;

export interface SelectionScene {
  id: string;
  /** Emprise de cadrage (cellules) et vue de la composition. */
  extent: { w: number; h: number };
  view: { yaw: number; pitch: number };
  g: SelPlace[];
  a: SelPlace[];
  o: SelPlace[];
  /** Centre de chaque projet au repos (cellules), pour le raccord vers le chapitre suivant. */
  anchors: readonly (readonly [number, number, number])[];
  /**
   * Clé d'appariement de chaque place (par finition), facultative : à défaut la hauteur puis l'abscisse de la
   * place au repos. Elle permet à une famille de cubes (une orbite, une miniature) de rejoindre sa semblable.
   */
  order?: { g: number[]; a: number[]; o: number[] };
}

export const hash = (value: number): number => {
  const x = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));
export const smooth = (v: number): number => {
  const k = clamp01(v);
  return k * k * (3 - 2 * k);
};
export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;
/** Part de `v` comprise entre `a` et `b`, lissée. */
export const ramp = (v: number, a: number, b: number): number =>
  smooth((v - a) / Math.max(1e-6, b - a));

/* ------------------------------------------------------------------ */
/* Quaternions (x, y, z, w), sans allocation                            */
/* ------------------------------------------------------------------ */

export interface Quat {
  x: number;
  y: number;
  z: number;
  w: number;
}
export const quatSet = (
  q: Quat,
  x: number,
  y: number,
  z: number,
  w: number
) => {
  q.x = x;
  q.y = y;
  q.z = z;
  q.w = w;
  return q;
};
export const quatId = (q: Quat): Quat => quatSet(q, 0, 0, 0, 1);
/** a ← a ⊗ b (b appliquée d'abord). */
export function quatMul(a: Quat, b: Quat): Quat {
  const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y;
  const y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x;
  const z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w;
  const w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
  return quatSet(a, x, y, z, w);
}
export function quatAxis(
  q: Quat,
  ax: number,
  ay: number,
  az: number,
  angle: number
): Quat {
  const s = Math.sin(angle / 2);
  const n = Math.hypot(ax, ay, az) || 1;
  return quatSet(
    q,
    (ax / n) * s,
    (ay / n) * s,
    (az / n) * s,
    Math.cos(angle / 2)
  );
}
const tq = { x: 0, y: 0, z: 0, w: 1 };
export const quatX = (q: Quat, a: number): Quat => quatAxis(q, 1, 0, 0, a);
export const quatY = (q: Quat, a: number): Quat => quatAxis(q, 0, 1, 0, a);
export const quatZ = (q: Quat, a: number): Quat => quatAxis(q, 0, 0, 1, a);
/** q ← q ⊗ rotation(axe, angle) : tourne d'abord autour de l'axe local. */
export function turn(q: Quat, axis: 'x' | 'y' | 'z', angle: number): Quat {
  if (axis === 'x') quatX(tq, angle);
  else if (axis === 'y') quatY(tq, angle);
  else quatZ(tq, angle);
  return quatMul(q, tq);
}
/** Vecteur tourné par q (résultat dans `out`). */
export function rotate(
  q: Quat,
  x: number,
  y: number,
  z: number,
  out: { x: number; y: number; z: number }
): void {
  const tx = 2 * (q.y * z - q.z * y);
  const ty = 2 * (q.z * x - q.x * z);
  const tz = 2 * (q.x * y - q.y * x);
  out.x = x + q.w * tx + (q.y * tz - q.z * ty);
  out.y = y + q.w * ty + (q.z * tx - q.x * tz);
  out.z = z + q.w * tz + (q.x * ty - q.y * tx);
}

/* ------------------------------------------------------------------ */
/* Modules                                                              */
/* ------------------------------------------------------------------ */

export interface Placement extends Quat {
  px: number;
  py: number;
  pz: number;
  s: number;
}
const newPlacement = (): Placement => ({
  px: 0,
  py: 0,
  pz: 0,
  s: 1,
  x: 0,
  y: 0,
  z: 0,
  w: 1,
});
const resetPlacement = (p: Placement): Placement => {
  p.px = p.py = p.pz = 0;
  p.s = 1;
  quatId(p);
  return p;
};

/**
 * Un module range des cubes sous une même place. `local` décrit sa place dans
 * son parent (ou dans la composition) ; `resolve` la compose, avec mémoire
 * pour que les centaines de cubes d'un module ne la recalculent pas.
 */
export class Module {
  readonly world = newPlacement();
  private readonly local = newPlacement();
  private stamp = '';
  constructor(
    readonly index: number,
    private readonly fn: (f: SelFrame, out: Placement) => void,
    private readonly parent?: Module
  ) {}

  resolve(f: SelFrame): Placement {
    const f0 = f.focus;
    const r = f.radii;
    const stamp = `${f.time}|${f.leave}|${f.depart ?? 0}|${f.proj ?? 0}|${f.live?.key ?? ''}|${f.liveFrom?.key ?? ''}|${f.liveK ?? 1}|${f.compact ? 1 : 0}|${f0[0] ?? 0}|${f0[1] ?? 0}|${f0[2] ?? 0}|${r ? r[0] + ',' + r[1] + ',' + r[2] : ''}`;
    if (stamp === this.stamp) return this.world;
    this.stamp = stamp;
    const l = resetPlacement(this.local);
    this.fn(f, l);
    const w = this.world;
    if (!this.parent) {
      w.px = l.px;
      w.py = l.py;
      w.pz = l.pz;
      w.s = l.s;
      quatSet(w, l.x, l.y, l.z, l.w);
      return w;
    }
    const p = this.parent.resolve(f);
    rotate(p, l.px * p.s, l.py * p.s, l.pz * p.s, vec);
    w.px = p.px + vec.x;
    w.py = p.py + vec.y;
    w.pz = p.pz + vec.z;
    w.s = p.s * l.s;
    quatSet(w, p.x, p.y, p.z, p.w);
    quatMul(w, l);
    return w;
  }
}
const vec = { x: 0, y: 0, z: 0 };

/** Pose locale d'un cube dans son module (cellules). */
export interface Pose extends Quat {
  px: number;
  py: number;
  pz: number;
  sx: number;
  sy: number;
  sz: number;
  glow: number;
  tone: number;
}

export interface CubeStyle {
  /** Projet dont la teinte colore le cube (indice + 1), 0 = finition nue. */
  tone?: number;
  /** Éclat de base (0 à 1). */
  glow?: number;
  /** Clé d'appariement avec la composition précédente (voir `SelectionScene.order`). */
  order?: number;
}

/** Cube de côté `a`, centré, orientation identité. */
export function setBox(
  p: Pose,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number
): Pose {
  p.px = x;
  p.py = y;
  p.pz = z;
  p.sx = sx;
  p.sy = sy;
  p.sz = sz;
  return p;
}

/** Barre de section `thick` joignant deux points, orientée sur son axe z local. */
export function setBar(
  p: Pose,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  thick: number
): Pose {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  p.px = (ax + bx) / 2;
  p.py = (ay + by) / 2;
  p.pz = (az + bz) / 2;
  p.sx = thick;
  p.sy = thick;
  p.sz = Math.max(1e-4, len);
  if (len < 1e-6) {
    quatId(p);
    return p;
  }
  const ux = dx / len;
  const uy = dy / len;
  const uz = dz / len;
  // Rotation de +z vers u : axe = z × u, angle = acos(z·u).
  const dot = uz;
  if (dot < -0.99999) quatSet(p, 1, 0, 0, 0);
  else {
    const w = 1 + dot;
    const n = Math.hypot(-uy, ux, w);
    quatSet(p, -uy / n, ux / n, 0, w / n);
  }
  return p;
}

export class SceneBuilder {
  readonly g: SelPlace[] = [];
  readonly a: SelPlace[] = [];
  readonly o: SelPlace[] = [];
  /** Clés d'appariement, une par place ; NaN = pas de clé (repli sur la hauteur au repos). */
  readonly order: { g: number[]; a: number[]; o: number[] } = {
    g: [],
    a: [],
    o: [],
  };

  add(fin: Fin, place: SelPlace, order = NaN): void {
    this[fin].push(place);
    this.order[fin].push(order);
  }

  /**
   * Cube d'un module. `fn` écrit sa pose locale à l'instant `f.time` ; la place
   * du module (position, échelle, orientation) s'applique ensuite.
   */
  cube(
    fin: Fin,
    mod: Module,
    fn: (p: Pose, f: SelFrame, focus: number) => void,
    style: CubeStyle = {}
  ): void {
    const { tone = 0, glow = 0, order } = style;
    const pose: Pose = {
      px: 0,
      py: 0,
      pz: 0,
      sx: 1,
      sy: 1,
      sz: 1,
      x: 0,
      y: 0,
      z: 0,
      w: 1,
      glow: 0,
      tone: 0,
    };
    this.add(
      fin,
      (f, o) => {
        pose.sx = pose.sy = pose.sz = 1;
        quatId(pose);
        pose.glow = glow;
        pose.tone = tone;
        fn(pose, f, f.focus[mod.index] ?? 0);
        const m = mod.resolve(f);
        rotate(m, pose.px * m.s, pose.py * m.s, pose.pz * m.s, vec);
        o.x = m.px + vec.x;
        o.y = m.py + vec.y;
        o.z = m.pz + vec.z;
        o.sx = pose.sx * m.s;
        o.sy = pose.sy * m.s;
        o.sz = pose.sz * m.s;
        quatSet(qOut, m.x, m.y, m.z, m.w);
        quatMul(qOut, pose);
        o.qx = qOut.x;
        o.qy = qOut.y;
        o.qz = qOut.z;
        o.qw = qOut.w;
        o.tone = pose.tone;
        o.glow = pose.glow;
      },
      order
    );
  }

  /** Cube immobile dans son module. */
  fixed(
    fin: Fin,
    mod: Module,
    at: readonly [number, number, number],
    size: readonly [number, number, number],
    style: CubeStyle = {}
  ): void {
    this.cube(
      fin,
      mod,
      (p) => {
        setBox(p, at[0], at[1], at[2], size[0], size[1], size[2]);
      },
      style
    );
  }
}
const qOut = { x: 0, y: 0, z: 0, w: 1 };
