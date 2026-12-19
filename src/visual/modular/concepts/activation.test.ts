import { describe, expect, it } from 'vitest';
import { CONCEPTS, conceptFromSearch } from './index';

/**
 * PORT-INTEGRATION-001 — le concept de la Stack suit le parcours : le gyroscope modulaire dans l'expérience
 * principale, la Stack d'origine dans le parcours historique, et `?stack=` reste prioritaire.
 */
describe('concept actif selon le parcours', () => {
  it('choisit le gyroscope modulaire sans paramètre', () => {
    expect(conceptFromSearch('')).toBe(CONCEPTS.modulaire);
    expect(conceptFromSearch('?heure=10:09:30&seed=0')).toBe(
      CONCEPTS.modulaire
    );
  });

  it('rend la Stack d’origine dans le parcours historique', () => {
    expect(conceptFromSearch('?parcours=historique')).toBe(CONCEPTS.cube);
    expect(conceptFromSearch('?hero=b')).toBe(CONCEPTS.cube);
  });

  it('laisse `?stack=` prioritaire, et ignore une valeur inconnue', () => {
    expect(conceptFromSearch('?stack=carte')).toBe(CONCEPTS.carte);
    expect(conceptFromSearch('?parcours=historique&stack=modulaire')).toBe(
      CONCEPTS.modulaire
    );
    expect(conceptFromSearch('?stack=inconnu')).toBe(CONCEPTS.modulaire);
    expect(conceptFromSearch('?parcours=historique&stack=inconnu')).toBe(
      CONCEPTS.cube
    );
  });
});
