import { prefersReducedMotion } from '@/core/motion';
import type { SmoothScroll } from '@/core/SmoothScroll';
import { COLUMN_MIN_WIDTH } from '@/visual/journey/layout';

/**
 * Scroll « intelligent » : l'effet diaporama sans hijack.
 *
 * Principe : chaque chapitre a un point d'accroche (sa section centrée dans le
 * viewport). Quand le défilement S'ARRÊTE À PROXIMITÉ d'un point (zone de
 * ~22 % du viewport), la page glisse doucement pour caler le chapitre — comme
 * une diapositive qui clique en place. Hors zone : scroll totalement libre.
 *
 * Garde-fous délibérés :
 *  - On n'aimante JAMAIS pendant que l'utilisateur bouge : uniquement une fois
 *    le scroll posé (~150 ms d'immobilité). Un coup de molette pendant la
 *    glissade la reprend immédiatement (comportement natif de Lenis).
 *  - Glissade courte (≤ 0,75 s) et cooldown : pas de ping-pong, pas de lutte.
 *  - Le clavier passe avant : on n'aimante pas si l'élément focalisé, lien ou
 *    champ de saisie, devait sortir de l'écran.
 *  - En `prefers-reduced-motion` (Lenis absent) : rien n'est installé.
 *
 * Invariants : `update(time)` est appelé par la boucle maîtresse (ticker GSAP
 * unique) — aucun écouteur scroll, aucune horloge propre.
 */
const ZONE = 0.22; // fraction du viewport autour d'un point d'accroche
const SETTLE_MS = 180; // immobilité requise avant d'aimanter
const MOBILE_ZONE = 0.32;
const COOLDOWN_MS = 760; // délai minimal entre deux glissades
const MIN_DIST = 8; // px — déjà calé, on ne bouge pas
const EASE = (t: number): number => 1 - Math.pow(1 - t, 3);

export class ScrollChoreographer {
  private readonly onResize = () => {
    this.dirty = true;
  };
  private targets: number[] = [];
  private dirty = true;
  private docHeight = 0;
  private lastScroll = -1;
  private settleAt = 0;
  private lastSnapAt = 0;
  private evaluated = false;

  constructor(private readonly scroll: SmoothScroll) {
    if (!this.scroll.lenis || prefersReducedMotion()) return;
    window.addEventListener('resize', this.onResize, { passive: true });
  }

  /** Appelé une fois par frame par la boucle maîtresse (ticker GSAP). */
  update(time: number): void {
    const lenis = this.scroll.lenis;
    if (!lenis) return;

    // En mouvement : on n'évalue RIEN (aucune lecture de layout par frame —
    // `scrollHeight` après les écritures de styles forcerait un reflow).
    const y = lenis.scroll;
    if (Math.abs(y - this.lastScroll) > 0.4) {
      this.lastScroll = y;
      this.settleAt = time;
      this.evaluated = false;
      return;
    }
    if (this.evaluated) return;
    if (time - this.settleAt < SETTLE_MS) return;
    this.evaluated = true; // une seule décision par arrêt de scroll
    if (time - this.lastSnapAt < COOLDOWN_MS) return;

    // Un changement de hauteur du document (fonts, i18n…) invalide les points.
    const docHeight = document.documentElement.scrollHeight;
    if (this.dirty || docHeight !== this.docHeight) {
      this.docHeight = docHeight;
      this.collect();
    }
    if (this.targets.length === 0) return;

    let best = -1;
    let bestDist = Infinity;
    for (const target of this.targets) {
      const dist = Math.abs(target - y);
      if (dist < bestDist) {
        bestDist = dist;
        best = target;
      }
    }
    const zone = window.innerWidth < COLUMN_MIN_WIDTH ? MOBILE_ZONE : ZONE;
    if (
      best < 0 ||
      bestDist < MIN_DIST ||
      bestDist > window.innerHeight * zone ||
      this.hidesFocus(best - y)
    ) {
      return;
    }

    this.lastSnapAt = time;
    lenis.scrollTo(Math.round(best), { duration: 0.68, easing: EASE });
  }

  /** Vrai si un recalage de `shift` pixels sort de la vue l'élément focalisé. */
  private hidesFocus(shift: number): boolean {
    const focused = document.activeElement;
    if (!focused?.matches('main :focus-visible')) return false;
    const { top, bottom } = focused.getBoundingClientRect();
    // Ces marges réservent la place des barres fixes.
    const page = getComputedStyle(document.documentElement);
    const from = (Number.parseFloat(page.scrollPaddingTop) || 0) - 2;
    const to =
      window.innerHeight -
      (Number.parseFloat(page.scrollPaddingBottom) || 0) +
      2;
    const seen = (moved: number) => top - moved >= from && bottom - moved <= to;
    return seen(0) && !seen(shift);
  }

  destroy(): void {
    window.removeEventListener('resize', this.onResize);
  }

  /**
   * Points d'accroche. En colonne, un chapitre plus court que l'écran se centre ;
   * un chapitre plus long ne s'aimante qu'à son début, le reste se lit librement.
   * Dans un cadre étroit, son début porte la bande de la sculpture : c'est lui
   * que l'on cale.
   */
  private collect(): void {
    this.dirty = false;
    const viewport = window.innerHeight;
    const width = window.innerWidth;
    const max = Math.max(0, this.docHeight - viewport);
    this.targets = [];
    for (const section of document.querySelectorAll<HTMLElement>(
      '#intro, #stack, #freelance, #projects-intro, .chapter, .chapter__beat--outcome, #studies, #opensource, #contact'
    )) {
      const rect = section.getBoundingClientRect();
      let target = rect.top + window.scrollY;
      if (section.classList.contains('chapter__beat--outcome')) {
        // En dessous, les preuves d'un projet ont leur propre point.
        if (width >= COLUMN_MIN_WIDTH) continue;
        target -= Math.max(72, viewport * 0.08);
      } else if (
        width >= COLUMN_MIN_WIDTH &&
        rect.height < viewport &&
        !section.matches('#projects-intro, #studies, #opensource')
      )
        target -= (viewport - rect.height) / 2;
      this.targets.push(Math.min(Math.max(target, 0), max));
    }
  }
}
