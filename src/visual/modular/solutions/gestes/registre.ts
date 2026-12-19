import { WEB, WEB_COMPACT } from './scenes';
import type { SceneSpec, ScenePlan } from './compose';
import { PRESTATIONS } from './plans.generated';
import {
  BACKEND,
  BACKEND_COMPACT,
  BACKEND_B,
  BACKEND_B_COMPACT,
  EXPERIENCE_B,
  EXPERIENCE_B_COMPACT,
  FULLSTACK_B,
  FULLSTACK_B_COMPACT,
  WEB_B,
  WEB_B_COMPACT,
  EXPERIENCE,
  EXPERIENCE_COMPACT,
  FULLSTACK,
  FULLSTACK_COMPACT,
} from './ouvrages';

/**
 * PORT-3D-SOLUTIONS-001-R10 — registre des ouvrages : chaque prestation a une liste de variantes.
 * La variante 0 est la construction de référence R9 (stable, jamais modifiée) ; les suivantes sont
 * des compositions distinctes, qualifiées une à une (voir `gestes.test.ts`).
 */
export interface Variante {
  /** Identifiant stable, utilisé dans les diagnostics (`web`, `web-b`...). */
  key: string;
  wide: SceneSpec;
  narrow: SceneSpec;
  planWide: ScenePlan | undefined;
  planNarrow: ScenePlan | undefined;
}
export interface Ouvrage {
  id: string;
  variants: readonly Variante[];
}

const variante = (
  key: string,
  wide: SceneSpec,
  narrow: SceneSpec
): Variante => ({
  key,
  wide,
  narrow,
  planWide: PRESTATIONS[key],
  planNarrow: PRESTATIONS[`${key}-compact`],
});

export const OUVRAGES: readonly Ouvrage[] = [
  {
    id: 'web',
    variants: [
      variante('web', WEB, WEB_COMPACT),
      variante('web-b', WEB_B, WEB_B_COMPACT),
    ],
  },
  {
    id: 'fullstack',
    variants: [
      variante('fullstack', FULLSTACK, FULLSTACK_COMPACT),
      variante('fullstack-b', FULLSTACK_B, FULLSTACK_B_COMPACT),
    ],
  },
  {
    id: 'experience',
    variants: [
      variante('experience', EXPERIENCE, EXPERIENCE_COMPACT),
      variante('experience-b', EXPERIENCE_B, EXPERIENCE_B_COMPACT),
    ],
  },
  {
    id: 'backend',
    variants: [
      variante('backend', BACKEND, BACKEND_COMPACT),
      variante('backend-b', BACKEND_B, BACKEND_B_COMPACT),
    ],
  },
];

/**
 * Graine de la visite. 0 = constructions de référence. Une graine non nulle choisit, pour chaque
 * prestation, une variante par un hachage stable (même graine, même choix, toujours).
 */
export function varianteIndex(seed: number, id: string, count: number): number {
  if (seed === 0 || count <= 1) return 0;
  let h = (seed | 0) ^ 0x9e3779b9;
  for (let i = 0; i < id.length; i += 1)
    h = Math.imul(h ^ id.charCodeAt(i), 0x01000193);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) % count;
}

/** Scènes planifiables par nom (diagnostics hors ligne) et clé de leur plan. */
export const CLES: Readonly<Record<string, string>> = {
  WEB: 'web',
  WEB_COMPACT: 'web-compact',
  FULLSTACK: 'fullstack',
  FULLSTACK_COMPACT: 'fullstack-compact',
  EXPERIENCE: 'experience',
  EXPERIENCE_COMPACT: 'experience-compact',
  BACKEND: 'backend',
  BACKEND_COMPACT: 'backend-compact',
  WEB_B: 'web-b',
  WEB_B_COMPACT: 'web-b-compact',
  FULLSTACK_B: 'fullstack-b',
  FULLSTACK_B_COMPACT: 'fullstack-b-compact',
  EXPERIENCE_B: 'experience-b',
  EXPERIENCE_B_COMPACT: 'experience-b-compact',
  BACKEND_B: 'backend-b',
  BACKEND_B_COMPACT: 'backend-b-compact',
};
