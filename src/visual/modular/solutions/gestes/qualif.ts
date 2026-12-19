import {
  checkPose,
  sceneAt,
  type FloorFrame,
  type Violation,
} from '../diag/mecanique';
import type { Layout } from '../xf';
import { pointStep } from './contexte';

/**
 * PORT-3D-SOLUTIONS-001-R7 — qualification d'une construction complète.
 *
 * Balaye l'avancement `w` d'une fenêtre à pas adaptatif tel qu'aucun point d'aucune pièce (sommets
 * des boîtes orientées, bras compris) ne se déplace de plus de `pointStep` entre deux échantillons,
 * et cherche toute pénétration au-delà de `limit` à chaque échantillon. Avec `limit` = 0 et
 * `pointStep` = 0,04, la pénétration continue est bornée par 0,04 < PEN (0,05) : contrôle conservateur
 * du volume balayé. La construction étant une fonction pure de `w`, le même balayage couvre le
 * démontage (w décroissant) ; `reverse` le parcourt explicitement dans ce sens.
 */
export interface SweepOpts {
  w0?: number;
  w1?: number;
  floor?: FloorFrame;
  limit?: number;
  pointStep?: number;
  reverse?: boolean;
  /** Pas d'avancement maximal et minimal. */
  dwMax?: number;
  dwMin?: number;
}

export interface LayoutSweep {
  samples: number;
  violations: Violation[];
  maxPointStep: number;
}

export function sweepLayout(layout: Layout, o: SweepOpts = {}): LayoutSweep {
  const w0 = o.w0 ?? 0;
  const w1 = o.w1 ?? 1;
  const limit = o.limit ?? 0;
  const cap = o.pointStep ?? 0.04;
  const dwMax = o.dwMax ?? 0.01;
  const dwMin = o.dwMin ?? 1e-5;
  const dir = o.reverse ? -1 : 1;
  const start = o.reverse ? w1 : w0;
  const end = o.reverse ? w0 : w1;
  const violations: Violation[] = [];
  const at = (w: number): ReturnType<typeof sceneAt> => sceneAt(layout, w, 0);
  const check = (boxes: ReturnType<typeof sceneAt>, w: number): void => {
    violations.push(
      ...checkPose(
        boxes,
        w,
        { held: layout.probe(w).held, floor: o.floor },
        limit
      )
    );
  };
  let w = start;
  let prev = at(w);
  check(prev, w);
  let samples = 1;
  let maxPointStep = 0;
  let dw = dwMax;
  while ((end - w) * dir > 1e-12) {
    const next = dir > 0 ? Math.min(end, w + dw) : Math.max(end, w - dw);
    const boxes = at(next);
    const step = pointStep(prev, boxes);
    if (step > cap && dw > dwMin) {
      dw = Math.max(dwMin, dw / 2);
      continue;
    }
    maxPointStep = Math.max(maxPointStep, step);
    samples += 1;
    check(boxes, next);
    prev = boxes;
    w = next;
    if (step < cap / 2) dw = Math.min(dwMax, dw * 1.5);
  }
  return { samples, violations, maxPointStep };
}
