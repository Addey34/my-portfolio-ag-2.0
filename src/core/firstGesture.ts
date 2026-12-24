/** Gestes par lesquels le visiteur prend la main sur la page. */
export const GESTURES = [
  'wheel',
  'touchstart',
  'pointerdown',
  'keydown',
] as const;

let acted = false;
for (const gesture of GESTURES)
  window.addEventListener(gesture, () => (acted = true), {
    once: true,
    passive: true,
  });

/**
 * Le visiteur a-t-il déjà pris la main ? Le premier script (main.ts) charge ce
 * module : un chapitre se lit et se fait défiler avant l'arrivée de l'application.
 */
export const hasActed = (): boolean => acted;
