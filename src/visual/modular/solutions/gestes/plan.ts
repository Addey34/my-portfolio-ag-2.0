import { NRING, neutralOf, shoulderOf, type V3 } from '../constructeur';
import type { FloorFrame } from '../diag/mecanique';
import { newPose, holdRotated } from './arm';
import type { SceneSpec } from './compose';
import {
  contextOf,
  moveContextOf,
  hits,
  movingAt,
  penalty,
  pieceBoxes,
  pointStep,
  type GestureContext,
  type Hit,
} from './contexte';
import {
  Gesture,
  Transit,
  clearanceOf,
  startSizeOf,
  newState,
  type GesturePlan,
  type Motion,
  type PathData,
  type TransitPlan,
} from './geste';
import { pickCentre } from './chaine';

/**
 * PORT-3D-SOLUTIONS-001-R7 — planificateur hors ligne d'un geste.
 *
 * Hors chemin de production. Pour une pièce donnée, il cherche dans une famille de chemins de
 * pointe (approche, transport, retrait) celui dont le bras actif et la pièce portée restent hors de
 * tout volume interdit du contexte (couronne, pièces posées, alvéoles, autre bras, sol), le
 * lacet de la pince et le pivot du coude étant choisis par programmation dynamique avec les
 * volumes exacts du validateur. Un candidat n'est retenu que s'il passe la qualification fine
 * (`verifyGesture`) : jamais « le moins mauvais ».
 *
 * Le plan d'un geste ne dépend que de sa pièce, de l'état du monde à son début (gestes
 * antérieurs) et de constantes : la recherche est déterministe (graine fixe).
 */
export interface Params {
  /** Pré-saisie : distance le long de la normale du magasin, et hauteur ajoutée. */
  pa: number;
  pb: number;
  /** Sortie du magasin le long de la normale. */
  ea: number;
  /** Hauteur du sommet au-dessus de la sortie / du point de survol, et sa position (0 à 1). */
  top: number;
  frac: number;
  /** Hauteur de dégagement au retrait. */
  ru: number;
  /** Début du déploiement de la pièce et sa durée, en fraction du transport. */
  ga: number;
  gs: number;
  /** Vitesse moyenne de la pointe (cellules par seconde). */
  speed: number;
  /** Seconde via-point d'approche : élévation au-dessus du chemin direct. */
  up: number;
}

export const DEFAULT: Params = {
  pa: 1.8,
  pb: 1.0,
  ea: 2.0,
  top: 1.6,
  frac: 0.5,
  ru: 2.0,
  ga: 0.4,
  gs: 0.3,
  speed: 13,
  up: 0.6,
};

/** Générateur déterministe (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const add = (a: V3, b: V3, k = 1): V3 => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
const len = (pts: readonly V3[]): number => {
  let s = 0;
  for (let i = 1; i < pts.length; i += 1)
    s += Math.hypot(
      pts[i][0] - pts[i - 1][0],
      pts[i][1] - pts[i - 1][1],
      pts[i][2] - pts[i - 1][2]
    );
  return s;
};
const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v));

/** Pointe de la pince au poste. */
export function tipHome(scene: SceneSpec, side: 0 | 1): V3 {
  const h: [number, number, number] = [0, 0, 0];
  holdRotated(side, 0, h);
  const w = scene.home[side];
  return [w[0] - h[0], w[1] - h[1], w[2] - h[2]];
}

/** Gabarit d'un plan (chemins et instants) pour des paramètres ; tables d'angles nulles. */
export function skeleton(
  scene: SceneSpec,
  index: number,
  P: Params
): GesturePlan {
  const spec = scene.pieces[index];
  const home = tipHome(scene, spec.side);
  const slot = pickCentre(scene.magazine, spec);
  const G: V3 = [
    slot[0],
    slot[1] + startSizeOf(spec)[1] / 2 + clearanceOf(spec),
    slot[2],
  ];
  const S: V3 = [
    spec.seat[0],
    spec.seat[1] + spec.size[1] / 2 + clearanceOf(spec),
    spec.seat[2],
  ];
  const dirIn: V3 = spec.insert ?? [0, 1, 0];
  const lenIn = spec.insertLen ?? 0.8;
  const hover = add(S, dirIn, lenIn);
  const pre = add(add(G, NRING as V3, P.pa), [0, P.pb, 0]);
  const aMid = add(
    [(home[0] + pre[0]) / 2, (home[1] + pre[1]) / 2, (home[2] + pre[2]) / 2],
    [0, P.up, 0]
  );
  const approach: PathData = { pts: [home, aMid, pre, G], wts: [1, 1, 1] };
  const exit = add(G, NRING as V3, P.ea);
  const base = lerp3(exit, hover, P.frac);
  const apex: V3 = [base[0], Math.max(exit[1], hover[1]) + P.top, base[2]];
  const carry: PathData = {
    pts: [G, exit, apex, hover, S],
    wts: [1, 1, 1, 1.2],
  };
  const away = add(hover, [0, P.ru, 0]);
  const retreat: PathData = {
    pts: [S, hover, away, home],
    wts: [0.6, 1, 1.2],
  };
  const a1 = clamp(len(approach.pts) / P.speed, 0.4, 1.1);
  const closeT = 0.12;
  const carryT = clamp(len(carry.pts) / P.speed, 0.55, 1.5);
  const openT = 0.1;
  const retT = clamp(len(retreat.pts) / P.speed, 0.4, 1.1);
  const t = {
    a1,
    pick: a1 + closeT,
    place: a1 + closeT + carryT,
    rel: a1 + closeT + carryT + openT,
  };
  const dur = t.rel + retT;
  const K = Math.ceil(dur / 0.04);
  return {
    dur,
    t,
    approach,
    carry,
    retreat,
    psi: new Array<number>(K + 1).fill(0),
    theta: new Array<number>(K + 1).fill(0),
    // Le déploiement s'achève avant la pose : la pièce arrive à sa taille finale, sans saut.
    grow: growWindow(t.pick, t.place, carryT, P),
  };
}

/** Fenêtre de déploiement de la pièce, entièrement contenue dans le transport. */
function growWindow(
  pick: number,
  place: number,
  carryT: number,
  P: Params
): [number, number] {
  const end = Math.min(pick + (P.ga + P.gs) * carryT, place - 0.12);
  const start = Math.min(pick + P.ga * carryT, end - 0.15);
  return [Math.max(pick, start), end];
}

function lerp3(a: V3, b: V3, t: number): V3 {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

/** Portée pratique du poignet depuis l'épaule (cellules) : au-delà, le coude n'a plus de marge. */
const REACH_MAX = 11.4;

// ------------------------------------------------------------------ programmation dynamique
interface Dp {
  nodes: number;
  n: number;
  cost: Float64Array[];
}

/** Meilleur chemin d'indices (transitions de ±`jump` au plus), valeurs bornées à [0, n). */
function bestPath(dp: Dp, jump: number, step: number): number[] {
  const { nodes, n, cost } = dp;
  const acc: Float64Array[] = [Float64Array.from(cost[0])];
  const from: Int16Array[] = [new Int16Array(n)];
  for (let k = 1; k <= nodes; k += 1) {
    const row = new Float64Array(n);
    const arg = new Int16Array(n);
    for (let c = 0; c < n; c += 1) {
      let best = Infinity;
      for (let d = -jump; d <= jump; d += 1) {
        const q = c + d;
        if (q < 0 || q >= n) continue;
        const v = acc[k - 1][q] + step * Math.abs(d);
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
  for (let q = 1; q < n; q += 1) if (acc[nodes][q] < acc[nodes][c]) c = q;
  const out = new Array<number>(nodes + 1).fill(0);
  for (let k = nodes; k >= 0; k -= 1) {
    out[k] = c;
    if (k > 0) c = from[k][c];
  }
  return out;
}

const round4 = (v: number): number => Math.round(v * 1e4) / 1e4 + 0;

function smoothTable(values: number[], passes: number): number[] {
  let cur = values.slice();
  for (let p = 0; p < passes; p += 1) {
    const next = cur.slice();
    for (let k = 1; k < cur.length - 1; k += 1)
      next[k] = 0.25 * cur[k - 1] + 0.5 * cur[k] + 0.25 * cur[k + 1];
    cur = next;
  }
  return cur;
}

export interface FitOptions {
  /** Jeu recherché autour de zéro par les programmations dynamiques. */
  margin: number;
  thetaN: number;
  thetaMax: number;
  psiN: number;
}

export const FIT: FitOptions = {
  margin: 0.1,
  thetaN: 17,
  thetaMax: 1.0,
  psiN: 48,
};

/** Hauteur dans PARTS : doigts (10 à 13), paume (14), module de poignet (17). */
const HAND_PARTS = [10, 11, 12, 13, 14, 17];

/** Lacet de la pince puis pivot du coude, choisis par programmation dynamique sur le temps local. */
export function fitTables(
  scene: SceneSpec,
  index: number,
  gctx: GestureContext,
  base: GesturePlan,
  opts: FitOptions = FIT
): GesturePlan | null {
  const spec = scene.pieces[index];
  const side = spec.side;
  const slot = pickCentre(scene.magazine, spec);
  const gesture = new Gesture(spec, base, slot, scene.home[side]);
  const K = base.theta.length - 1;
  const st = newState();
  const pose = newPose();
  const shoulder = shoulderOf(side);

  // -- lacet de la pince (mains seules) : coût exact sur la paume, les doigts, le module de poignet et la pièce
  const thetas = Array.from(
    { length: opts.thetaN },
    (_, c) => (c / (opts.thetaN - 1) - 0.5) * 2 * opts.thetaMax
  );
  const costT: Float64Array[] = [];
  for (let k = 0; k <= K; k += 1) {
    const tau = (k / K) * base.dur;
    const row = new Float64Array(opts.thetaN);
    for (let c = 0; c < opts.thetaN; c += 1) {
      const parts = movingAt(gesture, tau, index, scene.shiftY, st, pose, {
        theta: thetas[c],
        psi: 0,
      });
      const wr = parts.state.cmd.wrist;
      const d = Math.hypot(
        wr[0] - shoulder[0],
        wr[1] - shoulder[1],
        wr[2] - shoulder[2]
      );
      if (d > REACH_MAX || d < 1.5) {
        row[c] = 1e6;
        continue;
      }
      const hand = [
        ...HAND_PARTS.map((i) => parts.boxes[i]),
        parts.boxes[parts.boxes.length - 1],
      ];
      row[c] =
        penalty(hand, gctx, parts.held, opts.margin) * 10 +
        0.003 * Math.abs(thetas[c]);
    }
    costT.push(row);
  }
  const pathT = bestPath({ nodes: K, n: opts.thetaN, cost: costT }, 2, 0.004);
  const theta = smoothTable(
    pathT.map((c) => thetas[c]),
    2
  ).map(round4);

  // -- pivot du coude : coût exact sur tout le bras et la pièce
  const planT: GesturePlan = { ...base, theta };
  const gesture2 = new Gesture(spec, planT, slot, scene.home[side]);
  const psis = Array.from(
    { length: opts.psiN },
    (_, c) => ((c - opts.psiN / 2 + 0.5) * 2 * Math.PI) / opts.psiN
  );
  const costP: Float64Array[] = [];
  for (let k = 0; k <= K; k += 1) {
    const tau = (k / K) * base.dur;
    const row = new Float64Array(opts.psiN);
    for (let c = 0; c < opts.psiN; c += 1) {
      const m = movingAt(gesture2, tau, index, scene.shiftY, st, pose, {
        psi: psis[c],
      });
      row[c] =
        penalty(m.boxes, gctx, m.held, opts.margin) * 10 +
        0.003 * Math.abs(psis[c]);
    }
    costP.push(row);
  }
  const pathP = bestPath({ nodes: K, n: opts.psiN, cost: costP }, 2, 0.01);
  const psi = smoothTable(
    pathP.map((c) => psis[c]),
    2
  ).map(round4);
  return { ...planT, psi };
}

// ------------------------------------------------------------------ qualification fine
export interface Qualification {
  ok: boolean;
  samples: number;
  hits: Hit[];
  /** Plus grand déplacement d'un point d'une boîte mobile entre deux échantillons (cellules). */
  maxStep: number;
  /** Plus grande pénétration observée (négative : séparation minimale entre volumes distincts). */
  worst: number;
}

/** Borne de déplacement d'un point entre deux échantillons (cellules) : fixe la finesse du balayage. */
export const POINT_STEP = 0.04;

/**
 * Qualifie un geste : balayage du temps local à pas adaptatif tel qu'aucun point d'aucun volume
 * mobile ne se déplace de plus de `POINT_STEP` entre deux échantillons, aucune pénétration au-delà de
 * `limit` à chaque échantillon. Avec `limit` = 0, la pénétration continue est bornée par `POINT_STEP`
 * < PEN : le contrôle est conservateur vis-à-vis du volume balayé.
 */
export function verifyGesture(
  scene: SceneSpec,
  index: number,
  gctx: GestureContext,
  plan: GesturePlan,
  limit = 0
): Qualification {
  const spec = scene.pieces[index];
  const gesture = new Gesture(
    spec,
    plan,
    pickCentre(scene.magazine, spec),
    scene.home[spec.side]
  );
  return verifyMotion(scene, gesture, index, gctx, limit);
}

/** Qualification fine d'un mouvement quelconque (geste ou ouverture), voir `verifyGesture`. */
export function verifyMotion(
  scene: SceneSpec,
  gesture: Motion,
  chunk: number,
  gctx: GestureContext,
  limit = 0
): Qualification {
  const dur = gesture.dur;
  const st = newState();
  const pose = newPose();
  const found: Hit[] = [];
  let tau = 0;
  const first = movingAt(gesture, 0, chunk, scene.shiftY, st, pose);
  let prev = first.boxes;
  let samples = 1;
  let maxStep = 0;
  found.push(...hits(first.boxes, gctx, first.held, 0, limit));
  let dt = 0.01;
  while (tau < dur - 1e-9) {
    const next = Math.min(dur, tau + dt);
    const m = movingAt(gesture, next, chunk, scene.shiftY, st, pose);
    const step = pointStep(prev, m.boxes);
    if (step > POINT_STEP && dt > 0.0002) {
      dt = Math.max(0.0002, dt / 2);
      continue;
    }
    maxStep = Math.max(maxStep, step);
    samples += 1;
    found.push(...hits(m.boxes, gctx, m.held, 0, limit));
    prev = m.boxes;
    tau = next;
    if (step < POINT_STEP / 2) dt = Math.min(0.02, dt * 1.5);
  }
  const worst = found.reduce((w, h) => Math.max(w, h.depth), -Infinity);
  // Une trajectoire n'est qualifiée que si elle est continue : aucun saut au-delà de la borne d'échantillonnage.
  const ok = found.length === 0 && maxStep <= POINT_STEP + 1e-9;
  return { ok, samples, hits: found, maxStep, worst };
}

export interface MoveResult {
  plan: TransitPlan | null;
  attempts: number;
  best: { plan: TransitPlan; q: Qualification } | null;
}

/** Cherche le plan de l'ouverture d'une main : de la pose de départ au poste, sans pièce. */
export function planMove(
  scene: SceneSpec,
  side: 0 | 1,
  options: { attempts?: number; floor?: FloorFrame; seed?: number } = {}
): MoveResult {
  const gctx = moveContextOf(scene, side, options.floor);
  const rand = rng((options.seed ?? 1) * 6007 + side * 99991);
  const from = neutralOf(side);
  const to = scene.home[side];
  const attempts = options.attempts ?? 80;
  let best: MoveResult['best'] = null;
  for (let n = 0; n < attempts; n += 1) {
    const mid = lerp3(from, to, 0.45 + rand() * 0.2);
    const sign = side === 0 ? -1 : 1;
    const via: V3 = [
      mid[0] + (n === 0 ? 0 : sign * rand() * 2.5),
      mid[1] + (n === 0 ? 0.8 : rand() * 3),
      mid[2] + (n === 0 ? 0 : (rand() - 0.5) * 3),
    ];
    const pts: V3[] = [from, via, to];
    const dur = clamp(len(pts) / 9, 0.5, 1.1);
    const plan: TransitPlan = { dur, path: { pts, wts: [1, 1] } };
    const motion = new Transit(side, plan);
    const q = verifyMotion(scene, motion, -1, gctx, 0);
    if (q.ok) return { plan, attempts: n + 1, best: { plan, q } };
    if (!best || q.hits.length < best.q.hits.length) best = { plan, q };
  }
  return { plan: null, attempts, best };
}

export interface PlanResult {
  plan: GesturePlan | null;
  params: Params | null;
  attempts: number;
  best: { plan: GesturePlan; params: Params; q: Qualification } | null;
}

/** Cherche le plan d'un geste : premier candidat entièrement qualifié, sinon le meilleur essai est rapporté. */
export function planGesture(
  scene: SceneSpec,
  index: number,
  options: {
    attempts?: number;
    floor?: FloorFrame;
    seed?: number;
    fit?: FitOptions;
  } = {}
): PlanResult {
  const gctx = contextOf(scene, index, options.floor);
  const rand = rng((options.seed ?? 1) * 7919 + index * 104729);
  const attempts = options.attempts ?? 60;
  let best: PlanResult['best'] = null;
  for (let n = 0; n < attempts; n += 1) {
    const P: Params =
      n === 0
        ? DEFAULT
        : {
            pa: 1.0 + rand() * 2.6,
            pb: rand() * 2.2,
            ea: 1.4 + rand() * 2.2,
            top: 0.6 + rand() * 2.6,
            frac: 0.25 + rand() * 0.55,
            ru: 1.0 + rand() * 2.6,
            ga: 0.25 + rand() * 0.4,
            gs: 0.2 + rand() * 0.25,
            speed: 12 + rand() * 3,
            up: rand() * 2.0,
          };
    const base = skeleton(scene, index, P);
    const fitted = fitTables(scene, index, gctx, base, options.fit);
    if (!fitted) continue;
    const q = verifyGesture(scene, index, gctx, fitted);
    if (q.ok)
      return {
        plan: fitted,
        params: P,
        attempts: n + 1,
        best: { plan: fitted, params: P, q },
      };
    if (!best || q.hits.length < best.q.hits.length)
      best = { plan: fitted, params: P, q };
  }
  return { plan: null, params: null, attempts, best };
}

export { pieceBoxes };
