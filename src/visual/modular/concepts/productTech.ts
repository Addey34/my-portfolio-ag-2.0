import { PROJECTS } from '@/content/projects';
import { STACK_FAMILIES, TECH_PER_FAMILY, TECH_COUNT } from '../stackLayout';

/**
 * Produits lisibles « par produit » (mêmes identifiants que la lentille de la
 * page) et technologies que leur fiche déclare réellement (`PROJECTS[].stack`).
 * Rien n'est déduit : une technologie citée par la fiche mais absente des
 * vingt-quatre (PWA, FastAPI…) n'a simplement pas de module.
 */
export const PRODUCT_IDS = ['galaxy', 'ludora', 'magnotes'] as const;

/** Noms de la fiche qui désignent une technologie du portfolio sous un autre libellé. */
const ALIAS: Readonly<Record<string, string>> = {
  'vite mpa': 'vite',
  canvas: 'canvas 2d',
  node: 'node.js',
};

const TECH_NAMES: readonly string[] = STACK_FAMILIES.flatMap((family) =>
  family.techs.map((name) => name.toLowerCase())
);

/** Indices (0 à 23) des technologies déclarées par un produit, dans l'ordre de la fiche. */
export function productTechs(product: string): number[] {
  const project = PROJECTS.find((entry) => entry.id === product);
  if (!project) return [];
  const out: number[] = [];
  for (const raw of project.stack) {
    const name = raw.toLowerCase();
    const index = TECH_NAMES.indexOf(ALIAS[name] ?? name);
    if (index >= 0 && !out.includes(index)) out.push(index);
  }
  return out;
}

/** Table par indice de produit : `PRODUCT_TECHS[p]` = technologies du produit p. */
export const PRODUCT_TECHS: readonly (readonly number[])[] = PRODUCT_IDS.map(
  (id) => productTechs(id)
);

/** Technologies allumées par un produit (`null` = tout le système). */
export function techMask(product: number): boolean[] | null {
  if (product < 0 || product >= PRODUCT_TECHS.length) return null;
  const mask = new Array<boolean>(TECH_COUNT).fill(false);
  for (const index of PRODUCT_TECHS[product]) mask[index] = true;
  return mask;
}

export const familyOf = (tech: number): number =>
  Math.floor(tech / TECH_PER_FAMILY);
