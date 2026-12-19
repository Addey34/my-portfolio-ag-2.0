import { it, expect } from 'vitest';
import { gameFrames, layout, selection, ludora } from './ProjectForms';
import { liveOf } from './magnotes/model';
import { Box3 } from 'three';
it('conserve trois ouvertures et extrait uniquement le projet choisi', () => {
  const art = selection();
  for (let i = 0; i < 3; i++) {
    art.step(
      2,
      [0, 1, 2].map((n) => Number(n === i))
    );
    const node = art.root.children[i];
    expect(node.position.x).toBeCloseTo(0);
    expect(node.position.y).toBeCloseTo(0);
    for (const other of art.root.children.filter((o) => o !== node)) {
      expect(node.position.z).toBeGreaterThan(other.position.z);
      expect(node.scale.x).toBeGreaterThan(3 * other.scale.x);
    }
  }
});
it('rejoint les trois victoires et garde le tambour dans son volume', () => {
  const { chips, line, heaps, lamps } = gameFrames();
  expect(line).toHaveLength(4);
  for (const [i, p] of chips.entries()) {
    expect(p.seat).toBe(i % 2);
    expect(p.row).toBe(chips.slice(0, i).filter((q) => q.col === p.col).length);
  }
  expect(heaps[heaps.length - 1].winner).toBe(0);
  expect(lamps[lamps.length - 1].some(Boolean)).toBe(false);
  const art = ludora();
  for (let j = 0; j <= 270; j++) {
    art.step(j / 10, -1, true);
    const box = new Box3().setFromObject(art.root);
    expect(box.min.y).toBeGreaterThan(-1.9);
    expect(box.max.y).toBeLessThan(1.9);
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThan(2.4);
  }
});
it('préserve les trois identités pour les 343 calendriers et 27 classements', () => {
  for (let j = 0; j < 343; j++) {
    const data = liveOf(
      [0, 1, 2].map((i) => ({
        status: ['explore', 'working', 'clear'][Math.floor(j / 3 ** i) % 3],
        day: (Math.floor(j / 7 ** i) % 7) + 1,
        gx: i,
        gy: i,
      }))
    );
    for (const v of [0, 1, 2]) {
      const points = layout(v, data);
      points.forEach((p, i) => {
        const n = data.notes[i];
        expect(p.x).toBeCloseTo(
          v === 2
            ? (n.day - 4) * 0.499
            : v === 1
              ? (n.status - 1) * 1.44
              : (i - 1) * 1.28
        );
        for (const q of points.slice(i + 1))
          expect(
            Math.abs(p.x - q.x) >= (v === 2 ? 1.04 : 1.28) ||
              Math.abs(p.y - q.y) >= (v === 2 ? 0.79 : 0.94)
          ).toBe(true);
      });
    }
  }
});
