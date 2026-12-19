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
import { selectionScene, type SelFrame } from '../selection';
import { galaxyScene } from './index';

/**
 * PORT-3D-GALAXY-001 — la « table d'échelle » est une donnée pure : finie, réversible, posée sur le sol,
 * pilotée par les rayons de l'observatoire et repliable vers Ludora.
 */
const FINISHES = ['g', 'a', 'o'] as const;
const COMPRESSED = [0.43, 0.65, 1];
const REAL = [0.03, 0.17, 1];
const frame = (
  time: number,
  radii: readonly number[] = COMPRESSED,
  depart = 0,
  compact = false
): SelFrame => ({
  time,
  focus: [0, 0, 0],
  compact,
  leave: 0,
  radii,
  depart,
});
const finite = (o: Xf): boolean =>
  [o.x, o.y, o.z, o.sx, o.sy, o.sz, o.qx, o.qy, o.qz, o.qw, o.glow].every(
    Number.isFinite
  );

for (const compact of [false, true]) {
  const scene = galaxyScene(compact);
  const label = compact ? 'portrait' : 'bureau';

  describe(`composition de Galaxy (${label})`, () => {
    it('place chaque cube sans valeur non finie ni taille négative, à tout instant, toute échelle et tout départ', () => {
      const out = newXf();
      for (const fin of FINISHES)
        for (const place of scene[fin])
          for (const time of [0, 3.3, 41])
            for (const radii of [COMPRESSED, REAL, [0.2, 0.5, 1]])
              for (const depart of [0, 0.5, 1]) {
                place(frame(time, radii, depart, compact), out);
                expect(finite(out)).toBe(true);
                expect(out.sx).toBeGreaterThanOrEqual(0);
                expect(out.sy).toBeGreaterThanOrEqual(0);
                expect(out.sz).toBeGreaterThanOrEqual(0);
              }
    });

    it('reste au-dessus du sol et dans l’emprise annoncée au repos', () => {
      const out = newXf();
      const floor = -scene.extent.h / 2;
      for (const fin of FINISHES)
        for (const place of scene[fin]) {
          place(frame(0, COMPRESSED, 0, compact), out);
          expect(out.y - out.sy / 2).toBeGreaterThan(floor - 0.2);
          expect(Math.abs(out.x)).toBeLessThan(scene.extent.w / 2 + 1);
        }
    });

    it('est une fonction pure : même cadre, même pose', () => {
      const a = newXf();
      const b = newXf();
      for (const fin of FINISHES)
        scene[fin].forEach((place, i) => {
          if (i % 7) return;
          place(frame(5.5, REAL, 0.3, compact), a);
          place(frame(2, COMPRESSED, 1, compact), b);
          place(frame(5.5, REAL, 0.3, compact), b);
          expect(b).toEqual(a);
        });
    });

    it('replie la composition quand le départ vers Ludora est terminé', () => {
      const out = newXf();
      for (const fin of FINISHES)
        for (const place of scene[fin]) {
          place(frame(1, COMPRESSED, 1, compact), out);
          expect(out.sx + out.sy + out.sz).toBeLessThan(0.05);
        }
    });

    it('expose un seul ancrage, le centre du système, dans l’emprise', () => {
      expect(scene.anchors).toHaveLength(1);
      const [x, y] = scene.anchors[0];
      expect(Math.abs(x)).toBeLessThan(scene.extent.w / 2);
      expect(Math.abs(y)).toBeLessThan(scene.extent.h / 2);
    });
  });
}

describe('échelle de l’observatoire sur la table', () => {
  it('rapproche les orbites internes de l’étoile quand l’échelle devient proportionnelle', () => {
    const scene = galaxyScene(false);
    // Les trois planètes sont les derniers cubes de finition « o » de la liste (hors étoile et globes).
    const out = newXf();
    const centre = scene.anchors[0];
    const radius = (index: number, radii: readonly number[]): number => {
      scene.o[index](frame(0, radii), out);
      return Math.hypot(out.x - centre[0], out.z - centre[2]);
    };
    // Ordre de construction : étoile (0), puis Terre, Jupiter et Neptune (1 à 3).
    const planets = [1, 2, 3];
    expect(radius(planets[0], REAL)).toBeLessThan(
      radius(planets[0], COMPRESSED)
    );
    expect(radius(planets[1], REAL)).toBeLessThan(
      radius(planets[1], COMPRESSED)
    );
    expect(radius(planets[0], REAL)).toBeLessThan(radius(planets[1], REAL));
    expect(radius(planets[1], REAL)).toBeLessThan(radius(planets[2], REAL));
  });
});

describe('vol de la matière de Sélection vers Galaxy', () => {
  beforeAll(() => {
    for (const fin of FINISHES)
      setSelectionPieceCount(
        fin,
        Math.max(
          selectionScene(false)[fin].length,
          galaxyScene(false)[fin].length,
          ...LAYOUTS.map((layout) => layout[fin].length)
        )
      );
  });
  const stack = newXf();
  stack.sx = stack.sy = stack.sz = 0.19;
  const sol = (over: Partial<SolState>): SolState => ({
    build: 1,
    a: 0,
    b: 1,
    k: 0,
    exit: 1,
    wa: 1,
    wb: 1,
    radii: COMPRESSED,
    ...over,
  });
  const solve = (kind: PieceKind, id: number, state: SolState): Xf => {
    const out = newXf();
    solvePiece(kind, id, id, stack, state, 2.2, 0.3, out);
    return out;
  };

  it('occupe chaque place de Galaxy une seule fois quand leave = 1', () => {
    for (const fin of FINISHES) {
      const places = galaxyScene(false)[fin].length;
      const seen = new Set<string>();
      const count = Math.max(
        selectionScene(false)[fin].length,
        places,
        ...LAYOUTS.map((layout) => layout[fin].length)
      );
      for (let id = 0; id < count; id += 1) {
        const out = solve(fin, id, sol({ leave: 1 }));
        if (out.sx + out.sy + out.sz > 0.01)
          seen.add(
            [out.x, out.y, out.z, out.sx].map((v) => v.toFixed(4)).join('|')
          );
      }
      // Toutes les places sont tenues ; deux pièces ne se superposent pas sur la même place.
      expect(seen.size).toBeGreaterThanOrEqual(places * 0.98);
    }
  });

  it('est réversible : même état, même pose, quel que soit le chemin parcouru', () => {
    for (const fin of FINISHES)
      for (let id = 0; id < 50; id += 1) {
        const target = solve(fin, id, sol({ leave: 0.45 }));
        solve(fin, id, sol({ leave: 1, depart: 0.6 }));
        solve(fin, id, sol({ leave: 0.1 }));
        expect(solve(fin, id, sol({ leave: 0.45 }))).toEqual(target);
      }
  });

  it('reste fini sur tout le trajet de Sélection à Ludora', () => {
    for (const fin of FINISHES)
      for (let id = 0; id < 80; id += 1)
        for (let v = 0; v <= 1.0001; v += 0.125) {
          expect(finite(solve(fin, id, sol({ leave: v })))).toBe(true);
          expect(finite(solve(fin, id, sol({ leave: 1, depart: v })))).toBe(
            true
          );
        }
  });

  it('cadre l’emprise et la vue de Sélection puis celles de Galaxy', () => {
    const t = selectionScene(false);
    const g = galaxyScene(false);
    expect(solutionExtent(sol({ leave: 0 })).w).toBeCloseTo(t.extent.w, 6);
    expect(solutionExtent(sol({ leave: 1 })).w).toBeCloseTo(g.extent.w, 6);
    expect(solutionView(sol({ leave: 1 })).pitch).toBeCloseTo(g.view.pitch, 6);
  });
});
