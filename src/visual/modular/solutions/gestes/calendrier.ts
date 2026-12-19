import type { FloorFrame } from '../diag/mecanique';
import {
  compose,
  durations,
  timeline,
  type SceneSpec,
  type ScenePlan,
} from './compose';
import { sweepLayout } from './qualif';

/**
 * PORT-3D-SOLUTIONS-001-R7 — calendrier des gestes (chevauchement des deux mains).
 *
 * Les gestes sont indépendants : ils ne se connaissent pas. Le calendrier ne fait que décider de
 * l'instant de départ de chacun ; c'est la seule donnée qui les relie, et elle est qualifiée
 * explicitement : un geste ne démarre pendant que l'autre main travaille que si la scène composée
 * reste sans interpénétration sur toute la fenêtre commune. Le chevauchement est donc une
 * propriété de la paire (« raccord »), jamais de la trajectoire d'un geste.
 *
 * Règles : une main n'exécute qu'un mouvement à la fois ; les pièces sont posées dans l'ordre du
 * scénario (la pose d'un geste suit celle du précédent d'au moins `PLACE_GAP`) ; un geste ne
 * démarre pas avant `START_GAP` après le précédent.
 */
export const START_GAP = 0.25;
export const PLACE_GAP = 0.2;
/** Entre le lâcher d'une main et la prise de l'autre sur la même pièce (relais), en secondes. */
export const RELAY_GAP = 0.1;
const STEP = 0.05;

export interface Calendar {
  starts: number[];
  total: number;
}

/** Calendrier bout à bout, sans chevauchement des gestes (les deux ouvertures partent ensemble). */
export function sequential(plan: ScenePlan): Calendar {
  const t = timeline(durations(plan));
  return { starts: t.start, total: t.total };
}

/**
 * Cherche, pour chaque geste, le plus tôt des départs admissibles dont la fenêtre commune avec les
 * éléments déjà placés est entièrement sans pénétration (balayage fin de la scène composée).
 */
export function schedule(
  scene: SceneSpec,
  plan: ScenePlan,
  floor?: FloorFrame
): Calendar {
  const durs = durations(plan);
  const sides = [0, 1, ...scene.pieces.map((p) => p.side)];
  const place = [
    plan.moves[0].dur,
    plan.moves[1].dur,
    ...plan.gestures.map((g) => g.t.place),
  ];
  const rel = [
    plan.moves[0].dur,
    plan.moves[1].dur,
    ...plan.gestures.map((g) => g.t.rel),
  ];
  const pick = [0, 0, ...plan.gestures.map((g) => g.t.pick)];
  const starts: number[] = [0, 0];
  for (let k = 2; k < durs.length; k += 1) {
    const sameArmEnd = starts.reduce(
      (m, s, j) => (sides[j] === sides[k] ? Math.max(m, s + durs[j]) : m),
      0
    );
    // La pose d'un geste suit celle du précédent (la première pièce n'a pas de précédent).
    const placeFloor =
      k > 2 ? starts[k - 1] + place[k - 1] + PLACE_GAP - place[k] : 0;
    // Relais : la prise suit le lâcher du geste repris, d'une marge.
    const again = scene.pieces[k - 2].again;
    const relay =
      again === undefined
        ? 0
        : starts[2 + again] + rel[2 + again] + RELAY_GAP - pick[k];
    const lowest = Math.max(
      k > 2 ? starts[k - 1] + START_GAP : 0,
      sameArmEnd,
      placeFloor,
      relay
    );
    const latest = Math.max(lowest, starts[k - 1] + durs[k - 1]);
    let chosen = latest;
    for (let s = lowest; s < latest - 1e-9; s += STEP) {
      const trialStarts = [...starts, s];
      const subScene: SceneSpec = {
        ...scene,
        pieces: scene.pieces.slice(0, k - 1),
      };
      const subPlan: ScenePlan = {
        moves: plan.moves,
        gestures: plan.gestures.slice(0, k - 1),
        starts: trialStarts,
      };
      const { total } = timeline(durations(subPlan), trialStarts);
      const layout = compose(subScene, subPlan);
      // Fenêtre commune : du départ du geste à sa fin, avec une marge.
      const w0 = Math.max(0, (s - 0.05) / total);
      const w1 = Math.min(1, (s + durs[k] + 0.05) / total);
      const r = sweepLayout(layout, { w0, w1, floor, limit: 0 });
      if (r.violations.length === 0) {
        chosen = s;
        break;
      }
    }
    starts.push(Math.round(chosen * 100) / 100);
  }
  const t = timeline(durs, starts);
  return { starts, total: t.total };
}
