import { CELL, MODULE_JOINT } from './journeyFormations';
import type { ShapeSpec } from './concepts/types';

/**
 * Liste des cubes d'une couronne du gyroscope, dans le plan xy de la couronne
 * (axe z), en unités monde. Source unique : la géométrie fusionnée de la Stack
 * (`partGeometry`) et les cubes libres de Solutions (`SolutionsMatter`) la
 * lisent, si bien que le passage de l'une aux autres ne change ni la forme ni
 * la position d'un seul cube.
 */
export type RingShape = Extract<ShapeSpec, { k: 'ring' }>;

export interface RingCube {
  /** `body` chaîne, `tooth` dent, `pin` axe vers l'anneau intérieur, `knuckle` articulation. */
  kind: 'body' | 'tooth' | 'pin' | 'knuckle';
  /** Distance au centre de la couronne (monde) et angle du cube autour de z (radians). */
  at: number;
  angle: number;
  /** Dimensions (monde) le long du rayon, de la tangente et de l'axe z. */
  sx: number;
  sy: number;
  sz: number;
}

const rad = (deg: number): number => (deg * Math.PI) / 180;

/** Cubes d'une couche de la couronne (`body`, `teeth` ou `joint`), dans l'ordre de la chaîne. */
export function ringCubes(shape: RingShape): RingCube[] {
  const { layer, r, n, cube, pods, knuckles, pins, pinFrom, pinTo } = shape;
  const radius = r * CELL;
  const side = cube * CELL - MODULE_JOINT;
  // Demi-ouverture réservée autour d'un module (1 cellule) ou d'une articulation.
  const clear = (angle: number): boolean =>
    [...pods, ...knuckles].some((deg) => {
      // Écart angulaire replié dans [0, π].
      const d = Math.abs(
        ((angle - rad(deg) + Math.PI * 3) % (Math.PI * 2)) - Math.PI
      );
      return d < (0.65 + cube / 2 + 0.05) / r;
    });
  const out: RingCube[] = [];
  for (let k = 0; layer !== 'joint' && k < n; k += 1) {
    const angle = (k / n) * Math.PI * 2;
    if (clear(angle)) continue;
    if (layer === 'body')
      out.push({
        kind: 'body',
        at: radius,
        angle,
        sx: side,
        sy: side,
        sz: side,
      });
    else if (k % 2 === 0) {
      const tooth = 0.42 * CELL - MODULE_JOINT;
      out.push({
        kind: 'tooth',
        at: radius + side / 2 + tooth / 2 + 0.01,
        angle,
        sx: tooth,
        sy: tooth,
        sz: tooth,
      });
    }
  }
  if (layer === 'body')
    for (const deg of pins) {
      const thick = 0.46 * CELL;
      out.push({
        kind: 'pin',
        at: ((pinFrom + pinTo) / 2) * CELL,
        angle: rad(deg),
        sx: (pinFrom - pinTo) * CELL,
        sy: thick,
        sz: thick,
      });
    }
  else if (layer === 'joint')
    for (const deg of knuckles) {
      const knuckle = 1.0 * CELL - MODULE_JOINT;
      out.push({
        kind: 'knuckle',
        at: radius,
        angle: rad(deg),
        sx: knuckle,
        sy: knuckle,
        sz: knuckle,
      });
    }
  return out;
}
