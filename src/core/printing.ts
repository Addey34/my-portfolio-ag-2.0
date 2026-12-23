import { gsap } from 'gsap';

/**
 * L'impression. La feuille `styles/print.css` met le document en page ; ici, on
 * prépare la page, puis on la rend au lecteur comme il l'avait laissée.
 */
export function initPrinting(): void {
  let place = 0;
  let opened: HTMLDialogElement | null = null;
  window.addEventListener('beforeprint', () => {
    place = window.scrollY;
    // Un dossier ouvert s'imprimerait seul, devant des feuilles vides.
    opened = document.querySelector<HTMLDialogElement>('main dialog[open]');
    opened?.close();
  });
  // Sur papier, la page raccourcit et change de media queries : le navigateur
  // puis GSAP déplacent le lecteur. À l'image qui suit, tout est de nouveau
  // mesuré pour l'écran.
  window.addEventListener('afterprint', () =>
    gsap.ticker.add(() => {
      window.scrollTo(0, place);
      opened?.showModal();
    }, true)
  );
}
