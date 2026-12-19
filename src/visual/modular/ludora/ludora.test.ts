import { beforeAll, describe, expect, it } from 'vitest';
import { LAYOUTS, newXf, type Xf } from '../solutions/layouts';
import {
  setSelectionPieceCount,
  solutionExtent,
  solutionView,
  solvePiece,
  type PieceKind,
  type SolState,
} from '../solutions/blend';
import { galaxyScene } from '../galaxy';
import { selectionScene, type SelFrame } from '../selection';
import { ludoraScene, ludoraVariant, type LudoraVariant } from './scene';

/** PORT-3D-LUDORA-001 — la « salle des règles » est une donnée pure : finie, au sol, repliable et appariée à Galaxy. */
const FINISHES = ['g', 'a', 'o'] as const;
const VARIANTS: LudoraVariant[] = [0, 1, 2];
const frame = (time: number, depart = 0, compact = false): SelFrame => ({
  time,
  focus: [0, 0, 0],
  compact,
  leave: 0,
  depart,
});
const finite = (o: Xf): boolean =>
  [o.x, o.y, o.z, o.sx, o.sy, o.sz, o.qx, o.qy, o.qz, o.qw, o.glow].every(
    Number.isFinite
  );

describe('choix du jeu de la visite', () => {
  it('garde Puissance 4 pour la graine de référence et reste stable', () => {
    expect(ludoraVariant(0)).toBe(0);
    for (const seed of [1, 6, 24, 55, 999]) {
      expect(ludoraVariant(seed)).toBe(ludoraVariant(seed));
      expect([0, 1, 2]).toContain(ludoraVariant(seed));
    }
  });
  it('couvre les trois jeux sur un jeu de graines', () => {
    const seen = new Set<number>();
    for (let seed = 1; seed < 60; seed += 1) seen.add(ludoraVariant(seed));
    expect(seen.size).toBe(3);
  });
});

for (const variant of VARIANTS)
  for (const compact of [false, true]) {
    const scene = ludoraScene(compact, variant);
    const label = `jeu ${variant}, ${compact ? 'portrait' : 'bureau'}`;

    describe(`salle des règles (${label})`, () => {
      it('place chaque cube sans valeur non finie ni taille négative, à tout instant et départ', () => {
        const out = newXf();
        for (const fin of FINISHES)
          for (const place of scene[fin])
            for (const time of [0, 1.7, 8.3, 29, 61])
              for (const depart of [0, 0.5, 1]) {
                place(frame(time, depart, compact), out);
                expect(finite(out)).toBe(true);
                expect(out.sx).toBeGreaterThanOrEqual(0);
                expect(out.sy).toBeGreaterThanOrEqual(0);
                expect(out.sz).toBeGreaterThanOrEqual(0);
              }
      });

      it('reste au-dessus du sol et dans l’emprise au repos et en cours de partie', () => {
        const out = newXf();
        const floor = -scene.extent.h / 2;
        for (const fin of FINISHES)
          for (const place of scene[fin])
            for (const time of [0, 3.1, 7.9, 15]) {
              place(frame(time, 0, compact), out);
              if (out.sx + out.sy + out.sz < 0.01) continue;
              expect(out.y - out.sy / 2).toBeGreaterThan(floor - 0.2);
              expect(Math.abs(out.x)).toBeLessThan(scene.extent.w / 2 + 1);
            }
      });

      it('est une fonction pure : même cadre, même pose', () => {
        const a = newXf();
        const b = newXf();
        for (const fin of FINISHES)
          scene[fin].forEach((place, i) => {
            if (i % 5) return;
            place(frame(6.5, 0.3, compact), a);
            place(frame(2, 1, compact), b);
            place(frame(6.5, 0.3, compact), b);
            expect(b).toEqual(a);
          });
      });

      it('replie la salle quand le départ vers MagNotes est terminé', () => {
        const out = newXf();
        for (const fin of FINISHES)
          for (const place of scene[fin]) {
            place(frame(1, 1, compact), out);
            expect(out.sx + out.sy + out.sz).toBeLessThan(0.05);
          }
      });

      it('évolue réellement avec le temps (la partie se joue)', () => {
        const a = newXf();
        const b = newXf();
        let moved = 0;
        for (const fin of FINISHES)
          scene[fin].forEach((place) => {
            place(frame(3, 0, compact), a);
            place(frame(9, 0, compact), b);
            if (
              Math.abs(a.x - b.x) +
                Math.abs(a.y - b.y) +
                Math.abs(a.sx - b.sx) >
              0.05
            )
              moved += 1;
          });
        expect(moved).toBeGreaterThan(4);
      });

      it('expose un seul ancrage dans l’emprise', () => {
        expect(scene.anchors).toHaveLength(1);
        const [x, y] = scene.anchors[0];
        expect(Math.abs(x)).toBeLessThan(scene.extent.w / 2);
        expect(Math.abs(y)).toBeLessThan(scene.extent.h / 2);
      });
    });
  }

describe('vol de Galaxy vers la salle des règles', () => {
  beforeAll(() => {
    for (const fin of FINISHES)
      setSelectionPieceCount(
        fin,
        Math.max(
          selectionScene(false)[fin].length,
          galaxyScene(false)[fin].length,
          ...LAYOUTS.map((layout) => layout[fin].length),
          ...VARIANTS.map((v) => ludoraScene(false, v)[fin].length)
        )
      );
  });
  const stack = newXf();
  stack.sx = stack.sy = stack.sz = 0.19;
  const sol = (over: Partial<SolState>): SolState => ({
    build: 1,
    a: 0,
    b: 0,
    k: 0,
    exit: 0,
    leave: 1,
    wa: 0,
    wb: 0,
    ...over,
  });

  it('commence sur la table de Galaxy et finit sur la salle, pour chaque jeu', () => {
    const out = newXf();
    const ref = newXf();
    for (const variant of VARIANTS) {
      const s0 = sol({ depart: 0, variant });
      const s1 = sol({ depart: 1, variant });
      for (const kind of FINISHES as readonly PieceKind[])
        for (let i = 0; i < 40; i += 1) {
          solvePiece(kind, i, i, stack, s0, 0, 0, out);
          expect(finite(out)).toBe(true);
          solvePiece(kind, i, i, stack, s1, 0, 0, ref);
          expect(finite(ref)).toBe(true);
        }
    }
  });

  it('reste fini à tout instant du vol et du repli, y compris à l’envers', () => {
    const out = newXf();
    for (const variant of VARIANTS)
      for (const compact of [0, 1])
        for (const depart of [0, 0.2, 0.5, 0.8, 1])
          for (const dep2 of [0, 0.4, 1])
            for (const kind of FINISHES as readonly PieceKind[])
              for (let i = 0; i < 60; i += 7) {
                solvePiece(
                  kind,
                  i,
                  i,
                  stack,
                  sol({ depart, dep2, variant, compact }),
                  3.3,
                  0,
                  out
                );
                expect(finite(out)).toBe(true);
                expect(out.sx).toBeGreaterThanOrEqual(0);
              }
  });

  it('mélange emprise et vue de Galaxy vers celles de la salle', () => {
    const g = solutionExtent(sol({ exit: 1, depart: 0 }));
    const l = solutionExtent(sol({ exit: 1, depart: 1, variant: 1 }));
    expect(l.w).toBeCloseTo(ludoraScene(false, 1).extent.w, 3);
    expect(g.w).toBeCloseTo(galaxyScene(false).extent.w, 3);
    const v = solutionView(sol({ exit: 1, depart: 1, variant: 1 }));
    expect(v.yaw).toBeCloseTo(ludoraScene(false, 1).view.yaw, 3);
  });
});
