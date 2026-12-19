import { describe, expect, it } from 'vitest';
import {
  fitToWorld,
  pickProfile,
  placeMonogram,
  STUDIO_MIN_WIDTH,
} from './heroLayout';

const box = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
});

describe('profil de composition', () => {
  it('garde le studio pour les grands écrans seulement', () => {
    expect(pickProfile(STUDIO_MIN_WIDTH)).toBe('studio');
    expect(pickProfile(2560)).toBe('studio');
    expect(pickProfile(1194)).toBe('editorial');
    expect(pickProfile(390)).toBe('editorial');
  });
});

describe('placement du monogramme', () => {
  it('mobile portrait : entre les contrôles et le texte', () => {
    const p = placeMonogram({
      width: 390,
      height: 844,
      content: box(20, 312, 370, 812),
      header: 48,
    });
    expect(p.mode).toBe('above');
    expect(p.box.top).toBeGreaterThanOrEqual(48);
    expect(p.box.bottom).toBeLessThan(312);
    expect(p.box.left).toBeGreaterThan(0);
    expect(p.box.right).toBeLessThan(390);
  });

  it('tablette paysage : colonne libre à droite du texte', () => {
    const p = placeMonogram({
      width: 1024,
      height: 768,
      content: box(184, 54, 624, 714),
      header: 56,
    });
    expect(p.mode).toBe('column');
    expect(p.box.left).toBeGreaterThan(624);
    expect(p.box.right).toBeLessThan(1024);
  });

  it('mobile paysage : pas de colonne, le monogramme reste au-dessus', () => {
    const p = placeMonogram({
      width: 844,
      height: 390,
      content: box(150, 144, 694, 584),
      header: 44,
    });
    expect(p.mode).toBe('above');
    expect(p.box.bottom).toBeLessThanOrEqual(144);
  });

  it('réserve une zone minimale quand le texte monte presque jusqu au haut', () => {
    const p = placeMonogram({
      width: 360,
      height: 640,
      content: box(20, 60, 340, 600),
      header: 48,
    });
    expect(p.box.bottom - p.box.top).toBeGreaterThanOrEqual(64);
  });
});

describe('conversion monde', () => {
  it('centre une zone centrée et ne dépasse jamais la zone', () => {
    const fit = fitToWorld(
      box(0, 0, 400, 400),
      { width: 4, height: 2 },
      { width: 400, height: 400 },
      10
    );
    expect(fit.x).toBeCloseTo(0, 6);
    expect(fit.y).toBeCloseTo(0, 6);
    // 400 px = 10 u : la largeur borne (4 u * scale <= 10 u).
    expect(fit.scale).toBeCloseTo(2.5, 6);
  });

  it('respecte la borne d échelle et le sens des axes', () => {
    const fit = fitToWorld(
      box(200, 0, 400, 100),
      { width: 1, height: 1 },
      { width: 400, height: 400 },
      10,
      1
    );
    expect(fit.scale).toBe(1);
    expect(fit.x).toBeGreaterThan(0);
    expect(fit.y).toBeGreaterThan(0);
  });
});
