import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { prefersReducedMotion } from '@/core/motion';

gsap.registerPlugin(ScrollTrigger);

const SEQUENCE_SELECTORS = [
  '#stack',
  '#freelance',
  '#projects-intro',
  '#contact',
];

/**
 * Révélations structurées par séquence narrative.
 *
 * Chaque section déroule son kicker, son idée puis ses preuves dans un rythme
 * commun. La coque du chapitre suit le défilement. Toutes les
 * animations restent limitées à transform/opacity et utilisent l’horloge GSAP.
 *
 * Si la page se lit déjà (`isRead`), le texte à l'écran ou déjà passé ne se
 * cache pas pour se révéler ensuite.
 */
export function initReveals(isRead: boolean): void {
  const reduced = prefersReducedMotion();
  const isStill: Check = (element) => reduced || (isRead && isReached(element));
  const handled = new Set<HTMLElement>();

  initIntroTitle(isStill);

  for (const selector of SEQUENCE_SELECTORS) {
    const section = document.querySelector<HTMLElement>(selector);
    if (!section) continue;
    const items = Array.from(
      section.querySelectorAll<HTMLElement>('[data-reveal]')
    ).filter((item) => !item.matches('[data-reveal-panel]'));
    items.forEach((item) => handled.add(item));
    // Les sections déjà animées au défilement restent synchrones au retour.
    if (selector === '#contact') revealSequence(section, items, isStill);
    else items.forEach(showImmediately);
  }

  const remaining = gsap.utils
    .toArray<HTMLElement>('[data-reveal]')
    .filter((item) => !handled.has(item));
  const still = remaining.filter(isStill);
  still.forEach(showImmediately);
  revealOnScroll(remaining.filter((item) => !still.includes(item)));
}

type Check = (element: Element) => boolean;

/** À l'écran, ou plus haut dans la page. */
const isReached: Check = (element) =>
  element.getBoundingClientRect().top < innerHeight;

function initIntroTitle(isStill: Check): void {
  const title = document.querySelector<HTMLElement>('.intro__title');
  if (!title) return;
  if (isStill(title)) {
    gsap.set(title, { opacity: 1, y: 0, scale: 1 });
    return;
  }

  ScrollTrigger.create({
    trigger: title,
    start: 'top 82%',
    once: true,
    onEnter: () => {
      gsap.to(title, {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 1.15,
        ease: 'power3.out',
        onComplete: () => {
          title.style.willChange = 'auto';
        },
      });
    },
  });
}

function revealSequence(
  section: HTMLElement,
  items: HTMLElement[],
  isStill: Check
): void {
  if (items.length === 0) return;
  if (isStill(section)) {
    items.forEach(showImmediately);
    return;
  }

  gsap.set(items, { opacity: 0, y: 30, scale: 0.988 });
  ScrollTrigger.create({
    trigger: section,
    start: 'top 76%',
    once: true,
    onEnter: () => {
      gsap.to(items, {
        opacity: 1,
        y: 0,
        scale: 1,
        duration: 0.95,
        ease: 'power3.out',
        stagger: 0.1,
        onComplete: () => items.forEach(finishReveal),
      });
    },
  });
}

function revealOnScroll(items: HTMLElement[]): void {
  if (items.length === 0) return;
  ScrollTrigger.batch(items, {
    start: 'top 85%',
    once: true,
    onEnter: (batch) => {
      gsap.to(batch, {
        opacity: 1,
        y: 0,
        duration: 0.85,
        ease: 'power3.out',
        stagger: 0.07,
        onComplete: () =>
          batch.forEach((item) => finishReveal(item as HTMLElement)),
      });
    },
  });
}

function showImmediately(item: HTMLElement): void {
  item.classList.add('is-revealed');
  item.style.opacity = '1';
  item.style.transform = 'none';
  item.style.willChange = 'auto';
}

function finishReveal(item: HTMLElement): void {
  item.classList.add('is-revealed');
  item.style.willChange = 'auto';
}
