import { describe, expect, it } from 'vitest';
import { galaxyScene } from '../galaxy';
import { newXf } from '../solutions/xf';
import { solvePiece, type PieceKind, type SolState } from '../solutions/blend';
import type { SelFrame, SelectionScene } from '../selection/kit';
import {
  CARD_H,
  COMPACT_SCALE,
  ENV_H,
  ENV_W,
  FOLD_OPEN,
  SEAL_DROP,
  SEAL_FROM,
  SLIDE_DX,
  SLIDE_DY,
  SLIDE_DZ,
  SLIDE_FROM,
  SLIDE_TO,
  TEXT_ROWS,
  contactScene,
  sealOf,
  slideOf,
} from './scene';

/**
 * PORT-3D-CONTACT-004 — « Le courrier », rendu affiné : logique déterministe de la composition (lettre, enveloppe,
 * glissement et dépliage de la feuille, cachet, emprise, appui au sol, budget de pièces). L'ancrage sous inclinaison est dans grounding.test.ts.
 */

const frame = (compact: boolean, seat?: number): SelFrame => ({
  time: 0,
  focus: [0, 0, 0],
  compact,
  leave: 0,
  depart: 0,
  seat,
});

interface Box {
  fin: 'g' | 'a' | 'o';
  index: number;
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}
function boxes(scene: SelectionScene, f: SelFrame): Box[] {
  const xf = newXf();
  const out: Box[] = [];
  for (const fin of ['g', 'a', 'o'] as const)
    scene[fin].forEach((place, index) => {
      place(f, xf);
      out.push({
        fin,
        index,
        x: xf.x,
        y: xf.y,
        z: xf.z,
        sx: xf.sx,
        sy: xf.sy,
        sz: xf.sz,
        qx: xf.qx,
        qy: xf.qy,
        qz: xf.qz,
        qw: xf.qw,
      });
    });
  return out;
}

/** Ordonnée minimale et maximale des sommets des boîtes orientées. */
function verticalSpan(list: Box[]): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (const b of list) {
    // Demi-hauteur d'une boîte orientée : somme des |composantes y| des trois demi-axes.
    const { qx: x, qy: y, qz: z, qw: w } = b;
    const r11 = 2 * (x * y + w * z);
    const r12 = 1 - 2 * (x * x + z * z);
    const r13 = 2 * (y * z - w * x);
    const half =
      (Math.abs(r11) * b.sx + Math.abs(r12) * b.sy + Math.abs(r13) * b.sz) / 2;
    min = Math.min(min, b.y - half);
    max = Math.max(max, b.y + half);
  }
  return { min, max };
}

describe('Contact : le courrier', () => {
  it('compose une lettre : enveloppe, bordure, plis, timbre, feuille, lignes de texte et cachet', () => {
    const scene = contactScene(false);
    expect(scene.id).toBe('contact');
    const all = boxes(scene, frame(false, 1));
    const counts = {
      g: all.filter((b) => b.fin === 'g').length,
      a: all.filter((b) => b.fin === 'a').length,
      o: all.filter((b) => b.fin === 'o').length,
    };
    // Graphite : enveloppe, empreinte du cachet, fenêtre du timbre et au moins une ligne de texte par rangée.
    expect(counts.g).toBeGreaterThanOrEqual(3 + TEXT_ROWS);
    // Alu : plis, feuille, seconde enveloppe, timbre et la moitié de la bordure.
    expect(counts.a).toBeGreaterThanOrEqual(8);
    // Accent : le cachet et l'autre moitié de la bordure « par avion ».
    expect(counts.o).toBeGreaterThanOrEqual(6);
  });

  it('est déterministe : deux constructions donnent les mêmes poses, sans dépendre du temps', () => {
    const a = boxes(contactScene(false), frame(false, 1));
    const b = boxes(contactScene(false), { ...frame(false, 1), time: 37.5 });
    expect(b).toEqual(a);
  });

  it('pose le pied de la composition au sol et la centre dans son emprise', () => {
    for (const compact of [false, true]) {
      const scene = contactScene(compact);
      const span = verticalSpan(boxes(scene, frame(compact, 1)));
      expect(span.min).toBeCloseTo(-scene.extent.h / 2, 6);
      expect(span.max).toBeCloseTo(scene.extent.h / 2, 6);
    }
  });

  it('emprise : une composition large et basse, de l’ordre de l’enveloppe', () => {
    const { w, h } = contactScene(false).extent;
    expect(w).toBeGreaterThan(ENV_W * 0.9);
    expect(w).toBeLessThan(ENV_W * 1.5);
    expect(h).toBeGreaterThan(ENV_H * 0.8);
    expect(h).toBeLessThan(ENV_H * 1.5);
    expect(w).toBeGreaterThan(h);
  });

  it('cadre étroit : même composition (mêmes pièces) à l’échelle du cadre', () => {
    const wide = contactScene(false);
    const narrow = contactScene(true);
    for (const fin of ['g', 'a', 'o'] as const)
      expect(narrow[fin]).toHaveLength(wide[fin].length);
    expect(narrow.extent.w).toBeCloseTo(wide.extent.w * COMPACT_SCALE, 9);
    expect(narrow.extent.h).toBeCloseTo(wide.extent.h * COMPACT_SCALE, 9);
    expect(contactScene(false)).toBe(wide);
  });

  it('le budget de pièces reste sous la réserve existante (aucune pièce de plus à créer)', () => {
    for (const compact of [false, true])
      for (const fin of ['g', 'a', 'o'] as const)
        expect(contactScene(compact)[fin].length).toBeLessThanOrEqual(
          galaxyScene(compact)[fin].length
        );
  });

  it('la feuille se déplie en se posant : le panneau haut se couche, le bas reste plan', () => {
    const scene = contactScene(false);
    const rest = boxes(scene, frame(false, 1));
    const flight = boxes(scene, frame(false, 0));
    // Rotation autour de l'axe x local des boîtes de papier : le panneau haut tourne plus que le bas en vol.
    const tilt = (b: Box): number => 2 * Math.atan2(b.qx, b.qw);
    const papers = rest
      .map((b, i) => ({ r: b, f: flight[i], i }))
      .filter(({ r }) => r.fin === 'a' && r.sx > 6 && r.sy > 2.5);
    expect(papers.length).toBeGreaterThanOrEqual(2);
    const swing = papers.map(({ r, f }) => Math.abs(tilt(f) - tilt(r)));
    expect(Math.max(...swing)).toBeGreaterThan(FOLD_OPEN[1] * 0.5);
    expect(Math.min(...swing)).toBeLessThan(0.05);
  });

  it('`slideOf` et `sealOf` : bornés, monotones, purs ; absents = posés', () => {
    expect(slideOf(undefined)).toBe(1);
    expect(sealOf(undefined)).toBe(1);
    expect(slideOf(0)).toBe(0);
    expect(sealOf(0)).toBe(0);
    expect(slideOf(1)).toBe(1);
    expect(sealOf(1)).toBe(1);
    expect(slideOf(SLIDE_FROM)).toBe(0);
    expect(slideOf(SLIDE_TO)).toBe(1);
    expect(sealOf(SEAL_FROM)).toBe(0);
    let slide = 0;
    let seal = 0;
    for (let i = 0; i <= 200; i += 1) {
      const s = i / 200;
      expect(slideOf(s)).toBe(slideOf(s));
      expect(slideOf(s)).toBeGreaterThanOrEqual(slide - 1e-12);
      expect(sealOf(s)).toBeGreaterThanOrEqual(seal - 1e-12);
      slide = slideOf(s);
      seal = sealOf(s);
    }
  });

  it('la feuille glisse sur l’enveloppe (déplacement borné), puis le cachet descend en dernier', () => {
    const scene = contactScene(false);
    const rest = boxes(scene, frame(false, 1));
    const start = boxes(scene, frame(false, 0));
    let moved = 0;
    let still = 0;
    for (let i = 0; i < rest.length; i += 1) {
      const d = Math.hypot(
        start[i].x - rest[i].x,
        start[i].y - rest[i].y,
        start[i].z - rest[i].z
      );
      if (d > 1e-9) {
        moved += 1;
        // Aucune pièce ne s'éloigne de plus que le glissement, le relèvement du pli du panneau haut et la chute du cachet.
        expect(d).toBeLessThan(
          Math.hypot(SLIDE_DX, SLIDE_DY, SLIDE_DZ) +
            CARD_H * Math.sin(FOLD_OPEN[1]) +
            SEAL_DROP
        );
      } else still += 1;
    }
    // La feuille, ses lignes et le cachet bougent ; l'enveloppe, la bordure et le timbre restent en place.
    expect(moved).toBeGreaterThan(TEXT_ROWS + 3);
    expect(still).toBeGreaterThan(20);
    // Le cachet (accent) ne bouge que si `seat` > SEAL_FROM : à mi-vol de la feuille il est encore en l'air.
    const mid = boxes(scene, frame(false, (SLIDE_FROM + SLIDE_TO) / 2));
    const high = boxes(scene, frame(false, SEAL_FROM));
    const sealIndex = rest.findIndex(
      (b) => b.fin === 'o' && Math.abs(b.sx - b.sy) < 1e-6 && b.sx > 0.3
    );
    expect(sealIndex).toBeGreaterThanOrEqual(0);
    expect(high[sealIndex].z).toBeGreaterThan(rest[sealIndex].z + 0.05);
    expect(mid[sealIndex].z).toBeGreaterThanOrEqual(high[sealIndex].z - 1e-9);
  });
});

describe('Contact : état posé (sans recalcul des étapes précédentes)', () => {
  it('la pose à `dep5` = 1 est la limite continue du vol, sans saut, pour chaque pièce', () => {
    const stack = newXf();
    stack.sx = stack.sy = stack.sz = 0.19;
    const a = newXf();
    const b = newXf();
    const sol = (dep5: number, compact: number): SolState => ({
      build: 1,
      a: 0,
      b: 0,
      k: 0,
      exit: 1,
      leave: 1,
      depart: 1,
      dep2: 1,
      dep3: 1,
      dep4: 1,
      dep5,
      wa: 0,
      wb: 0,
      compact,
    });
    for (const compact of [0, 1])
      for (const kind of ['g', 'a', 'o'] as PieceKind[])
        for (let i = 0; i < 60; i += 1) {
          solvePiece(kind, i, i, stack, sol(1, compact), 1.7, 0.2, a);
          solvePiece(kind, i, i, stack, sol(1 - 1e-9, compact), 1.7, 0.2, b);
          // Une pièce sans place est repliée à taille nulle : sa position n'a pas de sens visible.
          const invisible = a.sx + a.sy + a.sz + b.sx + b.sy + b.sz < 1e-6;
          for (const key of ['x', 'y', 'z', 'sx', 'sy', 'sz'] as const)
            if (!invisible || key.startsWith('s'))
              expect(Math.abs(a[key] - b[key])).toBeLessThan(1e-3);
        }
  });
});
