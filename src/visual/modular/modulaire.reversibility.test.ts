import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ModularJourney } from './ModularJourney';

/**
 * PORT-3D-STACK-003-R1 — la sculpture modulaire est une fonction pure de
 * l'avancement, du temps et de l'exploration : revenir à un état donne
 * exactement la même image, quel que soit le chemin parcouru entre-temps.
 */
describe('Stack modulaire : réversibilité exacte', () => {
  let journey: ModularJourney;
  const frame = (progress: number, time: number, explore = false) => ({
    open: 1,
    journey: progress,
    exit: 0,
    time,
    animated: true,
    explore: explore
      ? {
          weight: 1,
          signal: 1,
          amount: 0.6,
          selected: 1,
          component: 2,
          lens: null,
          product: 0,
          techOn: null,
          aux: [1, 0, 0],
        }
      : undefined,
  });
  const snapshot = (): number[] => {
    const out: number[] = [];
    for (const child of journey.group.children) {
      if ('isInstancedMesh' in child) {
        const mesh = child as unknown as {
          count: number;
          instanceMatrix: { array: Float32Array };
        };
        out.push(...mesh.instanceMatrix.array.slice(0, mesh.count * 16));
      } else {
        out.push(
          child.position.x,
          child.position.y,
          child.position.z,
          child.quaternion.x,
          child.quaternion.y,
          child.quaternion.z,
          child.quaternion.w,
          child.scale.x
        );
      }
    }
    return out;
  };
  const maxGap = (a: number[], b: number[]): number =>
    a.length !== b.length
      ? 99
      : a.reduce((max, v, i) => Math.max(max, Math.abs(v - b[i])), 0);

  beforeAll(async () => {
    vi.resetModules();
    vi.stubGlobal('window', { location: { search: '?stack=modulaire' } });
    const { ACTIVE_CONCEPT } = await import('./concepts');
    expect(ACTIVE_CONCEPT.id).toBe('modulaire');
    const { ModularJourney: Journey } = await import('./ModularJourney');
    journey = new Journey({
      envMap: null,
      compact: false,
      clock: { hours: 10, minutes: 9, seconds: 30 },
    });
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    journey.dispose();
  });

  it('retrouve exactement la même image après un aller-retour dans le récit', () => {
    for (const progress of [1.2, 1.5, 1.8, 2]) {
      journey.update(frame(progress, 7.5));
      const first = snapshot();
      journey.update(frame(Math.min(2, progress + 0.4), 9));
      journey.update(frame(Math.max(0, progress - 0.7), 3));
      journey.update(frame(progress, 7.5));
      expect(maxGap(first, snapshot()), `avancement ${progress}`).toBe(0);
    }
  });

  it('retrouve exactement la même image après une exploration (déplier, produit)', () => {
    journey.update(frame(2, 5));
    const first = snapshot();
    journey.update(frame(2, 6.1, true));
    journey.update(frame(2, 8.3, true));
    journey.update(frame(2, 5));
    expect(maxGap(first, snapshot())).toBe(0);
  });

  it('bouge avec le temps seulement : deux instants donnent deux images', () => {
    journey.update(frame(2, 5));
    const a = snapshot();
    journey.update(frame(2, 9));
    expect(maxGap(a, snapshot())).toBeGreaterThan(0.01);
  });
});
