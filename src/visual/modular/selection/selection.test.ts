import { beforeAll, describe, expect, it } from 'vitest';
import { PROJECTS } from '@/content/projects';
import { LAYOUTS, newXf, type Xf } from '../solutions/layouts';
import {
  setSelectionPieceCount,
  solvePiece,
  solutionExtent,
  solutionView,
  type PieceKind,
  type SolState,
} from '../solutions/blend';
import { solutionsProgress } from '../journeyTimeline';
import { selectionScene, type SelFrame } from './index';
import { galaxyScene } from '../galaxy';
import { assignSlots, orderKey } from './transfer';

/**
 * PORT-3D-SELECTION-001 — la composition de Sélection est une donnée pure :
 * mêmes cubes que Solutions, réversible, sans valeur non finie, hors du sol.
 */
const FINISHES = ['g', 'a', 'o'] as const;
const scene = selectionScene(false);
const frame = (time: number, focus: number[], leave = 0): SelFrame => ({
  time,
  focus,
  compact: false,
  leave,
});
const NONE = PROJECTS.slice(0, 3).map(() => 0);

const finite = (o: Xf): boolean =>
  [o.x, o.y, o.z, o.sx, o.sy, o.sz, o.qx, o.qy, o.qz, o.qw, o.glow].every(
    Number.isFinite
  );

describe('composition de Sélection', () => {
  it('compte autant d’alvéoles que de projets du catalogue', () => {
    expect(scene.anchors).toHaveLength(PROJECTS.length);
  });

  it('place chaque cube sans valeur non finie ni taille négative, à tout instant et tout focus', () => {
    const o = newXf();
    for (const t of [0, 0.37, 1.9, 12.5])
      for (const focus of [NONE, [1, 0, 0], [0, 0.5, 0.5], [0, 0, 1]])
        for (const fin of FINISHES)
          for (const place of scene[fin]) {
            place(frame(t, focus), o);
            expect(finite(o)).toBe(true);
            expect(o.sx).toBeGreaterThanOrEqual(0);
            expect(o.sy).toBeGreaterThanOrEqual(0);
            expect(o.sz).toBeGreaterThanOrEqual(0);
          }
  });

  it('est une fonction pure du temps et du focus (deux appels, même pose)', () => {
    const a = newXf();
    const b = newXf();
    for (const fin of FINISHES)
      scene[fin].forEach((place, i) => {
        if (i % 7 !== 0) return;
        place(frame(3.3, [0.2, 0.8, 0]), a);
        place(frame(9.9, [0, 0, 1]), b);
        place(frame(3.3, [0.2, 0.8, 0]), b);
        expect(b).toEqual(a);
      });
  });

  it('garde toute la composition au-dessus du sol, au repos comme en focus', () => {
    const o = newXf();
    const floor = -scene.extent.h / 2;
    for (const focus of [NONE, [1, 0, 0], [0, 1, 0], [0, 0, 1]])
      for (const fin of FINISHES)
        for (const place of scene[fin]) {
          place(frame(1, focus), o);
          if (o.sx <= 0.001) continue;
          expect(o.y - o.sy / 2).toBeGreaterThan(floor - 0.01);
        }
  });

  it('met en avant un projet : la sculpture se réorganise et chaque projet a sa propre mise en avant', () => {
    const rest = newXf();
    const lit = newXf();
    const moved = [0, 0, 0];
    for (let project = 0; project < 3; project += 1) {
      const focus = NONE.map((_, i) => (i === project ? 1 : 0));
      for (const fin of FINISHES)
        for (const place of scene[fin]) {
          place(frame(0, NONE), rest);
          place(frame(0, focus), lit);
          if (Math.hypot(lit.x - rest.x, lit.y - rest.y, lit.z - rest.z) > 0.4)
            moved[project] += 1;
        }
    }
    for (const count of moved) expect(count).toBeGreaterThan(40);
  });

  it('replie la sculpture vers l’emplacement de Galaxy quand leave augmente, sans valeur non finie', () => {
    const o = newXf();
    const gx = scene.anchors[0];
    for (const leave of [0, 0.3, 0.7, 1])
      for (const fin of FINISHES)
        for (const place of scene[fin]) {
          place(frame(2, NONE, leave), o);
          expect(finite(o)).toBe(true);
        }
    // À mi-repli, la matière visible s’est rapprochée de l’ancre de Galaxy.
    const spread = (leave: number): number => {
      let sum = 0;
      let count = 0;
      for (const fin of FINISHES)
        for (const place of scene[fin]) {
          place(frame(2, NONE, leave), o);
          if (o.sx < 0.001) continue;
          sum += Math.hypot(o.x - gx[0], o.y - gx[1], o.z - gx[2]);
          count += 1;
        }
      return count ? sum / count : 0;
    };
    expect(spread(0.7)).toBeLessThan(spread(0));
  });

  it('propose une composition étroite propre, distincte de la large, et stable d’un appel à l’autre', () => {
    expect(selectionScene(true)).toBe(selectionScene(true));
    expect(selectionScene(false)).toBe(selectionScene(false));
    expect(selectionScene(true)).not.toBe(selectionScene(false));
    // Portrait : la sculpture vit dans une bande plus large que haute.
    expect(selectionScene(true).extent.w).toBeGreaterThan(
      selectionScene(true).extent.h
    );
  });
});

describe('association des pièces aux places', () => {
  it('ne donne chaque place qu’à une seule pièce et reste dans les bornes', () => {
    const pieceKeys = Array.from({ length: 300 }, (_, i) =>
      i % 9 === 0 ? null : orderKey(i % 11, (i * 3) % 17, (i * 5) % 13)
    );
    const slotKeys = Array.from({ length: 180 }, (_, i) =>
      orderKey((i * 7) % 19, i % 5, (i * 2) % 23)
    );
    const out = assignSlots(pieceKeys, slotKeys);
    const used = new Set<number>();
    out.forEach((slot) => {
      if (slot < 0) return;
      expect(slot).toBeLessThan(slotKeys.length);
      expect(used.has(slot)).toBe(false);
      used.add(slot);
    });
    // Toutes les places sont servies tant qu'il y a assez de pièces.
    expect(used.size).toBe(slotKeys.length);
  });

  it('est déterministe', () => {
    const keys = [3, null, 1, 7, 7, 2];
    const slots = [5, 1, 9, 4];
    expect(Array.from(assignSlots(keys, slots))).toEqual(
      Array.from(assignSlots(keys, slots))
    );
  });
});

describe('envol de Solutions vers Sélection', () => {
  beforeAll(() => {
    for (const fin of FINISHES)
      setSelectionPieceCount(
        fin,
        Math.max(
          scene[fin].length,
          galaxyScene(false)[fin].length,
          ...LAYOUTS.map((layout) => layout[fin].length)
        )
      );
  });
  const stack = newXf();
  stack.x = 0.1;
  stack.y = 0.2;
  stack.z = 0.3;
  stack.sx = stack.sy = stack.sz = 0.19;
  const state = (over: Partial<SolState>): SolState => ({
    build: 1,
    a: 0,
    b: 1,
    k: 0,
    exit: 0,
    wa: 1,
    wb: 1,
    ...over,
  });
  const solve = (kind: PieceKind, id: number, sol: SolState, t = 2.2): Xf => {
    const out = newXf();
    solvePiece(kind, id, id % 6, stack, sol, t, 0.3, out);
    return out;
  };
  const KINDS: PieceKind[] = ['g', 'a', 'o'];

  it('reste fini de la réalisation à la composition, puis au départ vers Galaxy', () => {
    for (const kind of KINDS)
      for (let id = 0; id < 60; id += 1)
        for (let v = 0; v <= 1.0001; v += 0.125) {
          expect(finite(solve(kind, id, state({ exit: v })))).toBe(true);
          expect(finite(solve(kind, id, state({ exit: 1, leave: v })))).toBe(
            true
          );
        }
  });

  it('est réversible : même état, même pose, quel que soit le chemin parcouru', () => {
    for (const kind of KINDS)
      for (let id = 0; id < 40; id += 1) {
        const target = solve(kind, id, state({ exit: 0.6 }));
        solve(kind, id, state({ exit: 1, leave: 0.4 }));
        solve(kind, id, state({ exit: 0.1 }));
        expect(solve(kind, id, state({ exit: 0.6 }))).toEqual(target);
      }
  });

  const DIAGONAL = Math.hypot(scene.extent.w, scene.extent.h) * 0.3;
  it('avance sans saut : une pièce ne franchit jamais plus d’un douzième de la diagonale de la composition par pas de 1 %', () => {
    for (const kind of KINDS)
      for (let id = 0; id < 80; id += 1) {
        let prev = solve(kind, id, state({ exit: 0 }));
        for (let v = 0.01; v <= 1.0001; v += 0.01) {
          const next = solve(kind, id, state({ exit: v }));
          expect(
            Math.hypot(next.x - prev.x, next.y - prev.y, next.z - prev.z)
          ).toBeLessThan(DIAGONAL / 12);
          prev = next;
        }
      }
  });

  it('arrive à la place exacte de Sélection quand exit = 1', () => {
    const lit = state({ exit: 1, focus: [0, 0, 0] });
    const a = solve('g', 3, lit);
    const b = solve('g', 3, { ...lit, a: 2, b: 1 });
    expect(b.x).toBeCloseTo(a.x, 6);
    expect(b.y).toBeCloseTo(a.y, 6);
  });

  it('laisse la composition de Sélection entière tant que leave = 0, puis la pose sur Galaxy quand leave = 1', () => {
    // PORT-3D-GALAXY-001 : le départ n'est plus un repli, la matière vole vers la composition de Galaxy.
    const rest = solve('g', 3, state({ exit: 1 }));
    const same = solve('g', 3, state({ exit: 1, leave: 0 }));
    expect(same).toEqual(rest);
    for (const kind of KINDS)
      for (let id = 0; id < 60; id += 1) {
        const out = solve(kind, id, state({ exit: 1, leave: 1 }));
        expect(finite(out)).toBe(true);
        expect(out.sx).toBeGreaterThanOrEqual(0);
      }
  });

  it('cadre la composition entière et lui donne une vue propre', () => {
    const extent = solutionExtent(state({ exit: 1 }));
    expect(extent.w).toBeCloseTo(scene.extent.w, 6);
    expect(extent.h).toBeCloseTo(scene.extent.h, 6);
    const view = solutionView(state({ exit: 1 }));
    expect(view.yaw).toBeCloseTo(scene.view.yaw, 6);
    expect(view.pitch).toBeCloseTo(scene.view.pitch, 6);
  });
});

describe('chronologie du défilement', () => {
  it('rend exit et leave bornés et monotones sur toute la page', () => {
    let lastExit = 0;
    let lastLeave = 0;
    for (let s = 0; s <= 1.0001; s += 0.005) {
      const p = solutionsProgress(s * 9000, 900, {
        offersTop: 2000,
        selectionTop: 5200,
        galaxyTop: 6400,
      } as never);
      expect(p.exit).toBeGreaterThanOrEqual(lastExit - 1e-9);
      expect(p.leave).toBeGreaterThanOrEqual(lastLeave - 1e-9);
      expect(p.exit).toBeLessThanOrEqual(1);
      expect(p.leave).toBeLessThanOrEqual(1);
      lastExit = p.exit;
      lastLeave = p.leave;
    }
  });
});
