import { memberPose, newMember, partsOf } from './membres';
import { emit, neutralOf, type Kind, type V3 } from '../constructeur';
import type { Layout, Place, PlanTables, Probe, Role, ShapeId } from '../xf';
import {
  GRAPHITE_PARTS,
  emitPart,
  newPose,
  roleOf,
  solvePose,
  type ArmPart,
  type ArmPose,
} from './arm';
import {
  Gesture,
  Transit,
  newState,
  REST_GRIP,
  type GesturePlan,
  type GestureState,
  type PieceSpec,
  type TransitPlan,
} from './geste';
import { pickCentre, rootOf } from './chaine';
import { ringParts, type MagazineSpec } from './ring';

/**
 * PORT-3D-SOLUTIONS-001-R7 — composition de gestes indépendants en une prestation.
 *
 * La prestation est une suite de gestes placés bout à bout dans le temps ; chacun garde son
 * temps local. L'avancement global `w` se convertit en temps de scénario (`w × durée totale`),
 * puis en temps local du geste actif : ajouter un geste ne modifie que la durée totale, jamais
 * la géométrie des gestes précédents. Entre deux gestes, les deux bras sont au poste.
 */
export interface SceneSpec {
  id: ShapeId;
  view: { yaw: number; pitch: number };
  extent: { w: number; h: number };
  shiftY: number;
  /** Poste des poignets (repère du scénario) : départ, arrivée et repos entre les gestes. */
  home: readonly [V3, V3];
  magazine: MagazineSpec;
  /** Alvéoles réellement garnies du magasin (par défaut : toutes). Les autres n'existent pas : elles ne gênent aucun geste. */
  cells?: readonly number[];
  /** Durée de la construction à l'écran (ms) : fixe le rythme, pas la géométrie. */
  duration: number;
  /** Faux dans le cadre étroit (portrait) : il n'y a pas de sol du studio à ménager. */
  studioFloor?: boolean;
  pieces: PieceSpec[];
}

/** Un geste planifié : la pièce et son plan figé. */
export interface PlannedGesture {
  spec: PieceSpec;
  plan: GesturePlan;
}

/**
 * Plan figé d'une prestation : l'ouverture de chaque main (de la pose de départ commune au poste), les
 * plans des gestes de pièce, et le calendrier (instants de départ, secondes de scénario) dans l'ordre
 * [ouverture gauche, ouverture droite, geste 0, geste 1, …].
 */
export interface ScenePlan {
  moves: [TransitPlan, TransitPlan];
  gestures: readonly GesturePlan[];
  starts?: readonly number[];
}

const smooth = (v: number): number => {
  const k = Math.min(1, Math.max(0, v));
  return k * k * (3 - 2 * k);
};

/** Durées des éléments du calendrier : les deux ouvertures, puis les gestes. */
export const durations = (plan: ScenePlan): number[] => [
  plan.moves[0].dur,
  plan.moves[1].dur,
  ...plan.gestures.map((g) => g.dur),
];

/**
 * Instant de début de chaque élément (secondes de scénario) et durée totale. Sans calendrier explicite,
 * les deux ouvertures partent ensemble puis les gestes se suivent bout à bout ; avec `starts`, deux
 * éléments de mains différentes peuvent se chevaucher (le chevauchement est une donnée qualifiée à
 * part — voir `calendrier.ts` —, jamais une propriété d'un geste).
 */
export function timeline(
  durs: readonly number[],
  starts?: readonly number[]
): {
  start: number[];
  total: number;
} {
  const start: number[] = [];
  let total = 0;
  let acc = Math.max(durs[0] ?? 0, durs[1] ?? 0);
  durs.forEach((d, i) => {
    const s = starts?.[i] ?? (i < 2 ? 0 : acc);
    start.push(s);
    if (i >= 2) acc = s + d;
    total = Math.max(total, s + d);
  });
  return { start, total };
}

const NO_PLAN: PlanTables = { sig: 0, psi: [[], []], theta: [[], []] };

/** Construit les mouvements exécutables d'une prestation (chemins, orientations). */
export function buildMotions(
  scene: SceneSpec,
  plan: ScenePlan
): { moves: [Transit, Transit]; gestures: Gesture[] } {
  const gestures = scene.pieces.map(
    (spec, i) =>
      new Gesture(
        spec,
        plan.gestures[i],
        pickCentre(scene.magazine, spec),
        scene.home[spec.side]
      )
  );
  return {
    moves: [new Transit(0, plan.moves[0]), new Transit(1, plan.moves[1])],
    gestures,
  };
}

/** Compile une prestation à partir de son plan figé. */
export function compose(scene: SceneSpec, plan: ScenePlan): Layout {
  const { moves, gestures } = buildMotions(scene, plan);
  const { start, total } = timeline(durations(plan), plan.starts);
  const ring = ringParts(scene.shiftY);
  const g: Place[] = [...ring.g];
  const a: Place[] = [...ring.a];
  const o: Place[] = [...ring.o];
  const pods: Place[] = [];
  const core: Place[] = [];
  const roles: Record<Kind, Role[]> = {
    g: [...ring.roles.g],
    a: [...ring.roles.a],
    o: [...ring.roles.o],
    pod: [],
    core: [],
  };
  const lists: Record<Kind, Place[]> = { g, a, o, pod: pods, core };

  // -- état de la scène à l'avancement w (mémorisé : toutes les pièces le partagent)
  const poses: [ArmPose, ArmPose] = [newPose(), newPose()];
  const states: GestureState[] = gestures.map(() => newState());
  const moveStates: [GestureState, GestureState] = [newState(), newState()];
  const held: [number, number] = [-1, -1];
  const want: [[number, number, number], [number, number, number]] = [
    [0, 0, 0],
    [0, 0, 0],
  ];
  let memo = Number.NaN;
  /** Bras au repos : à la pose de départ avant son ouverture, au poste ensuite. */
  const restCmd = (side: 0 | 1, time: number): void => {
    const h = time <= start[side] ? neutralOf(side) : scene.home[side];
    solvePose(
      side,
      {
        wrist: h,
        idle: 1,
        psi: 0,
        theta: 0,
        open: 1,
        grip: REST_GRIP,
        pre: 0,
      },
      poses[side]
    );
    want[side][0] = h[0];
    want[side][1] = h[1];
    want[side][2] = h[2];
  };
  const solve = (w: number): void => {
    if (w === memo) return;
    memo = w;
    const time = Math.min(1, Math.max(0, w)) * total;
    held[0] = held[1] = -1;
    const active: [number, number] = [-1, -1];
    const driven: [GestureState | null, GestureState | null] = [null, null];
    for (const side of [0, 1] as const) {
      const tau = time - start[side];
      moves[side].at(tau, moveStates[side]);
      if (tau > 0 && tau < moves[side].dur) driven[side] = moveStates[side];
    }
    gestures.forEach((gs, i) => {
      const tau = time - start[2 + i];
      // Hors de sa fenêtre, le geste est figé à son état initial ou final : pièce au magasin ou posée.
      gs.at(tau, states[i]);
      // Une main n'exécute qu'un mouvement à la fois : le calendrier ne chevauche jamais deux mouvements d'une même main.
      if (tau > 0 && tau < gs.dur) {
        active[gs.side] = i;
        driven[gs.side] = states[i];
      }
    });
    for (const side of [0, 1] as const) {
      const st = driven[side];
      if (!st) {
        restCmd(side, time);
        continue;
      }
      solvePose(side, st.cmd, poses[side]);
      want[side][0] = st.cmd.wrist[0];
      want[side][1] = st.cmd.wrist[1];
      want[side][2] = st.cmd.wrist[2];
      if (st.held && active[side] >= 0)
        held[side] = rootOf(scene.pieces, active[side]);
    }
  };

  // -- bras : mêmes pièces, mêmes rôles, même ordre que le constructeur
  const upper: Place[][] = [[], []];
  const armRoles: Role[][] = [[], []];
  for (const side of [0, 1] as const) {
    for (const part of GRAPHITE_PARTS as readonly ArmPart[]) {
      armRoles[side].push(roleOf(side, part));
      upper[side].push((_t, out, w) => {
        solve(w);
        emitPart(side, part, poses[side], scene.shiftY, out);
      });
    }
    roles.a.push(roleOf(side, { part: 'palm' }));
    a.push((_t, out, w) => {
      solve(w);
      emitPart(side, { part: 'palm' }, poses[side], scene.shiftY, out);
    });
    roles.pod[side] = roleOf(side, { part: 'shoulder' });
    roles.pod[2 + side] = roleOf(side, { part: 'elbow' });
    roles.pod[4 + side] = roleOf(side, { part: 'wrist' });
    for (const [k, part] of [
      [side, 'shoulder'],
      [2 + side, 'elbow'],
      [4 + side, 'wrist'],
    ] as const)
      pods[k] = (_t, out, w) => {
        solve(w);
        emitPart(side, { part }, poses[side], scene.shiftY, out);
      };
  }
  for (const side of [0, 1] as const) {
    g.push(...upper[side]);
    roles.g.push(...armRoles[side]);
  }

  // -- pièces de la réalisation : une par geste, un emplacement par volume
  const mem = newMember();
  // Chaîne de gestes de chaque pièce : seul le dernier maillon commencé la pilote.
  const chain: number[][] = [];
  gestures.forEach((_gs, i) => {
    (chain[rootOf(scene.pieces, i)] ??= []).push(i);
  });
  const driver = (root: number, w: number): GestureState => {
    const time = Math.min(1, Math.max(0, w)) * total;
    let pick = chain[root][0];
    for (const j of chain[root]) if (time >= start[2 + j]) pick = j;
    return states[pick];
  };
  gestures.forEach((gs, i) => {
    if (gs.spec.again !== undefined) return;
    const spec = gs.spec;
    partsOf(spec).forEach((part, k) => {
      roles[part.kind].push({ c: 'piece', chunk: i, member: k });
      lists[part.kind].push((t, out, w) => {
        solve(w);
        memberPose(spec, k, driver(i, w).piece, mem);
        let glow = part.glow ?? 0;
        if (part.flow !== undefined) {
          const done = smooth((w - 0.95) / 0.05);
          const ph = t * 0.45 - part.flow;
          glow = Math.max(
            glow,
            done * Math.max(0, Math.sin(ph * Math.PI * 2)) ** 6 * 1.1
          );
        }
        emit(
          out,
          part.kind,
          mem.pos[0],
          mem.pos[1],
          mem.pos[2],
          mem.size,
          mem.q,
          scene.shiftY,
          part.tone ?? 0,
          glow
        );
      });
    });
  });

  const probe = (w: number): Probe => {
    solve(w);
    return {
      held: [held[0], held[1]],
      miss: [0, 0],
      holding: [held[0] >= 0, held[1] >= 0],
      want: [
        [want[0][0], want[0][1], want[0][2]],
        [want[1][0], want[1][1], want[1][2]],
      ],
    };
  };

  return {
    id: scene.id,
    // Le rythme à l'écran suit le calendrier : durée de scénario × 1000 (ms).
    duration: Math.round(total * 1000),
    probe,
    view: scene.view,
    extent: scene.extent,
    g,
    a,
    o,
    pods,
    core,
    roles,
    plan: NO_PLAN,
    windows: gestures.map((gs, i) => ({
      side: gs.spec.side,
      chunk: rootOf(scene.pieces, i),
      a0: start[2 + i] / total,
      pick: (start[2 + i] + gs.plan.t.pick) / total,
      place: (start[2 + i] + gs.plan.t.place) / total,
      end: (start[2 + i] + gs.plan.dur) / total,
    })),
  };
}
