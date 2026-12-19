import { describe, expect, it } from 'vitest';
import {
  GLYPH_HEIGHT,
  MODULE_CELLS,
  MODULE_GRID,
  MONOGRAM_WIDTH,
  monogramStrokes,
  outlineA,
  shapeG,
} from './glyphs';
import { readHeroComposition, readHeroMode, readJourneyMode } from './heroBoot';
import { clamp01, easeOutBack, smooth } from './heroConcept';

describe('mode du Hero contemporain', () => {
  it('active le Hero modulaire sans paramètre : c’est l’expérience principale', () => {
    expect(readJourneyMode('')).toBe(true);
    expect(readHeroMode('')).toBe('modular');
    expect(readHeroMode('?lang=en&heure=10:09:30&seed=3')).toBe('modular');
  });

  it('rend le parcours d’origine à la demande, sans toucher aux explorations du Hero', () => {
    for (const value of ['historique', 'Classique', 'ancien', 'legacy']) {
      expect(readJourneyMode('?parcours=' + value)).toBe(false);
      expect(readHeroMode('?parcours=' + value)).toBeNull();
    }
    expect(readJourneyMode('?parcours=inconnu')).toBe(true);
    expect(readJourneyMode('?parcours=historique&hero=b')).toBe(false);
    expect(readHeroMode('?parcours=historique&hero=b')).toBe('parametric');
    expect(readJourneyMode('?fondation=b')).toBe(false);
    expect(readHeroMode('?hero=inconnu')).toBeNull();
  });

  it('accepte les noms et les lettres, sans tenir compte de la casse', () => {
    expect(readHeroMode('?hero=sculpture')).toBe('sculpture');
    expect(readHeroMode('?hero=B')).toBe('parametric');
    expect(readHeroMode('?hero=Modulaire')).toBe('modular');
    expect(readHeroMode('?parcours=modulaire')).toBe('modular');
    expect(readJourneyMode('?parcours=Modulaire')).toBe(true);
    expect(readJourneyMode('?hero=modulaire')).toBe(false);
  });
});

describe('composition responsive', () => {
  it('applique la composition corrigée par défaut', () => {
    expect(readHeroComposition('?hero=modulaire')).toBe('r1');
    expect(readHeroComposition('?hero=modulaire&compo=R0')).toBe('r0');
  });
});

describe('monogramme', () => {
  it('garde un A symétrique dont la contreforme est dans le contour', () => {
    const { outer, counter } = outlineA();
    const xs = outer.map((p) => p.x);
    expect(Math.min(...xs)).toBeCloseTo(-Math.max(...xs), 6);
    const top = Math.max(...outer.map((p) => p.y));
    const bottom = Math.min(...outer.map((p) => p.y));
    expect(top - bottom).toBeCloseTo(GLYPH_HEIGHT, 6);
    for (const p of counter) {
      expect(p.y).toBeGreaterThan(bottom);
      expect(p.y).toBeLessThan(top);
    }
  });

  it('produit un G fermé', () => {
    const points = shapeG().getPoints(24);
    expect(points.length).toBeGreaterThan(30);
  });

  it('échantillonne des tangentes unitaires sur chaque trait', () => {
    for (const stroke of monogramStrokes()) {
      expect(stroke.length).toBeGreaterThan(0.5);
      for (const u of [0, 0.3, 0.7, 1]) {
        const s = stroke.sample(u);
        expect(Math.hypot(s.tx, s.ty)).toBeCloseTo(1, 6);
        expect(Math.abs(s.x)).toBeLessThan(MONOGRAM_WIDTH / 2 + 0.2);
        expect(Math.abs(s.y)).toBeLessThan(GLYPH_HEIGHT / 2 + 0.2);
      }
    }
  });
});

describe('découpe modulaire', () => {
  const overlap = (a: (typeof MODULE_CELLS)[number], b: typeof a): boolean =>
    a.x < b.x + b.w - 1e-6 &&
    b.x < a.x + a.w - 1e-6 &&
    a.y < b.y + b.h - 1e-6 &&
    b.y < a.y + a.h - 1e-6;

  it('ne superpose jamais deux pièces', () => {
    for (let i = 0; i < MODULE_CELLS.length; i += 1)
      for (let j = i + 1; j < MODULE_CELLS.length; j += 1) {
        if (MODULE_CELLS[i].letter !== MODULE_CELLS[j].letter) continue;
        expect(overlap(MODULE_CELLS[i], MODULE_CELLS[j])).toBe(false);
      }
  });

  it('reste dans la grille et garde des identifiants uniques', () => {
    const ids = new Set(MODULE_CELLS.map((c) => c.id));
    expect(ids.size).toBe(MODULE_CELLS.length);
    for (const c of MODULE_CELLS) {
      const width = c.letter === 'A' ? MODULE_GRID.aWidth : MODULE_GRID.gWidth;
      expect(c.x).toBeGreaterThanOrEqual(0);
      expect(c.x + c.w).toBeLessThanOrEqual(width + 1e-6);
      expect(c.y + c.h).toBeLessThanOrEqual(MODULE_GRID.height + 1e-6);
    }
  });
});

describe("courbes d'animation", () => {
  it('restent bornées et monotones aux extrémités', () => {
    expect(clamp01(-1)).toBe(0);
    expect(smooth(0)).toBe(0);
    expect(smooth(1)).toBe(1);
    expect(easeOutBack(0)).toBeCloseTo(0, 6);
    expect(easeOutBack(1)).toBeCloseTo(1, 6);
  });
});
