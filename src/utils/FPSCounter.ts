import { gsap } from 'gsap';

/**
 * Sonde de cadence, réservée au développement : ajouter `?fps` à l'adresse.
 * Elle compare les images du ticker commun à celles que la scène 3D a vraiment
 * dessinées, et signale donc un passage qui ralentit pendant qu'on le parcourt.
 */
export function mountFPSCounter(): void {
  const label = document.createElement('div');
  label.setAttribute('aria-hidden', 'true');
  label.style.cssText =
    'position:fixed;left:.5rem;bottom:.5rem;z-index:40;padding:.15rem .45rem;border-radius:.35rem;background:#000c;color:#9fe8c4;font:.7rem ui-monospace,monospace;pointer-events:none';
  document.body.append(label);
  let ticks = 0;
  let drawn = 0;
  let since = performance.now();
  gsap.ticker.add(() => {
    ticks++;
    const now = performance.now();
    if (now - since < 500) return;
    const perSecond = (count: number) =>
      Math.round((count * 1000) / (now - since));
    const scene = window.__journey?.stats();
    label.textContent =
      `${perSecond(ticks)} FPS` +
      (scene
        ? ` · 3D ${perSecond(scene.frames - drawn)} · ${scene.calls} appels · ×${scene.pixelRatio.toFixed(2)}`
        : '');
    ticks = 0;
    drawn = scene?.frames ?? 0;
    since = now;
  });
}
