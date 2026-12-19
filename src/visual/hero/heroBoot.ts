import type { HeroConceptId } from './heroConcept';

/**
 * PORT-3D-HERO-001 — le paramètre `?hero=` choisit le monogramme du Hero.
 * Sans paramètre, le Hero reste celui du candidat existant, inchangé.
 */
const ALIASES: Readonly<Record<string, HeroConceptId>> = {
  a: 'sculpture',
  sculpture: 'sculpture',
  b: 'parametric',
  parametrique: 'parametric',
  parametric: 'parametric',
  c: 'modular',
  modulaire: 'modular',
  modular: 'modular',
};

/** Valeurs de `?parcours=` qui rendent le parcours historique (lampe, Stack et études d'origine). */
const HISTORIC_JOURNEYS: ReadonlySet<string> = new Set([
  'historique',
  'classique',
  'ancien',
  'legacy',
]);

/**
 * PORT-INTEGRATION-001 — le parcours modulaire (onze créations, une seule matière du Hero à Contact) est l'expérience
 * principale : il est actif sans paramètre et implique le Hero C. `?parcours=modulaire` ou `horloge` le forcent ;
 * `?parcours=historique` (ou `classique`, `ancien`, `legacy`) rend le parcours d'origine.
 * Les paramètres d'exploration `?hero=` et `?fondation=`, sans `parcours` explicite, gardent leur sens historique.
 */
export function readJourneyMode(search: string = ''): boolean {
  const params = new URLSearchParams(search);
  const raw = params.get('parcours');
  if (raw === null) return !(params.has('hero') || params.has('fondation'));
  return !HISTORIC_JOURNEYS.has(raw.toLowerCase());
}

export function readHeroMode(search: string = ''): HeroConceptId | null {
  if (readJourneyMode(search)) return 'modular';
  const value = new URLSearchParams(search).get('hero');
  if (value === null) return null;
  return ALIASES[value.toLowerCase()] ?? null;
}

/**
 * PORT-3D-HERO-001-R1 — `compo=r0` rejoue la composition de la première
 * exploration (bande de studio opaque sur mobile) pour la comparaison
 * avant/après. Par défaut, la composition responsive corrigée s'applique.
 */
export type HeroComposition = 'r0' | 'r1';

export function readHeroComposition(search: string = ''): HeroComposition {
  const value = new URLSearchParams(search).get('compo');
  return value?.toLowerCase() === 'r0' ? 'r0' : 'r1';
}
