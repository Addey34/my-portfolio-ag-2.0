import { clamp01, type PieceId, type Story } from './story';

/** Écart à la pose d'auteur pendant un passage. */
export interface Gesture {
  /** Déplacement, en rayons de la pièce : vers la droite et vers le haut. */
  x: number;
  y: number;
  /** Rotations ajoutées (radians). */
  pitch: number;
  yaw: number;
  roll: number;
  /** Rotation de la pièce sur son propre axe (radians). */
  spin: number;
}

interface Crossing {
  /** Où va la pièce quittée. */
  exit: Partial<Gesture>;
  /** D'où vient la suivante. */
  enter: Partial<Gesture>;
}

/**
 * Un geste par passage, nommé par le chapitre où il mène. La pièce quittée
 * l'entame et la suivante l'achève : la vitesse ne casse pas au changement.
 *
 * Aucun geste ne pousse vers la gauche : c'est la colonne de lecture.
 */
const CROSSINGS: Record<Exclude<PieceId, 'top'>, Crossing> = {
  // La médaille se retourne : le monogramme montre sa tranche, puis le cadran.
  intro: { exit: { yaw: 1.5 }, enter: { yaw: -1.5 } },
  // L'ascenseur : le cadran monte et la baie le suit.
  stack: { exit: { y: 1.1, pitch: -0.8 }, enter: { y: -1.2 } },
  // La grue : la baie descend, le portique est déposé d'en haut.
  freelance: { exit: { y: -1, yaw: 0.6 }, enter: { y: 1.2, roll: 0.16 } },
  // La navette : elle file vers la droite et en revient avec le métier.
  'projects-intro': {
    exit: { x: 1.5, yaw: 0.7 },
    enter: { x: 1.5, yaw: -0.9 },
  },
  // Le tourbillon : les fils s'enroulent, les bras de la galaxie se déploient.
  galaxy: { exit: { x: 0.3, roll: 1.3 }, enter: { spin: -2.8 } },
  // La toupie : le disque se couche, le plateau de jeu tourne et se pose.
  ludora: { exit: { pitch: -1.1, spin: 1.6 }, enter: { yaw: -2.7 } },
  // La pousse : le plateau s'éloigne, l'arbre sort du sol.
  magnotes: { exit: { yaw: 1.6, y: 0.5 }, enter: { y: -0.85, yaw: -0.5 } },
  // La page : l'arbre redescend, l'image s'ouvre depuis son bord droit.
  imagegeneratorlocal: {
    exit: { y: -0.85, yaw: 0.5 },
    enter: { x: 0.8, yaw: 1.4 },
  },
  // La bascule : l'image tombe en arrière, la loupe se rabat sur son bras.
  opensource: {
    exit: { y: -0.4, pitch: -1.35 },
    enter: { x: 0.15, y: 0.6, roll: -1.1 },
  },
  // La lettre : la loupe s'écarte, l'enveloppe tombe en planant.
  contact: {
    exit: { x: 1.2, roll: -0.6 },
    enter: { y: 1.3, roll: -0.5, yaw: 0.6 },
  },
};

/** Pose d'auteur : aucun écart. */
export const STILL: Readonly<Gesture> = {
  x: 0,
  y: 0,
  pitch: 0,
  yaw: 0,
  roll: 0,
  spin: 0,
};
const AXES = Object.keys(STILL) as (keyof Gesture)[];

/** Départ immobile, vitesse la plus grande au changement de pièce. */
const swing = (away: number): number =>
  1 - Math.cos((clamp01(away) * Math.PI) / 2);

/**
 * Geste de la pièce montrée. Pure fonction du récit : remonter la page rejoue
 * le même mouvement à l'envers, et une pièce au repos n'en garde rien.
 */
export function gestureAt(
  story: Pick<Story, 'piece' | 'next' | 'arrival' | 'departure'>
): Readonly<Gesture> {
  const { piece, next, arrival, departure } = story;
  if (arrival >= 1 && departure >= 1) return STILL;
  const enter = piece === 'top' ? undefined : CROSSINGS[piece].enter;
  const exit = next === 'top' ? undefined : CROSSINGS[next].exit;
  const coming = swing(1 - arrival);
  const going = swing(1 - departure);
  const gesture = { ...STILL };
  for (const axis of AXES)
    gesture[axis] = (enter?.[axis] ?? 0) * coming + (exit?.[axis] ?? 0) * going;
  return gesture;
}
