import { CARTE_CONCEPT } from './carte';
import { COUCHES_CONCEPT } from './couches';
import { CUBE_CONCEPT } from './cube';
import { MECANISME_CONCEPT } from './mecanisme';
import { MODULAIRE_CONCEPT } from './modulaire';
import { MOTEUR_CONCEPT } from './moteur';
import { readJourneyMode } from '../../hero/heroBoot';
import type { ConceptId, StackConcept } from './types';

export * from './types';
export { PRODUCT_IDS, PRODUCT_TECHS, techMask } from './productTech';

export const CONCEPTS: Readonly<Record<ConceptId, StackConcept>> = {
  cube: CUBE_CONCEPT,
  carte: CARTE_CONCEPT,
  couches: COUCHES_CONCEPT,
  moteur: MOTEUR_CONCEPT,
  mecanisme: MECANISME_CONCEPT,
  modulaire: MODULAIRE_CONCEPT,
};

/**
 * Concept actif : choisi une seule fois au chargement (`?stack=carte`, `couches`, `moteur`, `mecanisme`,
 * `modulaire`, `cube`). Absent : le gyroscope modulaire dans le parcours principal, la Stack de PORT-3D-STACK-001
 * (`cube`) dans le parcours historique. La matière, l'horloge et le directeur le lisent à la construction.
 */
export function conceptFromSearch(search: string): StackConcept {
  const id = new URLSearchParams(search).get('stack');
  if (id && id in CONCEPTS) return CONCEPTS[id as ConceptId];
  return readJourneyMode(search) ? MODULAIRE_CONCEPT : CUBE_CONCEPT;
}

export const ACTIVE_CONCEPT: StackConcept =
  typeof window === 'undefined' ? CUBE_CONCEPT : MODULAIRE_CONCEPT;
