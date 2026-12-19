import { ACTIVE_CONCEPT } from '../concepts';
import { readJourneyMode } from '../../hero/heroBoot';

/**
 * Mode de Solutions du parcours modulaire (PORT-3D-SOLUTIONS-001).
 * `?solutions=monolithe` rend l'ancien monolithe (comparaison) ; par défaut, dans le parcours principal avec le
 * gyroscope modulaire, Solutions est la matière reconfigurable.
 */
export function readSolutionsMode(
  search: string,
  concept: string
): 'modulaire' | 'monolithe' {
  if (concept !== 'modulaire' || !readJourneyMode(search)) return 'monolithe';
  const value = new URLSearchParams(search).get('solutions');
  return value === 'monolithe' ? 'monolithe' : 'modulaire';
}

export const SOLUTIONS_MODULAR: boolean =
  typeof window !== 'undefined' &&
  readSolutionsMode('', ACTIVE_CONCEPT.id) === 'modulaire';
