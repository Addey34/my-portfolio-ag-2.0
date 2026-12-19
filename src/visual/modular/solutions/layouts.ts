import { compose } from './gestes/compose';
import { graineDeVisite } from './gestes/graine';
import { OUVRAGES, varianteIndex, type Variante } from './gestes/registre';
import { SHAPE_IDS, type Layout } from './xf';

export * from './xf';

/**
 * PORT-3D-SOLUTIONS-001-R11 — réalisations de Solutions, chemin de production.
 *
 * Les quatre prestations sont composées par les gestes indépendants (`gestes/`) à partir de plans
 * figés et qualifiés ; l'ouvrage de chaque prestation est choisi une fois par visite (`graine.ts`).
 * Aucune trajectoire n'est calculée à l'exécution : une prestation sans plan est une erreur.
 */

/** Variante retenue pour une prestation durant cette visite (graine stable). */
export function varianteChoisie(id: string): Variante | undefined {
  const o = OUVRAGES.find((q) => q.id === id);
  return o?.variants[varianteIndex(graineDeVisite(), id, o.variants.length)];
}

/**
 * Liste paresseuse : un scénario n'est planifié (compilé) qu'au premier accès,
 * puis mémorisé. Planifier les huit réalisations au chargement bloquerait le fil
 * principal plus d'une seconde ; le préchauffage en temps mort (`warmLayouts`)
 * les prépare avant que l'on arrive à Solutions.
 */
function lazyLayouts(build: (id: string) => Layout): readonly Layout[] {
  const cache: (Layout | undefined)[] = [];
  const get = (index: number): Layout =>
    (cache[index] ??= build(SHAPE_IDS[index]));
  return new Proxy(SHAPE_IDS as unknown as Layout[], {
    get(target, prop, receiver) {
      if (typeof prop === 'string' && /^\d+$/.test(prop)) {
        const index = Number(prop);
        return index < SHAPE_IDS.length ? get(index) : undefined;
      }
      return Reflect.get(target, prop, receiver) as unknown;
    },
  });
}

/** Réalisation large : le plan figé de la variante choisie. */
export const LAYOUTS: readonly Layout[] = lazyLayouts((id) => {
  const v = varianteChoisie(id);
  if (!v?.planWide)
    throw new Error(`Solutions : aucun plan qualifié pour ${id}`);
  return compose(v.wide, v.planWide);
});

/** Réalisation pour cadres étroits (portrait), même ouvrage resserré. */
export const COMPACT_LAYOUTS: readonly Layout[] = lazyLayouts((id) => {
  const v = varianteChoisie(id);
  if (!v?.planNarrow)
    throw new Error(`Solutions : aucun plan qualifié (étroit) pour ${id}`);
  return compose(v.narrow, v.planNarrow);
});

/**
 * Prépare les réalisations en temps mort, une par créneau, pour que la première
 * arrivée à Solutions ne paie pas la planification. Idempotent ; sans effet
 * hors navigateur.
 */
let warming = false;
export function warmLayouts(narrow: boolean): void {
  if (warming || typeof window === 'undefined') return;
  warming = true;
  const set = narrow ? COMPACT_LAYOUTS : LAYOUTS;
  let index = 0;
  const idle = (run: () => void): void => {
    if (typeof globalThis.requestIdleCallback === 'function')
      globalThis.requestIdleCallback(run, { timeout: 4000 });
    else globalThis.setTimeout(run, 300);
  };
  const step = (): void => {
    if (index >= SHAPE_IDS.length) return;
    void set[index];
    index += 1;
    idle(step);
  };
  idle(step);
}
