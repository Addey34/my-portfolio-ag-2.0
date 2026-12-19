import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { prefersReducedMotion } from '@/core/motion';

gsap.registerPlugin(ScrollTrigger);

interface SmoothScrollOptions {
  duration?: number;
  immediate?: boolean;
}

/**
 * SmoothScroll — le cœur anti-jank du site.
 *
 * Principe : on ne lie JAMAIS une animation à l'événement `scroll` (irrégulier,
 * en retard, deltas énormes en scroll rapide). À la place :
 *
 *   1. Lenis intercepte le scroll et le LISSE (lerp par frame). Un coup de molette
 *      brutal devient une interpolation douce → plus de saccade.
 *   2. UNE SEULE horloge — le ticker GSAP — pilote tout : elle avance Lenis, qui
 *      notifie ScrollTrigger. Les rendus Canvas s'abonnent à ce même ticker (voir main.ts).
 *      Un seul requestAnimationFrame pour scroll + animations + 3D = zéro contention.
 *   3. En `prefers-reduced-motion`, on n'active pas Lenis : scroll natif, instantané.
 *
 * C'est le pattern de référence des portfolios primés (Awwwards) fait proprement.
 */
export class SmoothScroll {
  readonly lenis: Lenis | null;
  private readonly tick: (time: number) => void;

  constructor() {
    if (prefersReducedMotion()) {
      // Pas de smooth-scroll imposé : on laisse le navigateur gérer.
      this.lenis = null;
      this.tick = () => {};
      // ScrollTrigger doit tout de même suivre le scroll natif.
      ScrollTrigger.refresh();
      return;
    }

    this.lenis = new Lenis({
      // Durée du lerp : plus haut = plus « lourd »/cinématique, plus bas = réactif.
      lerp: 0.1,
      wheelMultiplier: 1,
      smoothWheel: true,
    });

    // Chaque déplacement lissé de Lenis met à jour les ScrollTrigger — synchro parfaite.
    this.lenis.on('scroll', ScrollTrigger.update);

    // Le ticker GSAP devient la boucle maîtresse. lagSmoothing(0) évite les sauts
    // après un onglet en arrière-plan. `time` est en secondes → Lenis attend des ms.
    this.tick = (time: number) => {
      const lenis = this.lenis;
      if (!lenis) return;
      lenis.raf(time * 1000);
      // Garde-fou (molette) : Lenis ne finit son lerp que si round(valeur) === round(cible). Pour une
      // cible exactement en demi-pixel (ex. 355,5), la valeur approche par le bas et n'y arrive qu'après
      // plusieurs secondes. À moins de 0,75 px de la cible, on conclut le défilement. Les défilements
      // programmés (cible = valeur animée, écart nul) sont déjà arrondis par `scrollTo`.
      const gap = Math.abs(lenis.targetScroll - lenis.animatedScroll);
      if (
        lenis.isScrolling === 'smooth' &&
        lenis.targetScroll % 1 !== 0 &&
        gap > 0 &&
        gap < 0.75
      ) {
        lenis.scrollTo(Math.round(lenis.targetScroll), { immediate: true });
      }
    };
    gsap.ticker.add(this.tick);
    gsap.ticker.lagSmoothing(0);
  }

  /**
   * Défilement vers une cible (sélecteur, offset numérique ou élément).
   * Avec Lenis : animé et lissé. En reduced-motion (Lenis absent) : saut natif
   * instantané via `scrollIntoView`/`scrollTo` — la navigation reste fonctionnelle.
   */
  scrollTo(
    target: string | number | HTMLElement,
    offset = 0,
    options: SmoothScrollOptions = {}
  ): void {
    if (this.lenis) {
      // Un dépliant peut changer la hauteur avant le ResizeObserver de Lenis.
      // Rafraîchir sa limite avant un saut évite de tronquer la destination.
      this.lenis.resize();
      // Cible entière : le navigateur arrondit la position, et une cible en demi-pixel
      // (ex. 15402,5) laisserait l'animation de Lenis « en cours » sans jamais l'atteindre.
      const element =
        typeof target === 'string'
          ? document.querySelector<HTMLElement>(target)
          : target instanceof HTMLElement
            ? target
            : null;
      if (element) {
        this.scrollToElement(this.lenis, element, offset, options);
      } else {
        this.lenis.scrollTo(target, { offset, ...options });
      }
      return;
    }
    if (typeof target === 'number') {
      window.scrollTo({ top: target });
      return;
    }
    const el =
      typeof target === 'string' ? document.querySelector(target) : target;
    if (el instanceof HTMLElement) el.scrollIntoView({ block: 'start' });
  }

  /**
   * Défilement lissé vers un élément. La page peut s'allonger pendant le trajet
   * (ressources et sculptures chargées après un accès rapide) : la cible,
   * calculée au départ, serait alors trop haute. À l'arrivée, on mesure de
   * nouveau et on reprend jusqu'à trois fois. Une interruption par le visiteur
   * annule le trajet de Lenis, donc aucun rattrapage n'a lieu.
   */
  private scrollToElement(
    lenis: Lenis,
    element: HTMLElement,
    offset: number,
    options: SmoothScrollOptions,
    attempt = 0
  ): void {
    const top = element.getBoundingClientRect().top;
    lenis.scrollTo(Math.round(top + lenis.animatedScroll + offset), {
      ...options,
      onComplete: () => {
        if (attempt >= 3) return;
        lenis.resize();
        const drift = element.getBoundingClientRect().top + offset;
        // Cible sous le bas de page (dernière section courte) : rien à rattraper.
        const reachable = drift < 0 || lenis.animatedScroll < lenis.limit - 1;
        if (Math.abs(drift) > 2 && reachable)
          this.scrollToElement(lenis, element, offset, options, attempt + 1);
      },
    });
  }

  destroy(): void {
    gsap.ticker.remove(this.tick);
    this.lenis?.destroy();
  }
}
