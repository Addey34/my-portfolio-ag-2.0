/**
 * Vue montrée par la sculpture de MagNotes : 0 canevas, 1 statuts, 2 semaine.
 * La valeur est cyclique et rejoint sa cible par le plus court chemin, à
 * vitesse bornée : changer d'avis en route renverse le mouvement.
 */
const VIEW_COUNT = 3;
/** Durée d'une lecture (s), et avance prise pour que le vol finisse à l'heure. */
const READING = 8;
const FLIGHT = 0.6;
/** Début du cycle : le canevas, liens posés. */
const START = 6;
/** Vues parcourues par seconde. */
const SPEED = 0.62;

const wrap = (value: number, size: number): number =>
  ((value % size) + size) % size;

/** Vue de la lecture automatique à l'instant `time` (s). */
export const automaticView = (time: number): number =>
  Math.min(
    VIEW_COUNT - 1,
    Math.floor(wrap(time + START + FLIGHT, READING * VIEW_COUNT) / READING)
  );

/** Avance `value` vers `goal` pendant `dt` secondes. */
export function approachView(value: number, goal: number, dt: number): number {
  const delta =
    wrap(goal - value + VIEW_COUNT / 2, VIEW_COUNT) - VIEW_COUNT / 2;
  const step = SPEED * dt;
  if (Math.abs(delta) <= Math.max(step, 1e-4)) return goal;
  return wrap(value + Math.sign(delta) * step, VIEW_COUNT);
}
