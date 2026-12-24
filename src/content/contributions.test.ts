import { describe, expect, it } from 'vitest';
import { LOCALES } from '../i18n/dictionary';
import { catalogText } from './catalogText';
import { CONTRIBUTIONS } from './contributions';
import { CASE_STUDIES, PROJECTS } from './projects';

/** Seuls lieux où un lecteur peut vérifier une contribution. */
const PUBLIC_SOURCES =
  /^https:\/\/(github\.com\/(mrdoob\/three\.js|microsoft\/playwright|molstar\/molstar)\/((issues|pull)\/\d+|releases\/tag\/v[\d.]+)|bugs\.webkit\.org\/show_bug\.cgi\?id=\d+)$/;

describe('contributions open source', () => {
  it('mènent toutes à une discussion publique', () => {
    for (const { links } of CONTRIBUTIONS) {
      expect(links.length).toBeGreaterThan(0);
      for (const { href } of links) expect(href).toMatch(PUBLIC_SOURCES);
    }
    const all = CONTRIBUTIONS.flatMap(({ links }) => links.map((l) => l.href));
    expect(new Set(all).size).toBe(all.length);
  });

  it('montrent le correctif quand elles l’annoncent, et seulement alors', () => {
    for (const { outcome, links, status } of CONTRIBUTIONS) {
      expect(links).toHaveLength(outcome === 'open' ? 1 : 2);
      expect(/corrigé/i.test(status.fr)).toBe(outcome !== 'open');
      expect(/fixed/i.test(status.en)).toBe(outcome !== 'open');
    }
  });

  it('n’attribuent aucun correctif amont à son rapporteur', () => {
    for (const { outcome, text } of CONTRIBUTIONS) {
      if (outcome !== 'shipped') continue;
      expect(text.fr).toMatch(/équipe/);
      expect(text.en).toMatch(/team/);
    }
  });

  it('se lisent dans les deux langues, sans collision avec les projets', () => {
    const taken = new Set([...PROJECTS, ...CASE_STUDIES].map(({ id }) => id));
    for (const entry of CONTRIBUTIONS) {
      expect(taken.has(entry.id)).toBe(false);
      for (const locale of LOCALES)
        for (const key of ['status', 'title', 'text', 'links.0.label'])
          expect(catalogText(`${entry.id}.${key}`, locale)).not.toBe('');
    }
  });
});
