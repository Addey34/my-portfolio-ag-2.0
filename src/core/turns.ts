/** Rend la main au navigateur : affichage et gestes passent avant la suite. */
export const nextTask = (delay = 0): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, delay));

/** Attend l'image en cours. Un onglet masqué n'en dessine pas. */
export const nextFrame = (): Promise<void> =>
  document.hidden
    ? nextTask()
    : new Promise((resolve) =>
        requestAnimationFrame(() => setTimeout(resolve))
      );

/** Un onglet masqué trop tôt n'annonce jamais sa première image (ms). */
const PATIENCE_MS = 3000;

/**
 * Attend que la première image soit à l'écran, et pas seulement calculée :
 * d'ici là, la carte graphique ferait attendre toute autre demande.
 */
export const firstPaint = (): Promise<void> =>
  Promise.race([
    document.hidden ? nextTask() : nextTask(PATIENCE_MS),
    new Promise<void>((resolve) =>
      new PerformanceObserver((list, observer) => {
        if (!list.getEntriesByName('first-contentful-paint').length) return;
        observer.disconnect();
        resolve();
      }).observe({ type: 'paint', buffered: true })
    ),
  ]);
