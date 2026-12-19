import { t } from '@/i18n';
import type { VisualDirector } from '@/visual/VisualDirector';
import type { VisualScene } from '@/visual/types';
import { SOLUTIONS_MODULAR } from '@/visual/modular/solutions/mode';
import { ludoraVariant } from '@/visual/modular/ludora/scene';
import { graineDeVisite } from '@/visual/modular/solutions/gestes/graine';

/** Les trois produits portent le numéro de leur étude de cas ; les autres pièces n'en ont pas. */
const PRODUCT_NUMBER: Partial<Record<VisualScene, string>> = {
  galaxy: '01',
  ludora: '02',
  magnotes: '03',
};

/**
 * Cartel de l'objet exposé : nom et intention de la sculpture visible.
 *
 * Il suit la scène du VisualDirector (aucune horloge propre) et ne change que
 * `data-i18n` et le texte : la bascule FR/EN réutilise la mécanique existante.
 */
export function initExhibitPlaque(visual: VisualDirector): () => void {
  const plaque = document.querySelector<HTMLElement>('.exhibit-plaque');
  const no = plaque?.querySelector<HTMLElement>('.exhibit-plaque__no');
  const name = plaque?.querySelector<HTMLElement>('.exhibit-plaque__name');
  const note = plaque?.querySelector<HTMLElement>('.exhibit-plaque__note');
  if (!plaque || !no || !name || !note) return () => undefined;

  let current: VisualScene | null = null;
  const root = document.documentElement;
  const show = (scene: VisualScene): void => {
    current = scene;
    // Parcours modulaire : Sélection est un distributeur, plus trois sceaux ; Galaxy est une table d'échelle,
    // mais le cartel garde le distributeur tant que la matière n'a pas rejoint la table (`data-gal-formed`).
    const tableReady = root.hasAttribute('data-gal-formed');
    // Ludora : la salle des règles (une note par jeu rejoué) une fois la matière de Galaxy arrivée (`data-lud-formed`).
    const roomReady = root.hasAttribute('data-lud-formed');
    // MagNotes : le « moteur de projections » une fois la matière de la salle des règles arrivée (`data-mag-formed`).
    const engineReady = root.hasAttribute('data-mag-formed');
    const key =
      scene === 'studies'
        ? 'aigen'
        : scene === 'contact'
          ? 'signature'
          : !SOLUTIONS_MODULAR
            ? scene
            : scene === 'selection' || (scene === 'galaxy' && !tableReady)
              ? 'rack'
              : scene === 'galaxy' || (scene === 'ludora' && !roomReady)
                ? root.hasAttribute('data-duo')
                  ? root.dataset.duoView === '1'
                    ? 'spiral'
                    : 'orbits'
                  : 'table'
                : scene === 'ludora' || (scene === 'magnotes' && !engineReady)
                  ? `salle${ludoraVariant(graineDeVisite())}`
                  : scene === 'magnotes'
                    ? 'moteur'
                    : scene;
    plaque.dataset.scene = scene;
    const awaiting =
      SOLUTIONS_MODULAR &&
      ((scene === 'galaxy' && !tableReady) ||
        (scene === 'ludora' && !roomReady));
    no.textContent =
      scene === 'galaxy' && SOLUTIONS_MODULAR && !tableReady
        ? ''
        : awaiting
          ? (PRODUCT_NUMBER.galaxy ?? '')
          : scene === 'magnotes' && SOLUTIONS_MODULAR && !engineReady
            ? (PRODUCT_NUMBER.ludora ?? '')
            : (PRODUCT_NUMBER[scene] ?? '');
    name.dataset.i18n = `plaque.${key}.name`;
    name.textContent = t(`plaque.${key}.name`);
    note.dataset.i18n = `plaque.${key}.note`;
    note.textContent = t(`plaque.${key}.note`);
  };
  const off = visual.onSceneChange(show);
  const watch = new MutationObserver(() => {
    if (
      current === 'galaxy' ||
      current === 'ludora' ||
      current === 'magnotes' ||
      current === 'studies' ||
      current === 'contact'
    )
      show(current);
  });
  if (SOLUTIONS_MODULAR)
    watch.observe(root, {
      attributes: true,
      attributeFilter: [
        'data-gal-formed',
        'data-duo',
        'data-duo-view',
        'data-lud-formed',
        'data-mag-formed',
        'data-aigen-formed',
        'data-aigen-gone',
        'data-sg-formed',
        'data-sg-gone',
        'data-contact-formed',
      ],
    });
  return () => {
    watch.disconnect();
    off();
  };
}
