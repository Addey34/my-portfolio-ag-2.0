import { describe, expect, it } from 'vitest';
import {
  READING_EDGE,
  REACH,
  STUDIO_MIN_WIDTH,
  arrangementOf,
  bandHeight,
  pixelsPerUnit,
  restSpot,
  stageFrame,
  toWorld,
} from './layout';
import { PIECE_IDS } from './story';

const COLUMN = [
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
  [3440, 1440],
  [1366, 768],
  [1280, 720],
  // Fenêtres carrées ou hautes : la règle ne dépend plus du rapport d'écran.
  [1280, 1200],
  [1200, 1920],
  [1024, 768],
  [1180, 820],
  [981, 1300],
] as const;
const SIDE = [
  [844, 390],
  [667, 375],
  [932, 430],
] as const;
const BAND = [
  [320, 568],
  [360, 640],
  [390, 844],
  [412, 839],
  [430, 932],
  [768, 1024],
  [820, 1180],
  [900, 700],
] as const;

describe('disposition', () => {
  it('ne dépend que de la place disponible', () => {
    for (const [w, h] of COLUMN) expect(arrangementOf(w, h)).toBe('column');
    for (const [w, h] of SIDE) expect(arrangementOf(w, h)).toBe('side');
    for (const [w, h] of BAND) expect(arrangementOf(w, h)).toBe('band');
  });

  it('garde chaque sculpture entière dans sa toile, sous le bandeau', () => {
    for (const [w, h] of [...COLUMN, ...SIDE, ...BAND]) {
      const frame = stageFrame(w, h);
      expect(frame.studio).toBe(w >= STUDIO_MIN_WIDTH);
      for (const piece of PIECE_IDS) {
        const slot = { top: 76, bottom: 76 + bandHeight(h) };
        const { x, y, radius } = restSpot(piece, frame, slot);
        const [text, height, edge = text] = REACH[piece];
        const up = height * radius;
        expect(radius).toBeGreaterThan(40);
        expect(x - text * radius).toBeGreaterThanOrEqual(frame.left - 1);
        expect(x + edge * radius).toBeLessThanOrEqual(
          frame.left + frame.canvasWidth
        );
        expect(y - up).toBeGreaterThanOrEqual(frame.top - 1);
        expect(y + up).toBeLessThanOrEqual(frame.top + frame.canvasHeight + 1);
      }
    }
  });

  it('remplit la place réservée en bande, sans jamais en sortir', () => {
    for (const [w, h] of BAND) {
      const frame = stageFrame(w, h);
      const free = bandHeight(h);
      for (const piece of PIECE_IDS) {
        const { radius } = restSpot(piece, frame, {
          top: 64,
          bottom: 64 + free,
        });
        const [across, up] = REACH[piece].map(
          (reach = 0) => 2 * reach * radius
        );
        expect(up).toBeLessThanOrEqual(free + 1e-6);
        expect(Math.max(up / free, across / (w - 24))).toBeCloseTo(1);
      }
    }
  });

  it('laisse la colonne de texte libre à gauche', () => {
    for (const [w, h] of COLUMN)
      for (const piece of PIECE_IDS) {
        const { x, radius } = restSpot(piece, stageFrame(w, h));
        // Seuls les derniers pixels épars du nuage d'AIGen frôlent la gouttière.
        const across = piece === 'imagegeneratorlocal' ? 1.16 : REACH[piece][0];
        expect(x - across * radius).toBeGreaterThan(READING_EDGE * w - 4);
      }
  });

  it('ne dessine que la zone utile hors studio', () => {
    for (const [w, h] of [...SIDE, ...BAND, [1024, 768] as const]) {
      const frame = stageFrame(w, h);
      expect(frame.canvasWidth * frame.canvasHeight).toBeLessThan(0.56 * w * h);
    }
  });

  it('convertit les pixels en unités du monde, axe vertical vers le haut', () => {
    const frame = stageFrame(1600, 900);
    expect(toWorld(frame, 800, 450)).toEqual({ x: 0, y: 0 });
    const corner = toWorld(frame, 1600, 0);
    expect(corner.y).toBeCloseTo(5.758, 2);
    expect(corner.x).toBeCloseTo(800 / pixelsPerUnit(frame));
  });
});
