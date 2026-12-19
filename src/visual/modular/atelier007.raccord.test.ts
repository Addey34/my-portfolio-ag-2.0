import { createHash } from 'node:crypto';
import { Mesh } from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { SolState } from './solutions/blend';
import type { Xf } from './solutions/xf';
import type { SelFrame, SelectionScene } from './selection/kit';
import { CELL, MODULE_JOINT } from './journeyFormations';

const finishes = ['g', 'a', 'o'] as const;
const keys = ['dep3', 'dep4', 'dep5'] as const;
const base = (compact: boolean, variant: number): SolState => ({
  build: 1,
  a: 0,
  b: 0,
  k: 0,
  wa: 1,
  wb: 1,
  exit: 1,
  leave: 1,
  depart: 1,
  dep2: 1,
  dep3: 0,
  dep4: 0,
  dep5: 0,
  compact: compact ? 1 : 0,
  variant,
  proj: 0,
});
const state = (
  compact: boolean,
  variant: number,
  stage: number,
  amount: number
) => ({
  ...base(compact, variant),
  dep3: stage > 0 ? 1 : stage === 0 ? amount : 0,
  dep4: stage > 1 ? 1 : stage === 1 ? amount : 0,
  dep5: stage === 2 ? amount : 0,
});
const values = (p: Xf) => [
  p.x,
  p.y,
  p.z,
  p.sx,
  p.sy,
  p.sz,
  p.qx,
  p.qy,
  p.qz,
  p.qw,
  p.tone,
  p.glow,
];
const visible = (p: Xf) => Math.max(p.sx, p.sy, p.sz) > 0.00200001;
const geom = (p: Xf) =>
  values(p)
    .map((v) => Math.round(v * 1e8))
    .join(',');
let blend: typeof import('./solutions/blend');
let review: typeof import('./review007');
let newXf: typeof import('./solutions/xf').newXf;
let matter: import('./solutions/SolutionsMatter').SolutionsMatter;
let counts: number[];
beforeAll(async () => {
  vi.resetModules();
  vi.stubGlobal('window', {
    location: { search: '?atelier007=1' },
    innerWidth: 1280,
    innerHeight: 900,
  });
  vi.stubGlobal('requestIdleCallback', () => 0);
  review = await import('./review007');
  blend = await import('./solutions/blend');
  ({ newXf } = await import('./solutions/xf'));
  const { SolutionsMatter } = await import('./solutions/SolutionsMatter');
  const { MODULAIRE_CONCEPT } = await import('./concepts/modulaire');
  const crowns = new Map(
    MODULAIRE_CONCEPT.extras
      .filter((e) => e.shape.k === 'ring')
      .map((e) => [e.id, new Mesh()])
  );
  matter = new SolutionsMatter(null, {}, crowns);
  counts = matter.group.children.map(
    (child) =>
      (child as unknown as { instanceMatrix: { count: number } }).instanceMatrix
        .count
  );
  expect(counts.every((n) => n > 0)).toBe(true);
  expect(review.review007Demand('o')).toBeGreaterThan(0);
  expect(counts).toHaveLength(3);
});
afterAll(() => {
  matter?.dispose();
  vi.unstubAllGlobals();
});
const snapshot = (s: SolState, time: number): Xf[][] =>
  finishes.map((kind, k) =>
    Array.from({ length: counts[k] }, (_, i) => {
      const p = newXf();
      blend.solvePiece(kind, i, i, newXf(), s, time, 0, p);
      return p;
    })
  );
const expected = (scene: SelectionScene, f: SelFrame) =>
  finishes.map((kind) =>
    scene[kind]
      .map((place) => {
        const p = newXf();
        place(f, p);
        p.x *= CELL;
        p.y *= CELL;
        p.z *= CELL;
        p.sx = Math.max(0.002, p.sx * CELL - MODULE_JOINT);
        p.sy = Math.max(0.002, p.sy * CELL - MODULE_JOINT);
        p.sz = Math.max(0.002, p.sz * CELL - MODULE_JOINT);
        return geom(p);
      })
      .sort()
  );

describe('007 — raccords réels via le pool partagé', () => {
  for (const compact of [false, true])
    it('affectation complète, aller-retour et raccords ' + compact, () => {
      const factories = [
        review.aigenScene,
        review.siteguardianScene,
        review.contactScene,
      ];
      let worst = 0,
        frames = 0,
        poses = 0;
      for (const variant of [0, 1, 2])
        for (let stage = 0; stage < keys.length; stage++) {
          const time = 3.25;
          const end = state(compact, variant, stage, 1);
          const scene = factories[stage](compact);
          const frame: SelFrame = {
            time: stage === 2 ? 0 : time,
            compact,
            focus: [],
            leave: 0,
            depart: 0,
            seat: 1,
          };
          const final = snapshot(end, time);
          for (let k = 0; k < 3; k++) {
            // Les places de taille minimale sont conservées ; les slots non affectés sont nuls.
            expect(
              final[k]
                .filter((p) => Math.max(p.sx, p.sy, p.sz) > 0)
                .map(geom)
                .sort()
            ).toEqual(expected(scene, frame)[k]);
          }
          const samples = [
            0,
            0.000001,
            ...Array.from({ length: 39 }, (_, i) => (i + 1) / 40),
            0.999999,
            1,
          ];
          const hash = (groups: Xf[][]) => {
            const h = createHash('sha256');
            const buf = new Float64Array(12);
            for (const group of groups)
              for (const p of group) {
                buf.set(values(p));
                h.update(Buffer.from(buf.buffer));
              }
            return h.digest('hex');
          };
          const forward: string[] = [];
          let previous: Xf[][] | undefined;
          for (let i = 0; i < samples.length; i++) {
            const now = snapshot(
              state(compact, variant, stage, samples[i]),
              time
            );
            forward.push(hash(now));
            for (const group of now)
              for (const p of group) {
                if (
                  !values(p).every(Number.isFinite) ||
                  p.sx < 0 ||
                  p.sy < 0 ||
                  p.sz < 0 ||
                  Math.abs(Math.hypot(p.qx, p.qy, p.qz, p.qw) - 1) > 1e-6
                )
                  throw Error('Pose invalide');
                poses++;
              }
            frames++;
            if (previous && (i === 1 || i === samples.length - 1))
              for (let k = 0; k < 3; k++)
                for (let j = 0; j < counts[k]; j++) {
                  const a = previous[k][j],
                    b = now[k][j];
                  if (visible(a) && visible(b))
                    worst = Math.max(
                      worst,
                      Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z),
                      Math.abs(a.sx - b.sx),
                      Math.abs(a.sy - b.sy),
                      Math.abs(a.sz - b.sz)
                    );
                }
            previous = now;
          }
          for (let i = samples.length - 1; i >= 0; i--) {
            const back = snapshot(
              state(compact, variant, stage, samples[i]),
              time
            );
            expect(hash(back)).toEqual(forward[i]);
          }
        }
      console.log(
        JSON.stringify({
          compact,
          counts,
          frames,
          poses,
          worstEndpointGap: worst,
        })
      );
      // Ecart numérique au voisinage immédiat d'un point de jonction, pas une limite de vitesse artistique.
      expect(worst).toBeLessThan(0.001);
    });
});
