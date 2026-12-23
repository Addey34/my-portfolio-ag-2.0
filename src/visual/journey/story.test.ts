import { describe, expect, it } from 'vitest';
import {
  PIECE_IDS,
  bandStoryAt,
  presenceScale,
  readingOrder,
  storyAt,
  type PieceId,
  type StoryTops,
} from './story';

const VIEWPORT = 900;
const tops: StoryTops = Object.fromEntries(
  PIECE_IDS.filter((id) => id !== 'top').map((id, i) => [id, 900 + i * 1500])
);
const at = (scrollY: number, animated = true) =>
  storyAt({ scrollY, viewport: VIEWPORT, tops, animated });

describe('récit en colonne', () => {
  it('garde le monogramme entier tant que l’Approche n’est pas entrée', () => {
    for (const y of [0, 60, 100])
      expect(at(y)).toMatchObject({ piece: 'top', phase: 1 });
  });

  it('montre chaque pièce entière quand son chapitre arrive, puis la laisse stable', () => {
    for (const id of PIECE_IDS) {
      if (id === 'top') continue;
      const top = tops[id]!;
      for (const y of [top - 0.17 * VIEWPORT, top, top + 200])
        expect(at(y)).toMatchObject({ piece: id, phase: 1 });
    }
  });

  it('suit l’ordre du récit et reste réversible, sans jamais sauter de taille', () => {
    let index = 0;
    let previous = at(0);
    for (let y = 0; y < 16500; y += 1) {
      const now = at(y);
      const next = PIECE_IDS.indexOf(now.piece);
      expect(next - index).toBeGreaterThanOrEqual(0);
      expect(next - index).toBeLessThanOrEqual(1);
      const size = presenceScale(now.phase);
      // Changer de pièce n'est permis qu'à la taille minimale.
      if (next !== index) {
        expect(size).toBeLessThan(0.04);
        expect(presenceScale(previous.phase)).toBeLessThan(0.04);
      }
      expect(at(y)).toEqual(now);
      index = next;
      previous = now;
    }
    expect(index).toBe(PIECE_IDS.length - 1);
  });

  it('change net en mouvement réduit', () => {
    for (let y = 0; y < 16500; y += 40) expect(at(y, false).phase).toBe(1);
  });

  it('se passe d’un chapitre absent', () => {
    const shorter = { ...tops };
    delete shorter.opensource;
    const seen = new Set<PieceId>();
    for (let y = 0; y < 16500; y += 10)
      seen.add(
        storyAt({
          scrollY: y,
          viewport: VIEWPORT,
          tops: shorter,
          animated: true,
        }).piece
      );
    expect(seen.has('opensource')).toBe(false);
    expect(seen.has('contact')).toBe(true);
  });
});

describe('récit en bandes', () => {
  const homes = Object.fromEntries(
    Object.entries(tops).map(([id, top]) => [id, top! + 190])
  );
  const band = (scrollY: number, animated = true) =>
    bandStoryAt({ scrollY, viewport: VIEWPORT, tops, homes, animated });

  it('montre une pièce entière dès que sa place est bien visible, jusqu’à sa sortie', () => {
    for (const [id, home] of Object.entries(homes))
      for (const seen of [0.75, 0.5, 0.2, 0])
        expect(band(home - seen * VIEWPORT)).toMatchObject({
          piece: id,
          phase: 1,
        });
  });

  it('ne laisse jamais deux pièces se disputer la toile', () => {
    let index = 0;
    for (let y = 0; y < 16500; y += 3) {
      const now = band(y);
      const next = PIECE_IDS.indexOf(now.piece);
      expect(next - index).toBeGreaterThanOrEqual(0);
      expect(next - index).toBeLessThanOrEqual(1);
      if (next !== index) expect(presenceScale(now.phase)).toBeLessThan(0.06);
      index = next;
    }
    expect(index).toBe(PIECE_IDS.length - 1);
  });

  it('change net en mouvement réduit', () => {
    for (let y = 0; y < 16500; y += 40) expect(band(y, false).phase).toBe(1);
  });
});

it('prépare d’abord la pièce suivante, puis la précédente', () => {
  expect(readingOrder('stack', tops).slice(0, 4)).toEqual([
    'freelance',
    'intro',
    'projects-intro',
    'top',
  ]);
  expect(readingOrder('top', tops)).toHaveLength(PIECE_IDS.length - 1);
});
