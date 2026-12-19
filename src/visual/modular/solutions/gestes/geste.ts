import { Euler, Quaternion } from 'three';
import {
  makePath,
  pathAt,
  type Kind,
  type Path,
  type V3,
} from '../constructeur';
import { RESERVE } from '../constructeur';
import { holdRotated, type ArmCommand } from './arm';

/**
 * PORT-3D-SOLUTIONS-001-R7 — le geste mécanique indépendant.
 *
 * Un geste prend UNE pièce dans le magasin, la porte à sa place et ramène le bras à
 * son poste. Il possède :
 *   - un état initial explicite : le bras au poste (`home`), pince ouverte, la pièce à son
 *     alvéole du magasin ;
 *   - un état final explicite : le bras au même poste, la pièce à son emplacement ;
 *   - une durée locale `dur` (secondes de scénario) et un temps local `tau` ∈ [0, dur] ;
 *   - des trajectoires déterministes : chemin de la pointe de la pince (trois tronçons), pivot
 *     du coude et lacet de la pince (tables échantillonnées sur le temps local) ;
 *   - ses volumes : un bras, une pièce.
 * Il ne lit aucun autre geste : sa trajectoire est une fonction pure de `tau` et de ses données.
 * La composition (`compose.ts`) ne fait que placer les gestes bout à bout dans le temps.
 */

/** Un volume d'une pièce composite : position relative au centre de l'enveloppe, dimensions finales. */
export interface PartSpec {
  kind: Kind;
  size: V3;
  at: V3;
  rot?: V3;
  tone?: number;
  tone2?: number;
  glow?: number;
  pulse?: boolean;
  flow?: number;
}

/** Une pièce portée par un geste, avec son alvéole d'origine et son emplacement final. */
export interface PieceSpec {
  /** Volumes d'une pièce composite (l'enveloppe `size`/`seat` fixe prise, croissance et portée). */
  parts?: PartSpec[];
  kind: Kind;
  /** Dimensions finales (cellules). */
  size: V3;
  /** Centre final (repère du scénario). */
  seat: V3;
  /** Orientation finale (Euler, radians) ; identité par défaut. */
  rot?: V3;
  /** Orientation dans le magasin (Euler, radians) ; identité par défaut. */
  tilt?: V3;
  tone?: number;
  tone2?: number;
  glow?: number;
  pulse?: boolean;
  flow?: number;
  /** Indice de l'alvéole du magasin. */
  slot: number;
  /** Main qui porte la pièce : 0 gauche, 1 droite. */
  side: 0 | 1;
  /** Reprise d'une pièce déjà posée : indice du geste repris, centre et orientation de la pièce au départ. */
  again?: number;
  from?: V3;
  fromRot?: V3;
  /** Jeu entre la face supérieure et la pointe de la pince (cellules) : plus grand pour une grande face, que les doigts survolent en s'ouvrant. */
  clearance?: number;
  /** Direction de la dernière approche (par défaut : par le dessus) et sa distance. */
  insert?: V3;
  insertLen?: number;
}

/** Un chemin lissé : points de passage et poids des tronçons. */
export interface PathData {
  pts: V3[];
  wts: number[];
}

/**
 * Plan figé d'un geste : tout ce qui le détermine, et rien d'autre. Ce sont des données
 * (générées hors ligne, rejouées à l'identique) : aucune recherche à l'exécution.
 */
export interface GesturePlan {
  /** Durée locale (secondes de scénario). */
  dur: number;
  /** Instants locaux : fin de l'approche, pince refermée (prise), pose, pince rouverte. */
  t: { a1: number; pick: number; place: number; rel: number };
  /** Chemin de la pointe de la pince : approche, transport, retrait. */
  approach: PathData;
  carry: PathData;
  retreat: PathData;
  /** Pivot du coude et lacet de la pince, par échantillon uniforme sur [0, dur] (bornes comprises). */
  psi: number[];
  theta: number[];
  /** Instants locaux où la pièce se déploie de la taille du magasin à sa taille finale. */
  grow: [number, number];
}

/** Largeur au repos de la pince ouverte (cellules). */
export const REST_GRIP = 0.6;
/** Écartement maximal des doigts à la prise (cellules). */
export const GRIP_MAX = 2.4;

const smooth = (v: number): number => {
  const k = Math.min(1, Math.max(0, v));
  return k * k * (3 - 2 * k);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Valeur lissée (Catmull-Rom) d'une table échantillonnée uniformément sur [0, 1]. */
export function table(values: readonly number[], u: number): number {
  const n = values.length - 1;
  const x = Math.min(1, Math.max(0, u)) * n;
  const k = Math.min(n - 1, Math.floor(x));
  const t = x - k;
  const p0 = values[Math.max(0, k - 1)];
  const p1 = values[k];
  const p2 = values[k + 1];
  const p3 = values[Math.min(n, k + 2)];
  return (
    0.5 *
    (2 * p1 +
      (p2 - p0) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
  );
}

/** Etat d'un geste à un instant local : consigne du bras, état de la pièce, contact. */
export interface GestureState {
  cmd: ArmCommand & { wrist: [number, number, number] };
  tip: [number, number, number];
  piece: {
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    q: Quaternion;
  };
  /** Vrai de la fermeture de la pince à sa réouverture : contact voulu entre la pince et la pièce. */
  held: boolean;
  /** Avancement du transport (0 avant la prise, 1 après la pose). */
  carried: number;
}

export const newState = (): GestureState => ({
  cmd: {
    wrist: [0, 0, 0],
    idle: 1,
    psi: 0,
    theta: 0,
    open: 1,
    grip: REST_GRIP,
    pre: 0,
  },
  tip: [0, 0, 0],
  piece: { x: 0, y: 0, z: 0, sx: 0, sy: 0, sz: 0, q: new Quaternion() },
  held: false,
  carried: 0,
});

/** Taille de la pièce au magasin : un cube de réserve (plus petit s'il est penché). */
export const reserveSize = (spec: PieceSpec): number =>
  spec.tilt ? RESERVE * 0.62 : RESERVE;

/** Dimensions de la pièce au départ du geste : cube de réserve au magasin, taille finale si elle est reprise. */
export const startSizeOf = (spec: PieceSpec): V3 =>
  spec.again !== undefined
    ? spec.size
    : [reserveSize(spec), reserveSize(spec), reserveSize(spec)];

/** Hauteur d'une pièce à l'instant où la pince la tient par sa face supérieure. */
export const GRIP_CLEARANCE = 0.08;
export const clearanceOf = (spec: PieceSpec): number =>
  spec.clearance ?? GRIP_CLEARANCE;

/** Mouvement d'un bras exécutable : un geste qui porte une pièce, ou un déplacement sans pièce. */
export interface Motion {
  readonly carries: boolean;
  readonly side: 0 | 1;
  /** Durée locale (secondes de scénario). */
  readonly dur: number;
  at(
    tau: number,
    st: GestureState,
    over?: { theta?: number; psi?: number }
  ): void;
}

/** Plan figé d'un déplacement sans pièce (ouverture) : chemin du poignet, pose de repos du coude. */
export interface TransitPlan {
  dur: number;
  path: PathData;
}

/**
 * Déplacement d'un bras d'une pose de repos à une autre, sans pièce : poignet sur un chemin lissé,
 * coude au repos (pôle de repos, pivot nul), pince ouverte. Même contrat qu'un geste : état initial
 * et final explicites (les deux postes), temps local, trajectoire déterministe.
 */
export class Transit implements Motion {
  readonly carries = false;
  private readonly path: Path;

  constructor(
    readonly side: 0 | 1,
    readonly plan: TransitPlan
  ) {
    this.path = makePath(plan.path.pts, plan.path.wts);
  }

  get dur(): number {
    return this.plan.dur;
  }

  at(tau: number, st: GestureState): void {
    const x = Math.min(this.plan.dur, Math.max(0, tau));
    pathAt(this.path, x / this.plan.dur, st.cmd.wrist);
    st.tip[0] = st.cmd.wrist[0];
    st.tip[1] = st.cmd.wrist[1];
    st.tip[2] = st.cmd.wrist[2];
    const c = st.cmd;
    c.idle = 1;
    c.psi = 0;
    c.theta = 0;
    c.open = 1;
    c.grip = REST_GRIP;
    c.pre = 0;
    st.held = false;
    st.carried = 0;
    const p = st.piece;
    p.sx = p.sy = p.sz = 0;
  }
}

/** Un geste prêt à l'emploi : les données figées et les objets dérivés (chemins, orientations). */
export class Gesture implements Motion {
  readonly carries = true;
  readonly approach: Path;
  readonly carry: Path;
  readonly retreat: Path;
  private readonly qTilt: Quaternion;
  private readonly qFinal: Quaternion;
  private readonly scratchHold: [number, number, number] = [0, 0, 0];

  constructor(
    readonly spec: PieceSpec,
    readonly plan: GesturePlan,
    /** Centre de l'alvéole du magasin (repère du scénario). */
    readonly slot: V3,
    /** Poignet au poste (repère du scénario). */
    readonly home: V3
  ) {
    this.approach = makePath(plan.approach.pts, plan.approach.wts);
    this.carry = makePath(plan.carry.pts, plan.carry.wts);
    this.retreat = makePath(plan.retreat.pts, plan.retreat.wts);
    const start = spec.again !== undefined ? spec.fromRot : spec.tilt;
    this.qTilt = start
      ? new Quaternion().setFromEuler(new Euler(start[0], start[1], start[2]))
      : new Quaternion();
    this.qFinal = spec.rot
      ? new Quaternion().setFromEuler(
          new Euler(spec.rot[0], spec.rot[1], spec.rot[2])
        )
      : new Quaternion();
  }

  get side(): 0 | 1 {
    return this.spec.side;
  }

  get dur(): number {
    return this.plan.dur;
  }

  /** Pointe de la pince à la prise : face supérieure de la pièce au magasin. */
  gripPoint(): V3 {
    return [
      this.slot[0],
      this.slot[1] + startSizeOf(this.spec)[1] / 2 + clearanceOf(this.spec),
      this.slot[2],
    ];
  }

  /** Pointe de la pince à la pose : face supérieure de la pièce à son emplacement. */
  seatTip(): V3 {
    return [
      this.spec.seat[0],
      this.spec.seat[1] + this.spec.size[1] / 2 + clearanceOf(this.spec),
      this.spec.seat[2],
    ];
  }

  /** Part du repos : 1 aux deux extrémités du geste, 0 en plein travail. */
  idle(tau: number): number {
    const { a1, rel } = this.plan.t;
    const { dur } = this.plan;
    const start = 1 - smooth(tau / (0.4 * a1));
    const tail = 0.45 * (dur - rel);
    const end = smooth((tau - (dur - tail)) / tail);
    return Math.max(start, end);
  }

  /** Fermeture de la pince : 0 ouverte, 1 refermée (de la prise à la pose). */
  closed(tau: number): number {
    const { a1, pick, place, rel } = this.plan.t;
    return (
      smooth((tau - a1) / (pick - a1)) *
      (1 - smooth((tau - place) / (rel - place)))
    );
  }

  /** Déploiement de la pièce (0 : cube du magasin, 1 : taille finale). */
  grown(tau: number): number {
    const [g0, g1] = this.plan.grow;
    return smooth((tau - g0) / (g1 - g0));
  }

  /** Pointe de la pince à l'instant local `tau`. */
  tipAt(tau: number, out: [number, number, number]): void {
    const { a1, pick, place, rel } = this.plan.t;
    const { dur } = this.plan;
    if (tau < a1) pathAt(this.approach, tau / a1, out);
    else if (tau < pick) pathAt(this.approach, 1, out);
    else if (tau < place)
      pathAt(this.carry, (tau - pick) / (place - pick), out);
    else if (tau < rel) pathAt(this.carry, 1, out);
    else pathAt(this.retreat, (tau - rel) / (dur - rel), out);
  }

  /** État complet du geste à l'instant local `tau` (borné à [0, dur]). */
  at(
    tau: number,
    st: GestureState,
    over?: { theta?: number; psi?: number }
  ): void {
    const { dur, t } = this.plan;
    const x = Math.min(dur, Math.max(0, tau));
    const idle = this.idle(x);
    const closed = this.closed(x);
    this.tipAt(x, st.tip);
    const theta = (over?.theta ?? table(this.plan.theta, x / dur)) * (1 - idle);
    const psi = (over?.psi ?? table(this.plan.psi, x / dur)) * (1 - idle);
    holdRotated(this.spec.side, theta, this.scratchHold);
    const c = st.cmd;
    c.wrist[0] = st.tip[0] + this.scratchHold[0];
    c.wrist[1] = st.tip[1] + this.scratchHold[1];
    c.wrist[2] = st.tip[2] + this.scratchHold[2];
    c.idle = idle;
    c.psi = psi;
    c.theta = theta;
    c.open = 1 - closed;
    // Écartement des doigts plafonné : une grande pièce se prend par son centre, pas par ses angles.
    const width = Math.min(this.spec.size[0], this.spec.size[2], GRIP_MAX);
    const g1 = smooth(x / t.a1);
    const g2 = smooth((x - t.rel) / (dur - t.rel));
    c.grip =
      x < t.place ? lerp(REST_GRIP, width, g1) : lerp(width, REST_GRIP, g2);
    // Pré-fermeture : les doigts se règlent sur la pièce pendant l'approche, puis la pince se referme.
    c.pre = x < t.pick ? smooth((x - 0.4 * t.a1) / (0.5 * t.a1)) : 0;
    // Contact voulu : la pince touche sa pièce de la fermeture à la réouverture (mains immobiles aux deux bouts).
    st.held = x >= t.a1 && x < t.rel;
    // -- la pièce : au magasin, portée par la pince, puis posée.
    const p = st.piece;
    const r0 = startSizeOf(this.spec);
    if (x < t.pick) {
      p.x = this.slot[0];
      p.y = this.slot[1];
      p.z = this.slot[2];
      p.sx = r0[0];
      p.sy = r0[1];
      p.sz = r0[2];
      p.q.copy(this.qTilt);
      st.carried = 0;
    } else if (x < t.place) {
      const grow = this.grown(x);
      p.sx = lerp(r0[0], this.spec.size[0], grow);
      p.sy = lerp(r0[1], this.spec.size[1], grow);
      p.sz = lerp(r0[2], this.spec.size[2], grow);
      p.x = st.tip[0];
      p.y = st.tip[1] - p.sy / 2 - clearanceOf(this.spec);
      p.z = st.tip[2];
      st.carried = (x - t.pick) / (t.place - t.pick);
      p.q.copy(this.qTilt).slerp(this.qFinal, smooth(st.carried));
    } else {
      p.x = this.spec.seat[0];
      p.y = this.spec.seat[1];
      p.z = this.spec.seat[2];
      p.sx = this.spec.size[0];
      p.sy = this.spec.size[1];
      p.sz = this.spec.size[2];
      p.q.copy(this.qFinal);
      st.carried = 1;
    }
  }
}
