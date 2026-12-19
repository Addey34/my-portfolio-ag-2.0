import { describe, expect, it } from 'vitest';
import { INTRO_MS, introState, stagedPlacement } from '@/visual/lampStaging';

describe('stagedPlacement', () => {
  const rest = { x: 2.4, y: 5.1, z: 1.6 };
  it('reste identique à l’échelle 1', () => {
    const p = stagedPlacement(rest, 15, 1, 0);
    expect(p.x).toBeCloseTo(rest.x);
    expect(p.y).toBeCloseTo(rest.y);
    expect(p.z).toBeCloseTo(rest.z);
  });
  it('agrandit la projection sans déplacer le point d’attache', () => {
    const k = 1.5;
    const p = stagedPlacement(rest, 15, k, 0);
    const before = rest.x / (15 - rest.z);
    expect(p.x / (15 - p.z)).toBeCloseTo(before);
    expect(p.y / (15 - p.z)).toBeCloseTo(rest.y / (15 - rest.z));
    expect(15 - rest.z).toBeCloseTo((15 - p.z) * k);
    expect(p.z).toBeGreaterThan(rest.z);
  });
});

describe('introState', () => {
  it('démarre éteinte et agrandie, puis revient exactement au repos', () => {
    const start = introState(0, false);
    expect(start.light).toBeLessThan(0.2);
    expect(start.scale).toBeCloseTo(1.3);
    expect(introState(INTRO_MS, false)).toEqual({
      scale: 1,
      light: 1,
      swing: 0,
    });
    expect(introState(INTRO_MS + 5000, true)).toEqual({
      scale: 1,
      light: 1,
      swing: 0,
    });
  });
  it('reste borné et continu en fin de course', () => {
    for (let t = 0; t <= INTRO_MS; t += 50) {
      const s = introState(t, false);
      expect(s.scale).toBeGreaterThanOrEqual(1);
      expect(s.light).toBeLessThan(1.5);
      expect(Math.abs(s.swing)).toBeLessThan(0.1);
    }
    const late = introState(INTRO_MS - 1, false);
    expect(late.scale).toBeCloseTo(1, 3);
    expect(late.light).toBeCloseTo(1, 2);
    expect(Math.abs(late.swing)).toBeLessThan(1e-3);
  });
});
