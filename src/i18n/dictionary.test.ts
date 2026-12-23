import { describe, expect, it } from 'vitest';
import { catalogText } from '../content/catalogText';
import { DICTIONARIES } from './dictionary';
import { bindWords } from './typography';

describe('dictionaries', () => {
  it('keep the same translation keys in French and English', () => {
    expect(Object.keys(DICTIONARIES.fr).sort()).toEqual(
      Object.keys(DICTIONARIES.en).sort()
    );
  });

  it('do not contain empty translations', () => {
    Object.values(DICTIONARIES).forEach((dictionary) => {
      Object.entries(dictionary).forEach(([key, value]) => {
        expect(value.trim(), key).not.toBe('');
      });
    });
  });

  it('never let French punctuation or a counted word start a line', () => {
    const texts = [
      ...Object.values(DICTIONARIES.fr),
      catalogText('galaxy.tagline', 'fr'),
    ];
    for (const text of texts) expect(text).not.toMatch(/ [;:?!»]|« |\d [a-z]/);
    expect(bindWords('Prêt ? 36 tests, 512 × 512', 'fr')).toBe(
      'Prêt\u00a0? 36\u00a0tests, 512\u00a0×\u00a0512'
    );
    expect(bindWords('Ready ? 36 tests', 'en')).toBe('Ready ? 36\u00a0tests');
  });
});
