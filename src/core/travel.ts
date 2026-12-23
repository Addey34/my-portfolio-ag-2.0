import { replaceStoryHash } from '@/i18n';
import type { SmoothScroll } from './SmoothScroll';

/**
 * Suit un lien interne : défilement, adresse et focus.
 *
 * Le focus passe au titre de la destination, comme le ferait le navigateur sans
 * JavaScript. Sans cela, un lecteur d'écran resterait sur le lien, et la touche
 * Tab repartirait de l'en-tête.
 */
export function travel(scroll: SmoothScroll, hash: string): void {
  scroll.scrollTo(hash === '#top' ? 0 : hash);
  replaceStoryHash(hash);
  const title = document
    .querySelector(hash)
    ?.querySelector<HTMLElement>('h1, h2, h3');
  if (!title) return;
  title.tabIndex = -1;
  title.focus({ preventScroll: true });
}
