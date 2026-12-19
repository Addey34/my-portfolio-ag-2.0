import type { FloorFrame } from '../diag/mecanique';
import { schedule } from './calendrier';
import type { SceneSpec, ScenePlan } from './compose';
import type { GesturePlan, TransitPlan } from './geste';
import { planGesture, planMove } from './plan';

/**
 * PORT-3D-SOLUTIONS-001-R7 — planification hors ligne d'une prestation complète.
 *
 * Hors chemin de production. Chaque geste est planifié seul (son contexte ne contient que les
 * gestes antérieurs), puis le calendrier est qualifié pour la scène composée.
 */
export const floorOf = (scene: SceneSpec): FloorFrame | undefined =>
  scene.studioFloor === false
    ? undefined
    : {
        centreY: 0,
        extentH: scene.extent.h,
        scale: 1.22,
        pitch: scene.view.pitch + 0.06,
      };

export interface PlanReport {
  plan: ScenePlan;
  /** Essais nécessaires par élément (ouvertures, puis gestes). */
  attempts: number[];
}

export function planScene(
  scene: SceneSpec,
  options: { attempts?: number; log?: (line: string) => void } = {}
): PlanReport {
  const floor = floorOf(scene);
  const log = options.log ?? ((): void => undefined);
  const attempts: number[] = [];
  const moves: TransitPlan[] = [];
  for (const side of [0, 1] as const) {
    const r = planMove(scene, side, {
      attempts: options.attempts ?? 200,
      floor,
    });
    log(`ouverture ${side} ${r.plan ? 'OK' : 'ÉCHEC'} essais ${r.attempts}`);
    if (!r.plan) throw new Error(`ouverture ${side} sans plan`);
    moves.push(r.plan);
    attempts.push(r.attempts);
  }
  const gestures: GesturePlan[] = [];
  scene.pieces.forEach((_p, i) => {
    const r = planGesture(scene, i, {
      attempts: options.attempts ?? 400,
      floor,
    });
    log(`geste ${i} ${r.plan ? 'OK' : 'ÉCHEC'} essais ${r.attempts}`);
    if (!r.plan) throw new Error(`geste ${i} sans plan`);
    gestures.push(r.plan);
    attempts.push(r.attempts);
  });
  const base: ScenePlan = {
    moves: [moves[0], moves[1]],
    gestures,
  };
  const cal = schedule(scene, base, floor);
  log(
    `calendrier ${JSON.stringify(cal.starts)} total ${cal.total.toFixed(2)} s`
  );
  return { plan: { ...base, starts: cal.starts }, attempts };
}
