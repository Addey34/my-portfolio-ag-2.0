import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { prefersReducedMotion } from '@/core/motion';
import { COLUMN_MIN_WIDTH } from '@/visual/journey/layout';

gsap.registerPlugin(ScrollTrigger);

const CONFIG = {
  heroParallax: 20,
  heroFade: 0.18,
};

/**
 * Montage global du scroll : progression lisible, profondeur douce et sorties
 * nettes. Le monde 3D actif reçoit sa progression depuis VisualDirector.
 */
export function initScrollScenes(): void {
  initScrollProgress();

  if (prefersReducedMotion()) return;

  const heroInner = document.querySelector<HTMLElement>('.hero__inner');
  if (heroInner) {
    // En bande, la sculpture précède le texte : les deux défilent ensemble.
    gsap.matchMedia().add(`(min-width: ${COLUMN_MIN_WIDTH}px)`, () => {
      // Une couche par bouton et pour le statut : sinon, survoler un bouton fait
      // redessiner ses voisins le temps de la transition, et le statut saute.
      const neighbours = heroInner.querySelectorAll<HTMLElement>(
        '.hero__cta, .hero__status'
      );
      const prepare = () => {
        heroInner.style.willChange = 'transform, opacity';
        for (const item of neighbours) item.style.willChange = 'transform';
      };
      const release = () => {
        heroInner.style.removeProperty('will-change');
        for (const item of neighbours) item.style.removeProperty('will-change');
      };
      gsap.to(heroInner, {
        yPercent: -CONFIG.heroParallax,
        opacity: CONFIG.heroFade,
        ease: 'none',
        scrollTrigger: {
          trigger: '#top',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
          onRefresh: (self) => (self.progress < 1 ? prepare() : release()),
          onEnterBack: prepare,
          onLeave: release,
        },
      });
      return release;
    });
  }
  // Entrées et sorties des autres actes : voir SectionTransitions.
}

/** Barre de progression du bas de page : `transform` seul, piloté par ScrollTrigger. */
function initScrollProgress(): void {
  const bar = document.querySelector<HTMLElement>('.scroll-progress__bar');
  if (!bar) return;
  ScrollTrigger.create({
    trigger: '#scroll-root',
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      bar.style.transform = `scaleX(${self.progress.toFixed(4)})`;
    },
  });
}
