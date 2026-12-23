import { PROJECTS } from '@/content/projects';
import { SKILL_FAMILIES, baseSkills } from '@/content/skills';

/** Produits de « Lire par produit », dans l'ordre des boutons de la page. */
export const PRODUCT_IDS = ['galaxy', 'ludora', 'magnotes'] as const;

/** Noms de la fiche qui désignent une technologie du portfolio sous un autre libellé. */
const ALIAS: Readonly<Record<string, string>> = {
  'vite mpa': 'vite',
  canvas: 'canvas 2d',
  node: 'node.js',
};

/** Les vingt-quatre technologies de la façade, dans l'ordre des modules de la baie. */
export const TECH_NAMES: readonly string[] = SKILL_FAMILIES.flatMap(baseSkills);

/**
 * Technologies allumées sur la baie pour un produit, d'après la pile que sa
 * fiche déclare. Rien n'est déduit : une technologie citée par la fiche mais
 * absente des vingt-quatre n'a pas de module. `null` : tout le système.
 */
export function techMask(
  product: string | null | undefined
): readonly boolean[] | null {
  const project = PRODUCT_IDS.some((id) => id === product)
    ? PROJECTS.find((entry) => entry.id === product)
    : undefined;
  if (!project) return null;
  const declared = new Set(
    project.stack.map((raw) => ALIAS[raw.toLowerCase()] ?? raw.toLowerCase())
  );
  return TECH_NAMES.map((name) => declared.has(name.toLowerCase()));
}
