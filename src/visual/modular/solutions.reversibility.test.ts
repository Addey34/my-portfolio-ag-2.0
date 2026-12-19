import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ModularJourney } from './ModularJourney';
import type { SolState } from './solutions/blend';

/**
 * PORT-3D-SOLUTIONS-001 — la matière de Solutions est une fonction pure de
 * l'avancement, de la forme choisie et du temps : revenir à un état donné
 * rend exactement la même image, quel que soit le chemin parcouru.
 */
describe('Solutions modulaire : réversibilité exacte', () => {
  let journey: ModularJourney;
  const sol = (over: Partial<SolState> = {}): SolState => ({
    build: 0,
    a: 0,
    b: 0,
    k: 0,
    exit: 0,
    wa: 1,
    wb: 1,
    ...over,
  });
  const frame = (progress: number, time: number, state: SolState) => ({
    open: 1,
    journey: progress,
    exit: 0,
    time,
    animated: true,
    solutions: state,
  });
  const snapshot = (): number[] => {
    const out: number[] = [];
    journey.group.traverse((child) => {
      if ('isInstancedMesh' in child) {
        const mesh = child as unknown as {
          count: number;
          instanceMatrix: { array: Float32Array };
        };
        out.push(...mesh.instanceMatrix.array.slice(0, mesh.count * 16));
      } else if ('isMesh' in child) {
        out.push(
          child.position.x,
          child.position.y,
          child.position.z,
          child.quaternion.x,
          child.quaternion.y,
          child.quaternion.z,
          child.quaternion.w,
          child.scale.x,
          child.visible ? 1 : 0
        );
      }
    });
    return out;
  };
  const maxGap = (a: number[], b: number[]): number =>
    a.length !== b.length
      ? 99
      : a.reduce((max, v, i) => Math.max(max, Math.abs(v - b[i])), 0);

  beforeAll(async () => {
    vi.resetModules();
    vi.stubGlobal('window', {
      location: { search: '?parcours=horloge&stack=modulaire' },
    });
    const { ACTIVE_CONCEPT } = await import('./concepts');
    expect(ACTIVE_CONCEPT.id).toBe('modulaire');
    const mode = await import('./solutions/mode');
    expect(mode.SOLUTIONS_MODULAR).toBe(true);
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

  it('laisse la Stack intacte tant que Solutions ne se construit pas', () => {
    journey.update(frame(2, 6.4, sol()));
    const first = snapshot();
    journey.update(frame(2, 9, sol({ build: 0.6, a: 1, b: 2, k: 0.3 })));
    journey.update(frame(2, 6.4, sol()));
    expect(maxGap(first, snapshot())).toBe(0);
  });

  it('retrouve exactement la même image après un aller-retour dans la construction', () => {
    for (const build of [0.05, 0.3, 0.55, 0.8, 1]) {
      const state = sol({ build });
      journey.update(frame(2 + build, 7.5, state));
      const first = snapshot();
      journey.update(frame(3, 11, sol({ build: 1, a: 2, b: 3, k: 0.5 })));
      journey.update(frame(2, 3, sol()));
      journey.update(frame(2 + build, 7.5, state));
      expect(maxGap(first, snapshot()), `construction ${build}`).toBe(0);
    }
  });

  it('retrouve exactement la même image après un tour des quatre formes', () => {
    const rest = sol({ build: 1, a: 0, b: 0, k: 0 });
    journey.update(frame(3, 4.2, rest));
    const first = snapshot();
    for (let to = 1; to < 4; to += 1) {
      for (const k of [0.2, 0.5, 0.8]) {
        journey.update(
          frame(3, 6 + to + k, sol({ build: 1, a: to - 1, b: to, k }))
        );
      }
    }
    journey.update(frame(3, 4.2, rest));
    expect(maxGap(first, snapshot())).toBe(0);
  });

  it('retrouve exactement la même image après le repli vers Sélection', () => {
    const state = sol({ build: 1, a: 3, b: 3, exit: 0.4 });
    journey.update(frame(3, 8.8, state));
    const first = snapshot();
    journey.update(frame(3, 9.9, sol({ build: 1, a: 3, b: 3, exit: 1 })));
    journey.update(frame(3, 8.8, state));
    expect(maxGap(first, snapshot())).toBe(0);
  });

  it('montre les cubes libres seulement une fois la construction commencée', () => {
    const free = (): number => {
      let count = 0;
      journey.group.traverse((child) => {
        if ('isInstancedMesh' in child && child.visible)
          count += (child as unknown as { count: number }).count;
      });
      return count;
    };
    journey.update(frame(2, 5, sol()));
    const before = free();
    journey.update(frame(2.4, 5, sol({ build: 0.4 })));
    expect(free()).toBeGreaterThan(before + 100);
  });
});
