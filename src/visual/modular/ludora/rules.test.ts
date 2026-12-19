import { describe, expect, it } from 'vitest';
import {
  C4_COLS,
  C4_GAME,
  C4_ROWS,
  LO_PRESSES,
  LO_SIZE,
  LO_SOLVE,
  NIM_GAME,
  NIM_HEAPS,
  c4Legal,
  c4New,
  c4Play,
  loPress,
  loSolved,
  loStart,
  nimLegal,
  nimNew,
  nimPlay,
} from './rules';

/** PORT-3D-LUDORA-001 — les règles rejouées par la salle sont valides, déterministes et menées à leur terme. */
describe('Puissance 4', () => {
  it('pose les jetons du bas vers le haut et refuse une colonne pleine', () => {
    let s = c4New();
    for (let i = 0; i < C4_ROWS; i += 1) s = c4Play(s, 0);
    expect(s.columns[0]).toHaveLength(C4_ROWS);
    expect(c4Legal(s)).not.toContain(0);
    expect(c4Legal(s)).toHaveLength(C4_COLS - 1);
  });

  it('détecte quatre en ligne à l’horizontale', () => {
    let s = c4New();
    for (const col of [0, 0, 1, 1, 2, 2, 3]) s = c4Play(s, col);
    expect(s.winner).toBe(0);
    expect(s.line).toHaveLength(4);
  });

  it('rejoue la partie scénarisée : tous les coups légaux, vainqueur au dernier coup seulement', () => {
    let s = c4New();
    C4_GAME.forEach((col, i) => {
      expect(c4Legal(s)).toContain(col);
      expect(s.winner).toBeNull();
      s = c4Play(s, col);
      if (i < C4_GAME.length - 1) expect(s.winner).toBeNull();
    });
    expect(s.winner).toBe(0);
    expect(s.line).toHaveLength(4);
  });
});

describe('Nim', () => {
  it('part des tas 1-3-5-7 et refuse un coup hors règle', () => {
    const s = nimNew();
    expect(s.heaps).toEqual([...NIM_HEAPS]);
    expect(nimLegal(s)).not.toContainEqual({ heap: 0, count: 2 });
  });

  it('rejoue la partie scénarisée : coups légaux, dernier preneur vainqueur', () => {
    let s = nimNew();
    NIM_GAME.forEach((mv, i) => {
      expect(s.winner).toBeNull();
      expect(nimLegal(s)).toContainEqual(mv);
      s = nimPlay(s, mv);
      if (i < NIM_GAME.length - 1)
        expect(s.heaps.some((h) => h > 0)).toBe(true);
    });
    expect(s.heaps.every((h) => h === 0)).toBe(true);
    expect(s.winner).toBe(0);
  });
});

describe('Lights Out', () => {
  it('un appui inverse la case et ses voisines, pas au-delà du bord', () => {
    const l = loPress(new Array<boolean>(LO_SIZE * LO_SIZE).fill(false), 0, 0);
    expect(l.filter(Boolean)).toHaveLength(3);
    const c = loPress(new Array<boolean>(LO_SIZE * LO_SIZE).fill(false), 2, 2);
    expect(c.filter(Boolean)).toHaveLength(5);
  });

  it('part d’une grille brouillée, résolue par les appuis dans l’ordre scénarisé', () => {
    let l = loStart();
    expect(loSolved(l)).toBe(false);
    expect(l.filter(Boolean).length).toBeGreaterThan(5);
    LO_SOLVE.forEach(([x, y], i) => {
      l = loPress(l, x, y);
      if (i < LO_SOLVE.length - 1) expect(loSolved(l)).toBe(false);
    });
    expect(loSolved(l)).toBe(true);
    expect(LO_SOLVE).toHaveLength(LO_PRESSES.length);
  });
});
