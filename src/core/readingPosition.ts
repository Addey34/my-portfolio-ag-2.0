import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { SmoothScroll } from '@/core/SmoothScroll';

/** Gestes par lesquels le visiteur prend la main sur la page. */
const GESTURES = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
/** Fin de l'installation : dernières polices posées, volets repliés (ms). */
const SETTLED_MS = 1000;
const PATIENCE_MS = 20_000;

const pixels = (value: string): number => Number.parseFloat(value) || 0;

/** Distance au haut de l'écran après un saut natif vers l'ancre. */
const anchorOffset = (element: Element): number =>
  pixels(getComputedStyle(element).scrollMarginTop) +
  pixels(getComputedStyle(document.documentElement).scrollPaddingTop);

function moveBy(scroll: SmoothScroll, distance: number): void {
  if (Math.abs(distance) <= 1) return;
  scroll.scrollTo(Math.round(window.scrollY + distance), 0, {
    immediate: true,
  });
  ScrollTrigger.update();
}

/** Premier texte entièrement visible à l'écran. */
function visibleText(): Element | undefined {
  return [
    ...document.querySelectorAll('main :is(h1, h2, h3, p, a, button)'),
  ].find((element) => {
    const { top, bottom } = element.getBoundingClientRect();
    return top >= 0 && bottom <= innerHeight && bottom > top;
  });
}

/**
 * Applique un changement de mise en page sans déplacer le texte que le
 * visiteur a sous les yeux. En haut de page, il n'y a rien à retenir.
 */
export function preserveReading(
  scroll: SmoothScroll,
  change: () => void
): void {
  const marker = window.scrollY > 1 ? visibleText() : undefined;
  const top = marker?.getBoundingClientRect().top ?? 0;
  change();
  if (marker) moveBy(scroll, marker.getBoundingClientRect().top - top);
}

/**
 * Tient la position de lecture pendant que la page s'installe : les polices et
 * les fiches repliées changent la hauteur des chapitres déjà passés. WebKit
 * n'ancre pas le défilement, et Chrome y renonce dans plusieurs cas.
 *
 * - Une arrivée sur une ancre y reste calée jusqu'au premier mouvement.
 * - Ensuite, le texte au centre de l'écran garde sa place.
 *
 * Suivi sur l'horloge unique, sans écouteur de défilement.
 */
export function holdArrival(scroll: SmoothScroll, root: HTMLElement): void {
  const [navigation] = performance.getEntriesByType(
    'navigation'
  ) as PerformanceNavigationTiming[];
  // Au retour ou au rechargement, le navigateur restaure lui-même la position.
  const section =
    navigation?.type === 'navigate' && location.hash.length > 1
      ? document.getElementById(location.hash.slice(1))
      : null;
  let target = section && root.contains(section) ? section : null;
  let anchor: { element: Element; top: number } | undefined;
  let lastY = window.scrollY;
  /** Place du chapitre visé dans la page : seule la mise en page la change. */
  let place = Number.NaN;

  const capture = () => {
    lastY = window.scrollY;
    // Tout en haut, l'accueil peut encore bouger : la page, elle, n'avance pas.
    const element =
      lastY > 1
        ? document.elementFromPoint(innerWidth / 2, innerHeight / 2)
        : null;
    anchor = element?.closest('main')
      ? { element, top: element.getBoundingClientRect().top + lastY }
      : undefined;
  };
  const align = () => {
    if (!target) return;
    const { top } = target.getBoundingClientRect();
    const isSamePlace = Math.abs(top + window.scrollY - place) <= 1;
    // Le chapitre n'a pas bougé, mais la page a défilé : une recherche ou un
    // lecteur d'écran vient d'emmener le visiteur ailleurs, sans geste.
    if (isSamePlace && Math.abs(window.scrollY - lastY) > 2) {
      target = null;
      capture();
      return;
    }
    place = top + window.scrollY;
    moveBy(scroll, top - anchorOffset(target));
    lastY = window.scrollY;
  };
  const follow = () => {
    if (window.scrollY === lastY) return;
    // Un déplacement qui n'est pas le saut vers l'ancre vient du visiteur.
    if (
      target &&
      Math.abs(target.getBoundingClientRect().top - anchorOffset(target)) > 2
    )
      target = null;
    capture();
  };
  const keep = () => {
    if (target) {
      align();
      return;
    }
    // Un trajet lissé vise déjà sa destination et la mesure de nouveau à l'arrivée.
    if (scroll.lenis?.isScrolling !== 'smooth' && anchor?.element.isConnected)
      moveBy(
        scroll,
        anchor.element.getBoundingClientRect().top + window.scrollY - anchor.top
      );
    capture();
  };

  const abort = new AbortController();
  const { signal } = abort;
  for (const gesture of GESTURES)
    window.addEventListener(gesture, () => (target = null), {
      passive: true,
      signal,
    });
  for (const event of ['hashchange', 'popstate'])
    window.addEventListener(event, () => (target = null), { signal });
  const size = new ResizeObserver(keep);
  size.observe(root);
  gsap.ticker.add(follow);
  // Un rafraîchissement remet un instant le défilement à zéro pour mesurer.
  ScrollTrigger.addEventListener('refresh', align);
  const end = () => {
    if (signal.aborted) return;
    abort.abort();
    size.disconnect();
    gsap.ticker.remove(follow);
    ScrollTrigger.removeEventListener('refresh', align);
  };
  const loaded = new Promise<void>((resolve) => {
    if (document.readyState === 'complete') resolve();
    else
      window.addEventListener('load', () => resolve(), { once: true, signal });
  });
  void Promise.all([loaded, document.fonts.ready]).then(() =>
    window.setTimeout(end, SETTLED_MS)
  );
  window.setTimeout(end, PATIENCE_MS);
  align();
  capture();
}
