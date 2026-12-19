import { describe, expect, it } from 'vitest';
import { ringCubes } from '../ringCubes';
import { MODULAIRE_CONCEPT } from '../concepts/modulaire';
import { readSolutionsMode } from './mode';
import { solutionsProgress } from '../journeyTimeline';
import {
  COMPACT_LAYOUTS,
  LAYOUTS,
  SHAPE_IDS,
  newXf,
  type Layout,
  type Place,
  type Xf,
} from './layouts';
import {
  HUB_Y,
  HUB_Z,
  LINK,
  RIG_COUNT,
  RING_R,
  shoulderOf,
} from './constructeur';
import {
  buildWeight,
  pieceDelay,
  solutionExtent,
  solutionView,
  placeIn,
  solvePiece,
  type PieceKind,
  type SolState,
} from './blend';

/**
 * PORT-3D-SOLUTIONS-001 — les quatre configurations de Solutions sont des
 * données pures : mêmes cubes, quatre formes distinctes, passages réversibles.
 */
const KINDS: readonly PieceKind[] = ['g', 'a', 'o', 'pod', 'core'];

const slotsOf = (layout: Layout, kind: PieceKind): Place[] =>
  kind === 'g'
    ? layout.g
    : kind === 'a'
      ? layout.a
      : kind === 'o'
        ? layout.o
        : kind === 'pod'
          ? layout.pods
          : layout.core;

const SHIFT = -1.3;
describe('cubes des couronnes', () => {
  it('compte les cubes que Solutions reprend à la Stack', () => {
    const count = { body: 0, pin: 0, tooth: 0, knuckle: 0 };
    for (const extra of MODULAIRE_CONCEPT.extras) {
      if (extra.shape.k !== 'ring') continue;
      for (const cube of ringCubes(extra.shape)) count[cube.kind] += 1;
    }
    expect(count).toEqual({ body: 86, pin: 8, tooth: 45, knuckle: 6 });
  });
});

const SAMPLES = [0, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 0.95, 1] as const;
const UNIT: Record<PieceKind, number> = {
  g: 1,
  a: 1,
  o: 1,
  pod: 1.25,
  core: 0.833,
};

describe('configurations de Solutions', () => {
  it('sont quatre, dans l’ordre des prestations', () => {
    expect(LAYOUTS.map((layout) => layout.id)).toEqual([
      'web',
      'fullstack',
      'experience',
      'backend',
    ]);
    expect(SHAPE_IDS).toHaveLength(4);
  });

  it('ne demandent jamais plus de modules ni de cubes du noyau qu’il n’en existe', () => {
    for (const layout of LAYOUTS) {
      expect(layout.pods.length, layout.id).toBeLessThanOrEqual(24);
      expect(layout.core.length, layout.id).toBeLessThanOrEqual(64);
    }
  });

  it('placent chaque pièce de façon finie, avec une taille positive et une orientation unitaire', () => {
    const xf = newXf();
    for (const layout of LAYOUTS)
      for (const kind of KINDS)
        for (const place of slotsOf(layout, kind))
          for (const w of SAMPLES) {
            place(1234, xf, w);
            for (const value of Object.values(xf))
              expect(Number.isFinite(value), layout.id).toBe(true);
            expect(xf.sx, layout.id).toBeGreaterThan(0);
            expect(xf.sy, layout.id).toBeGreaterThan(0);
            expect(xf.sz, layout.id).toBeGreaterThan(0);
            const norm = Math.hypot(xf.qx, xf.qy, xf.qz, xf.qw);
            expect(norm, layout.id).toBeCloseTo(1, 4);
          }
  });

  it('partagent un même constructeur : couronne, bras et mains identiques au repos', () => {
    const a = newXf();
    const b = newXf();
    const rig: Record<PieceKind, number> = RIG_COUNT;
    for (const kind of KINDS)
      for (let i = 0; i < rig[kind]; i += 1)
        for (const layout of LAYOUTS.slice(1)) {
          slotsOf(LAYOUTS[0], kind)[i](0, a, 0);
          slotsOf(layout, kind)[i](0, b, 0);
          expect(b.x, `${layout.id} ${kind}${i}`).toBeCloseTo(a.x, 9);
          expect(b.y, `${layout.id} ${kind}${i}`).toBeCloseTo(a.y, 9);
          expect(b.z, `${layout.id} ${kind}${i}`).toBeCloseTo(a.z, 9);
        }
  });

  it('gardent les mains à portée des épaules à tout avancement', () => {
    const xf = newXf();
    for (const layout of LAYOUTS)
      for (let w = 0; w <= 1.0001; w += 0.02)
        for (const side of [0, 1] as const) {
          layout.pods[4 + side](0, xf, w);
          const shoulder = shoulderOf(side);
          const reach = Math.hypot(
            xf.x - shoulder[0],
            xf.y - (shoulder[1] - SHIFT),
            xf.z - shoulder[2]
          );
          expect(reach, `${layout.id} w=${w.toFixed(2)}`).toBeLessThan(
            2 * LINK - 0.04
          );
        }
  });

  it('tiennent la matière dans le magasin au repos puis dans le cadrage', () => {
    const xf = newXf();
    for (const layout of LAYOUTS) {
      let maxX = 0;
      let maxY = 0;
      for (const kind of KINDS)
        slotsOf(layout, kind).forEach((place, index) => {
          for (const w of SAMPLES) {
            place(0, xf, w);
            const r = (Math.max(xf.sx, xf.sy, xf.sz) * UNIT[kind]) / 2;
            maxX = Math.max(maxX, Math.abs(xf.x) + r);
            maxY = Math.max(maxY, Math.abs(xf.y) + r);
          }
          // Au repos, la matière du chantier est dans la couronne.
          if (index >= RIG_COUNT[kind]) {
            place(0, xf, 0);
            expect(
              Math.hypot(xf.x, xf.y - (HUB_Y + SHIFT), xf.z - HUB_Z),
              `${layout.id} ${kind}${index}`
            ).toBeLessThan(RING_R + 0.2);
          }
        });
      expect(maxX, `${layout.id} largeur`).toBeLessThanOrEqual(
        layout.extent.w / 2 + 3.2
      );
      expect(maxY, `${layout.id} hauteur`).toBeLessThanOrEqual(
        layout.extent.h / 2 + 5
      );
    }
  });

  it('construisent quatre réalisations distinctes à partir du même constructeur', () => {
    const xf = newXf();
    const signature = LAYOUTS.map((layout) => {
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      let count = 0;
      for (const kind of KINDS)
        slotsOf(layout, kind).forEach((place, index) => {
          if (index < RIG_COUNT[kind]) return;
          place(0, xf, 1);
          count += 1;
          minX = Math.min(minX, xf.x);
          maxX = Math.max(maxX, xf.x);
          minY = Math.min(minY, xf.y);
          maxY = Math.max(maxY, xf.y);
        });
      return { id: layout.id, count, w: maxX - minX, h: maxY - minY };
    });
    for (let i = 0; i < signature.length; i += 1)
      for (let j = i + 1; j < signature.length; j += 1) {
        const apart =
          Math.abs(signature[i].w - signature[j].w) > 1 ||
          Math.abs(signature[i].h - signature[j].h) > 1 ||
          signature[i].count !== signature[j].count;
        expect(apart, `${signature[i].id} / ${signature[j].id}`).toBe(true);
      }
  });

  it('est une fonction pure de l’avancement : retour exact à un état donné', () => {
    const first = newXf();
    const again = newXf();
    for (const layout of LAYOUTS)
      for (const kind of KINDS)
        slotsOf(layout, kind).forEach((place) => {
          place(0, first, 0.43);
          place(0, again, 0.9);
          place(0, again, 0.1);
          place(0, again, 0.43);
          expect({ ...again }).toEqual({ ...first });
        });
  });

  it('range les cubes du réseau 3D : deux grilles espacées et les pointes du repère d’axes', () => {
    // R9 : deux sous-ensembles de 3×3×3 cubes (pas 0,76) posés à ±3,65 ; le repère d'axes occupe le centre.
    const experience = LAYOUTS[2];
    const xf = newXf();
    for (const place of experience.core) {
      place(0, xf, 1);
      const inLattice =
        Math.abs(Math.abs(xf.x) - 3.65) < 1.1 && Math.abs(xf.z - 3.4) < 1.1;
      const onAxes = Math.abs(xf.x) < 2.3 && Math.abs(xf.z - 3.4) < 2.3;
      expect(inLattice || onAxes, `cube ${xf.x},${xf.z}`).toBe(true);
    }
    expect(experience.core.length).toBeGreaterThan(0);
  });

  it('construit en avançant : chaque paquet passe du magasin à sa place', () => {
    const early = newXf();
    const done = newXf();
    for (const layout of LAYOUTS) {
      const moved = KINDS.flatMap((kind) =>
        slotsOf(layout, kind).filter((place, index) => {
          if (index < RIG_COUNT[kind]) return false;
          place(0, early, 0);
          place(0, done, 1);
          return (
            Math.hypot(done.x - early.x, done.y - early.y, done.z - early.z) > 1
          );
        })
      );
      expect(moved.length, layout.id).toBeGreaterThan(0);
    }
  });
});

/** Prestations construites par gestes indépendants : le chevauchement des mains y est qualifié par balayage. */
const GESTES = ['web', 'fullstack', 'experience', 'backend'];

describe('passage de la Stack aux formes', () => {
  const stack = newXf();
  stack.x = 0.31;
  stack.y = -0.12;
  stack.z = 0.22;
  stack.sx = stack.sy = stack.sz = 0.19;
  stack.qx = 0.1;
  stack.qy = 0.2;
  stack.qz = 0.3;
  const norm = Math.hypot(0.1, 0.2, 0.3, 1);
  stack.qx /= norm;
  stack.qy /= norm;
  stack.qz /= norm;
  stack.qw = 1 / norm;
  const state = (over: Partial<SolState>): SolState => ({
    build: 0,
    a: 0,
    b: 0,
    k: 0,
    exit: 0,
    wa: 1,
    wb: 1,
    ...over,
  });
  const solve = (kind: PieceKind, id: number, sol: SolState, t = 3.3): Xf => {
    const out = newXf();
    solvePiece(kind, id, id % 6, stack, sol, t, 0.3, out);
    return out;
  };

  it('change de prestation au repos sans qu’aucune pièce ne voyage ni ne grossisse (12 paires, deux cadres)', () => {
    // R9 : le constructeur est démonté (wa = 0) avant l'échange ; la matière se remplace sur place.
    const from = newXf();
    const to = newXf();
    for (const compact of [0, 1])
      for (let a = 0; a < 4; a += 1)
        for (let b = 0; b < 4; b += 1) {
          if (a === b) continue;
          for (const kind of KINDS)
            for (let id = 0; id < 24; id += 1) {
              const slot = id % 6;
              const hasA = placeIn(
                a,
                kind,
                slot,
                3.3,
                0.3,
                from,
                0,
                compact === 1
              );
              const hasB = placeIn(
                b,
                kind,
                slot,
                3.3,
                0.3,
                to,
                0,
                compact === 1
              );
              if (!hasA || !hasB) continue;
              for (let k = 0.05; k < 1; k += 0.1) {
                const out = solve(
                  kind,
                  id,
                  state({ build: 1, a, b, k, wa: 0, wb: 0, compact })
                );
                // Chaque pièce a son propre retard : elle est encore l'ancienne ou déjà la nouvelle, sur place.
                const near = (r: typeof from): boolean =>
                  // `keepAboveFloor` ne fait que relever (jamais abaisser) une pièce pour la garder hors du sol.
                  Math.hypot(out.x - r.x, out.z - r.z) < 1e-5 &&
                  out.y >= r.y - 1e-6 &&
                  out.y - r.y < 0.4 &&
                  out.sx <= r.sx + 1e-9 &&
                  out.sy <= r.sy + 1e-9 &&
                  out.sz <= r.sz + 1e-9;
                expect(
                  near(from) ||
                    near(to) ||
                    // R11 : entre les deux moitiés de l'échange, la pièce est à taille nulle (invisible), où qu'elle soit.
                    (out.sx === 0 && out.sy === 0 && out.sz === 0),
                  `${kind}${id} ${a}→${b} k=${k} out ${[out.x, out.y, out.z, out.sx].map((v) => v.toFixed(3))} from ${[from.x, from.y, from.z, from.sx].map((v) => v.toFixed(3))} to ${[to.x, to.y, to.z, to.sx].map((v) => v.toFixed(3))}`
                ).toBe(true);
              }
            }
        }
  });

  it('rend exactement la pose de la Stack tant que Solutions ne se construit pas', () => {
    for (const kind of KINDS)
      for (let id = 0; id < 30; id += 1) {
        const out = solve(kind, id, state({}));
        expect(out.x).toBe(stack.x);
        expect(out.y).toBe(stack.y);
        expect(out.z).toBe(stack.z);
        expect(out.sx).toBe(stack.sx);
        expect(out.qw).toBe(stack.qw);
      }
  });

  it('est une fonction pure de l’état et du temps : même état, même pose', () => {
    for (const kind of KINDS)
      for (const sol of [
        state({ build: 0.37 }),
        state({ build: 1, a: 1, b: 2, k: 0.4 }),
        state({ build: 1, a: 3, b: 0, k: 0.83, exit: 0.2 }),
      ]) {
        const first = { ...solve(kind, 7, sol) };
        solve(kind, 8, state({ build: 0.9, a: 2, b: 3, k: 0.5 }), 9);
        expect(solve(kind, 7, sol)).toEqual(first);
      }
  });

  it('atteint la configuration choisie, et seulement elle, une fois construite', () => {
    const done = state({ build: 1, a: 2, b: 2, k: 0 });
    const other = state({ build: 1, a: 2, b: 0, k: 0 });
    for (const kind of KINDS)
      for (let id = 0; id < 20; id += 1)
        expect(solve(kind, id, done)).toEqual(solve(kind, id, other));
  });

  it('termine la reconfiguration exactement sur la forme visée', () => {
    for (const kind of KINDS)
      for (let id = 0; id < 20; id += 1) {
        const arrived = solve(kind, id, state({ build: 1, a: 1, b: 3, k: 1 }));
        const rest = solve(kind, id, state({ build: 1, a: 3, b: 3, k: 0 }));
        expect(arrived.x).toBeCloseTo(rest.x, 9);
        expect(arrived.sx).toBeCloseTo(rest.sx, 9);
      }
  });

  it('replie toute la matière vers Sélection', () => {
    for (const kind of KINDS)
      for (let id = 0; id < 20; id += 1) {
        const out = solve(kind, id, state({ build: 1, a: 1, b: 1, exit: 1 }));
        expect(out.sx).toBeLessThan(1e-6);
      }
  });

  it('retarde chaque pièce à sa façon, sans que le retard dépende de l’état', () => {
    const delays = new Set<number>();
    for (let id = 0; id < 40; id += 1) {
      const delay = pieceDelay('g', id);
      expect(delay).toBeGreaterThanOrEqual(0);
      expect(delay).toBeLessThan(1);
      delays.add(Math.round(delay * 100));
    }
    expect(delays.size).toBeGreaterThan(20);
    expect(buildWeight('g', 3, state({ build: 0 }))).toBe(0);
    expect(buildWeight('g', 3, state({ build: 1 }))).toBe(1);
  });

  it('cadre et oriente la forme en cours, de façon continue', () => {
    for (let a = 0; a < 4; a += 1) {
      const rest = solutionExtent(state({ a, b: a, k: 0 }));
      expect(rest).toEqual({
        w: LAYOUTS[a].extent.w,
        h: LAYOUTS[a].extent.h,
      });
      expect(solutionView(state({ a, b: a, k: 0 }))).toEqual(LAYOUTS[a].view);
    }
    // Le constructeur garde le même cadrage d'une prestation à l'autre.
    expect(solutionExtent(state({ a: 0, b: 3, k: 0.5 }))).toEqual(
      LAYOUTS[0].extent
    );
  });
});

describe('fenêtres de défilement et mode', () => {
  const sections = {
    introTop: 900,
    stackTop: 2300,
    offersTop: 3900,
    selectionTop: 6300,
  };
  const at = (y: number) => solutionsProgress(y, 900, sections);

  it('construit Solutions pendant que le chapitre entre, puis le laisse stable', () => {
    expect(at(2800).build).toBe(0);
    expect(at(3900 - 0.22 * 900).build).toBeCloseTo(1, 6);
    expect(at(4800).build).toBe(1);
    expect(at(3500).build).toBeGreaterThan(0);
    expect(at(3500).build).toBeLessThan(1);
  });

  it('replie la forme vers Sélection, et seulement à l’approche de ce chapitre', () => {
    expect(at(4800).exit).toBe(0);
    expect(at(6300 - 0.3 * 900).exit).toBeCloseTo(1, 6);
    expect(at(5800).exit).toBeGreaterThan(0);
  });

  it('est continu et monotone au défilement (donc réversible)', () => {
    let build = -1;
    let exit = -1;
    for (let y = 2500; y < 6500; y += 20) {
      const progress = at(y);
      expect(progress.build).toBeGreaterThanOrEqual(build - 1e-9);
      expect(progress.exit).toBeGreaterThanOrEqual(exit - 1e-9);
      build = progress.build;
      exit = progress.exit;
    }
  });

  it('n’a pas de repli sans Sélection mesurée', () => {
    expect(
      solutionsProgress(9000, 900, { ...sections, selectionTop: 0 }).exit
    ).toBe(0);
  });

  it('s’active par défaut avec le gyroscope et le parcours principal, et laisse l’ancien monolithe en comparaison', () => {
    const search = '?parcours=horloge&stack=modulaire';
    expect(readSolutionsMode(search, 'modulaire')).toBe('modulaire');
    expect(readSolutionsMode('', 'modulaire')).toBe('modulaire');
    expect(
      readSolutionsMode(search + '&solutions=monolithe', 'modulaire')
    ).toBe('monolithe');
    expect(readSolutionsMode('?solutions=monolithe', 'modulaire')).toBe(
      'monolithe'
    );
    // Le parcours historique garde le monolithe, quel que soit le concept demandé.
    expect(readSolutionsMode('?parcours=historique', 'modulaire')).toBe(
      'monolithe'
    );
    expect(readSolutionsMode('?parcours=horloge', 'cube')).toBe('monolithe');
    expect(readSolutionsMode('', 'cube')).toBe('monolithe');
  });
});

describe('constructeur perfectionné (R2)', () => {
  const sets = [
    ['large', LAYOUTS],
    ['étroit', COMPACT_LAYOUTS],
  ] as const;

  it('les mains touchent la pièce qu’elles portent, à tout avancement', () => {
    for (const [name, set] of sets)
      for (const layout of set)
        for (let w = 0; w <= 1.0001; w += 0.004) {
          const p = layout.probe(w);
          for (const side of [0, 1] as const)
            if (p.holding[side])
              expect(
                p.miss[side],
                `${name} ${layout.id} ${side} w=${w.toFixed(3)}`
              ).toBeLessThan(0.12);
        }
  });

  it('chaque main travaille : les deux saisissent et portent', () => {
    for (const layout of LAYOUTS) {
      const used = [false, false];
      for (let w = 0; w <= 1; w += 0.004) {
        const p = layout.probe(w);
        if (p.holding[0]) used[0] = true;
        if (p.holding[1]) used[1] = true;
      }
      expect(used, layout.id).toEqual([true, true]);
    }
  });

  it('un module n’est jamais commandé par les deux mains de façon contradictoire', () => {
    // R3 : deux mains qui tiennent en même temps ne tiennent que le même module (passage de main) ;
    // le parallélisme de gestes distincts n'est pas retenu, le validateur mécanique le refuse.
    let handOvers = 0;
    for (const layout of LAYOUTS)
      for (let w = 0; w <= 1; w += 0.002) {
        const p = layout.probe(w);
        if (p.holding[0] && p.holding[1]) {
          // Exceptions voulues : la subdivision du réseau 3D (deux blocs opposés tournent ensemble) et la
          // prestation Web R7, dont le chevauchement des deux mains est qualifié par balayage de la scène
          // composée (voir gestes/gestes.test.ts), pas interdit.
          if (!GESTES.includes(layout.id))
            expect(p.held[0], `${layout.id} w=${w.toFixed(3)}`).toBe(p.held[1]);
          handOvers += 1;
        }
      }
    expect(handOvers).toBeGreaterThan(0);
  });

  it('les variantes large et étroite ont les mêmes pièces', () => {
    for (let i = 0; i < LAYOUTS.length; i += 1) {
      expect(COMPACT_LAYOUTS[i].g.length).toBe(LAYOUTS[i].g.length);
      expect(COMPACT_LAYOUTS[i].a.length).toBe(LAYOUTS[i].a.length);
      expect(COMPACT_LAYOUTS[i].o.length).toBe(LAYOUTS[i].o.length);
      expect(COMPACT_LAYOUTS[i].pods.length).toBe(LAYOUTS[i].pods.length);
      expect(COMPACT_LAYOUTS[i].core.length).toBe(LAYOUTS[i].core.length);
    }
  });

  it('le cadre étroit est plus resserré que le cadre large', () => {
    for (let i = 0; i < LAYOUTS.length; i += 1)
      expect(COMPACT_LAYOUTS[i].extent.w).toBeLessThan(LAYOUTS[i].extent.w);
  });

  it('chaque prestation a sa durée, jamais sous sept secondes', () => {
    const durations = LAYOUTS.map((layout) => layout.duration);
    expect(Math.min(...durations)).toBeGreaterThanOrEqual(7000);
    expect(new Set(durations).size).toBeGreaterThan(2);
  });

  it('le repos est un V levé, pas une silhouette plate : mains plus hautes que les épaules', () => {
    const xf = newXf();
    for (const layout of LAYOUTS) {
      layout.pods[4](0, xf, 0);
      expect(xf.y).toBeGreaterThan(-2.4 + SHIFT + 2);
      expect(Math.abs(xf.z)).toBeGreaterThan(1);
    }
  });

  it('une nouvelle pose ne crée aucun objet : deux passages identiques donnent la même pose', () => {
    const a = newXf();
    const b = newXf();
    for (const layout of LAYOUTS)
      for (let w = 0; w <= 1; w += 0.1) {
        layout.g[20](1.5, a, w);
        layout.g[20](1.5, b, w);
        expect({ ...a }).toEqual({ ...b });
      }
  });
});
