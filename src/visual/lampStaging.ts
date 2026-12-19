/**
 * Mise en scène de la suspension : présence au héros et entrée lumineuse. Tout
 * est dérivé d'un rapprochement de la lampe vers la caméra — la perspective fait
 * l'agrandissement, la lumière, les ombres et les matières restent celles de la
 * finition optique — et d'une rampe de lumière jouée une seule fois.
 */

export interface Placement {
  x: number;
  y: number;
  z: number;
}

/**
 * Rapproche la lampe de la caméra pour agrandir sa projection de `scale`, autour
 * de son point d'attache projeté. `lift` remonte ce point (unités à la
 * profondeur de repos).
 */
export function stagedPlacement(
  rest: Placement,
  cameraZ: number,
  scale: number,
  lift: number
): Placement {
  return {
    x: rest.x / scale,
    y: (rest.y + lift) / scale,
    z: cameraZ - (cameraZ - rest.z) / scale,
  };
}

/** Composition de la présence : échelle projetée et remontée en fraction de la hauteur visible. */
export function presenceComposition(compact: boolean): {
  scale: number;
  liftFraction: number;
} {
  return compact
    ? { scale: 1.4, liftFraction: 0.04 }
    : { scale: 1.45, liftFraction: 0.035 };
}

/** Durée de l'entrée lumineuse, jouée en parallèle du contenu déjà accessible. */
export const INTRO_MS = 2600;

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const easeOutCubic = (t: number): number => 1 - (1 - clamp01(t)) ** 3;
const easeInOutCubic = (t: number): number => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
};

export interface IntroState {
  /** Échelle projetée supplémentaire, 1 au repos. */
  scale: number;
  /** Facteur commun des lumières de la lampe, 1 au repos. */
  light: number;
  /** Angle d'oscillation autour du point d'attache, en radians. */
  swing: number;
}

/**
 * Allumage : la bobine chauffe, la lumière dépasse brièvement son régime
 * nominal, la lampe se pose en oscillant autour de son point d'attache, puis
 * tout revient exactement à la pose de repos.
 */
export function introState(elapsedMs: number, compact: boolean): IntroState {
  const t = Math.max(0, elapsedMs);
  if (t >= INTRO_MS) return { scale: 1, light: 1, swing: 0 };
  const seconds = t / 1000;
  const warm = easeOutCubic(t / 1100);
  const overshoot = Math.sin(Math.PI * clamp01((t - 250) / 1500)) ** 2;
  return {
    scale: 1 + (compact ? 0.16 : 0.3) * (1 - easeInOutCubic(t / INTRO_MS)),
    light: (0.1 + 0.9 * warm) * (1 + 0.3 * overshoot),
    swing:
      0.09 *
      Math.exp(-1.7 * seconds) *
      Math.cos((2 * Math.PI * seconds) / 2.3) *
      (1 - easeInOutCubic((t - 1800) / (INTRO_MS - 1800))),
  };
}

/** Avant le départ de l'entrée : lampe éteinte, à l'échelle de départ. */
export const introRest = (compact: boolean): IntroState =>
  introState(0, compact);
