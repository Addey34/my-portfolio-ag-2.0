import { describe, expect, it, vi } from 'vitest';
import { CELL } from '../../journeyFormations';
import { FORMATION_BOUNDS } from '../../journeyFormations';
import type { SolState } from '../blend';
import type { Xf } from '../xf';
import { choose, finish, newMachine, step } from '../shapeMachine';
import { checkPose, clearanceAboveFloor, type FloorFrame } from './mecanique';
import { sceneOfState, stackPieces } from './transitions';

/**
 * PORT-3D-SOLUTIONS-001-R11 — qualification des transitions de Solutions.
 *
 * Couverture déterministe : les 16 combinaisons de variantes (4 prestations × 2 ouvrages) sont
 * parcourues par seize graines choisies pour les produire toutes, dans les deux cadres (large et
 * étroit). Ce qui est vérifié ici est la morphologie entre chapitres (entrée depuis la Stack, repli
 * vers Sélection) et les changements de prestation ; les gestes du constructeur sont qualifiés à part
 * (`gestes.test.ts`). Tolérances : PEN 0,05 cellule pour toute pénétration entre pièces ; sol : PEN
 * au repos, 0,15 cellule (≈ 4,5 cm monde, sous le jeu du studio) pour la toute première image d'un vol.
 * La Stack est synthétisée à partir des vraies couronnes (voir `transitions.ts`) : le test borne la
 * mécanique des vols, il ne remplace pas la lecture à l'écran.
 */
const PEN = 0.05;
const FLOOR_FLIGHT = 0.15;
const IDS = ['web', 'fullstack', 'experience', 'backend'];

/** Une graine par combinaison de variantes (bit i = variante B de la prestation i). */
async function graines(): Promise<number[]> {
  const { OUVRAGES, varianteIndex } = await import('../gestes/registre');
  const found: (number | undefined)[] = Array.from({ length: 16 });
  for (
    let seed = 0;
    seed < 5000 && found.some((f) => f === undefined);
    seed += 1
  ) {
    let combo = 0;
    OUVRAGES.forEach((o, i) => {
      combo |= varianteIndex(seed, o.id, o.variants.length) << i;
    });
    found[combo] ??= seed;
  }
  expect(found.every((f) => f !== undefined)).toBe(true);
  return found as number[];
}

interface Monde {
  blend: typeof import('../blend');
  lay: typeof import('../layouts');
}

async function monde(seed: number): Promise<Monde> {
  vi.resetModules();
  const g = await import('../gestes/graine');
  g.fixerGraine(seed);
  return {
    blend: await import('../blend'),
    lay: await import('../layouts'),
  };
}

const base = (over: Partial<SolState>): SolState => ({
  build: 1,
  exit: 0,
  a: 0,
  b: 0,
  k: 0,
  wa: 1,
  wb: 1,
  compact: 0,
  ...over,
});

describe('couverture des variantes', () => {
  it('seize graines produisent les seize combinaisons de variantes', async () => {
    const seeds = await graines();
    expect(new Set(seeds).size).toBe(16);
    expect(seeds[0]).toBe(0);
  });
});

describe('transitions mécaniques (16 combinaisons × 2 cadres)', () => {
  it('replie les dalles avant leur départ vers les places réelles du totem', async () => {
    for (const seed of await graines()) {
      const { blend, lay } = await monde(seed);
      for (const compact of [0, 1]) {
        const layouts = compact ? lay.COMPACT_LAYOUTS : lay.LAYOUTS;
        const pieces = stackPieces([0, 1, 2, 3].map((i) => layouts[i]));
        for (const kind of ['g', 'a', 'o'] as const)
          blend.setSelectionPieceCount(
            kind,
            pieces.filter((p) => p.kind === kind).length
          );
        for (let a = 0; a < 4; a++) {
          const sol = base({ a, b: a, compact });
          let checked = 0;
          for (const p of pieces) {
            const pose = lay.newXf();
            const read = (exit: number) => {
              sol.exit = exit;
              blend.solvePiece(
                p.kind,
                p.id,
                p.slot,
                p.stack,
                sol,
                3.3,
                0.3,
                pose
              );
            };
            read(0);
            if (Math.max(pose.sx, pose.sy, pose.sz) <= 2 * CELL) continue;
            const origin = { ...pose };
            read(0.16);
            expect(Math.max(pose.sx, pose.sy, pose.sz) / CELL).toBeCloseTo(
              0.68,
              10
            );
            expect([pose.x, pose.y, pose.z]).toEqual([
              origin.x,
              origin.y,
              origin.z,
            ]);
            const packed = { ...pose };
            read(1);
            read(0.16);
            expect(pose).toEqual(packed);
            checked++;
          }
          expect(checked).toBeGreaterThan(0);
        }
      }
    }
  }, 60000);

  it('le repli vers Sélection ne fait se traverser aucune pièce et ne saute jamais', async () => {
    const seeds = await graines();
    for (const seed of seeds) {
      const { blend, lay } = await monde(seed);
      for (const compact of [0, 1]) {
        const layouts = compact ? lay.COMPACT_LAYOUTS : lay.LAYOUTS;
        const lays = [0, 1, 2, 3].map((i) => layouts[i]);
        const pieces = stackPieces(lays);
        for (let a = 0; a < 4; a += 1)
          for (const wa of [1, 0.5]) {
            let prev: Xf[] | null = null;
            for (let t = 0; t <= 1.0001; t += 0.02) {
              const sol = base({ a, b: a, exit: t, wa, wb: wa, compact });
              const e = sceneOfState(
                pieces,
                lays,
                (kind, id, slot, stack, out) =>
                  blend.solvePiece(kind, id, slot, stack, sol, 3.3, 0.3, out),
                0.3,
                a
              );
              const v = checkPose(e.boxes, t, { held: [-1, -1] }, PEN).filter(
                (x) => x.kind === 'piece-piece'
              );
              expect(
                v.slice(0, 2),
                `graine ${seed} cadre ${compact} ${IDS[a]} wa ${wa} exit ${t.toFixed(2)}`
              ).toEqual([]);
              if (prev) {
                e.poses.forEach((p, i) => {
                  const q = prev![i];
                  const visible = Math.min(p.sx, q.sx) > 0.02;
                  if (visible)
                    expect(
                      Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / CELL
                    ).toBeLessThan(1.5);
                });
              }
              prev = e.poses.map((p) => ({ ...p }));
            }
          }
      }
    }
  }, 120000);

  it('l’entrée depuis la Stack garde la matière hors du sol et continue (position, orientation, échelle)', async () => {
    const seeds = await graines();
    for (const seed of seeds) {
      const { blend, lay } = await monde(seed);
      for (const compact of [0, 1]) {
        const layouts = compact ? lay.COMPACT_LAYOUTS : lay.LAYOUTS;
        const lays = [0, 1, 2, 3].map((i) => layouts[i]);
        const pieces = stackPieces(lays);
        const L = lays[0];
        const cy = Math.cos(L.view.yaw);
        const sy = Math.sin(L.view.yaw);
        const rot = (u: [number, number, number]): [number, number, number] => [
          u[0] * cy + u[2] * sy,
          u[1],
          -u[0] * sy + u[2] * cy,
        ];
        const stackH = FORMATION_BOUNDS[2].height;
        const baseline = new Map<string, number>();
        let prev: Xf[] | null = null;
        for (let t = 0; t <= 1.0001; t += 0.004) {
          const sol = base({ build: t, wa: 0, wb: 0, compact });
          const e = sceneOfState(
            pieces,
            lays,
            (kind, id, slot, stack, out) =>
              blend.solvePiece(kind, id, slot, stack, sol, 3.3, 0.3, out),
            0.3,
            0
          );
          const floor: FloorFrame = {
            centreY: 0,
            extentH: stackH + (L.extent.h - stackH) * (t * t * (3 - 2 * t)),
            scale: 1.22,
            pitch: L.view.pitch + 0.06,
          };
          for (const b of e.boxes) {
            const clear = clearanceAboveFloor(
              {
                ...b,
                c: rot(b.c),
                u: [rot(b.u[0]), rot(b.u[1]), rot(b.u[2])],
              },
              floor
            );
            const key = `${b.kind}${b.slot}`;
            if (t === 0) baseline.set(key, clear);
            // Une pièce déjà sous le plan dans la Stack synthétique n'est pas imputable au vol.
            if ((baseline.get(key) ?? 0) < -0.06) continue;
            expect(
              clear,
              `graine ${seed} cadre ${compact} ${key} build ${t.toFixed(3)}`
            ).toBeGreaterThanOrEqual(-FLOOR_FLIGHT);
          }
          if (prev) {
            e.poses.forEach((p, i) => {
              const q = prev![i];
              if (Math.min(p.sx, q.sx) < 0.02) return;
              const move = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / CELL;
              expect(
                move,
                `pos ${seed} ${i} build ${t.toFixed(3)}`
              ).toBeLessThan(2.4);
              const dot = Math.abs(
                p.qx * q.qx + p.qy * q.qy + p.qz * q.qz + p.qw * q.qw
              );
              expect(2 * Math.acos(Math.min(1, dot))).toBeLessThan(0.2);
              expect(Math.abs(p.sx - q.sx) / CELL).toBeLessThan(0.3);
            });
          }
          prev = e.poses.map((p) => ({ ...p }));
        }
      }
    }
  }, 240000);

  it('change de prestation au repos sans voyage ni croissance, y compris entre ouvrages mixtes (12 paires)', async () => {
    const seeds = await graines();
    for (const seed of seeds) {
      const { blend, lay } = await monde(seed);
      for (const compact of [0, 1]) {
        const layouts = compact ? lay.COMPACT_LAYOUTS : lay.LAYOUTS;
        const lays = [0, 1, 2, 3].map((i) => layouts[i]);
        const pieces = stackPieces(lays);
        const at = (over: Partial<SolState>): Xf[] =>
          sceneOfState(
            pieces,
            lays,
            (kind, id, slot, stack, out) =>
              blend.solvePiece(
                kind,
                id,
                slot,
                stack,
                base({ compact, ...over }),
                3.3,
                0.3,
                out
              ),
            0.3,
            0
          ).poses.map((p) => ({ ...p }));
        for (let a = 0; a < 4; a += 1)
          for (let b = 0; b < 4; b += 1) {
            if (a === b) continue;
            const from = at({ a, b: a, wa: 0, wb: 0 });
            const to = at({ a: b, b, wa: 0, wb: 0 });
            let last: Xf[] | null = null;
            for (let k = 0.04; k < 1; k += 0.08) {
              const mid = at({ a, b, k, wa: 0, wb: 0 });
              mid.forEach((o, i) => {
                const f = from[i];
                const g = to[i];
                // Chaque pièce est encore l'ancienne ou déjà la nouvelle, sur place ; jamais plus grosse que l'une des deux.
                const same = (r: Xf): boolean =>
                  Math.hypot(o.x - r.x, o.y - r.y, o.z - r.z) < 1e-4 &&
                  o.sx <= r.sx + 1e-6 &&
                  o.sy <= r.sy + 1e-6 &&
                  o.sz <= r.sz + 1e-6;
                expect(
                  same(f) || same(g) || Math.max(o.sx, o.sy, o.sz) < 1e-3,
                  `graine ${seed} cadre ${compact} ${a}→${b} k=${k.toFixed(2)} pièce ${i}`
                ).toBe(true);
              });
              // Aucune pièce ne saute entre deux images voisines.
              if (last)
                mid.forEach((o, i) => {
                  const q = last![i];
                  if (Math.min(o.sx, q.sx) < 0.03) return;
                  expect(
                    Math.hypot(o.x - q.x, o.y - q.y, o.z - q.z) / CELL,
                    `graine ${seed} cadre ${compact} ${a}→${b} k=${k.toFixed(2)} pièce ${i} (${pieces[i].kind}${pieces[i].slot}) taille ${q.sx.toFixed(3)}→${o.sx.toFixed(3)}`
                  ).toBeLessThan(0.05);
                });
              last = mid;
            }
          }
      }
    }
  }, 240000);
});

describe('interruptions et réorientations (machine + pose)', () => {
  /** Générateur pseudo-aléatoire reproductible. */
  const rng = (seed: number): (() => number) => {
    let s = seed >>> 0;
    return () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 0x100000000;
    };
  };

  it('un choix ou un rejeu à n’importe quel instant, scroll compris, ne fait sauter aucune pièce', async () => {
    const seeds = await graines();
    // Quatre combinaisons représentatives (A pures, B pures, deux mixtes) : la pose est une fonction pure de l'état.
    for (const seed of [seeds[0], seeds[15], seeds[5], seeds[10]]) {
      const { blend, lay } = await monde(seed);
      for (const compact of [0, 1]) {
        const layouts = compact ? lay.COMPACT_LAYOUTS : lay.LAYOUTS;
        const lays = [0, 1, 2, 3].map((i) => layouts[i]);
        const all = stackPieces(lays);
        // Sous-échantillon régulier : chaque finition, des pièces du début, du milieu et de la fin.
        const pieces = all.filter((_p, i) => i % 7 === 0);
        for (let run = 0; run < 4; run += 1) {
          const r = rng(seed * 31 + run * 7 + compact);
          const m = newMachine();
          let build = 0;
          let build0: number;
          let prev: Xf[] | null = null;
          let direction = 1;
          let skipped = false;
          let prevWa = 0;
          for (let frame = 0; frame < 1500; frame += 1) {
            const dt = 16.7;
            // Défilement : entre dans Solutions, revient en arrière, ressort.
            if (frame % 250 === 0) direction = r() < 0.3 ? -1 : 1;
            build0 = build;
            build = Math.min(1, Math.max(0, build + direction * 0.0012));
            const roll = r();
            if (roll < 0.01) choose(m, Math.floor(r() * 4), false);
            else if (roll < 0.014) choose(m, m.goal, true);
            else if (roll < 0.016) finish(m);
            step(m, dt, true, build, () => 9000);
            const s = m.state;
            const sol: SolState = {
              build,
              exit: 0,
              a: s.a,
              b: s.b,
              k: s.k,
              wa: s.wa,
              wb: s.wb,
              compact,
            };
            const e = sceneOfState(
              pieces,
              lays,
              (kind, id, slot, stack, out) =>
                blend.solvePiece(
                  kind,
                  id,
                  slot,
                  stack,
                  sol,
                  frame * 0.0167,
                  0.3,
                  out
                ),
              0.3,
              s.a
            );
            // L'accès direct (« Voir le résultat ») accélère volontairement tout le constructeur : hors borne.
            if (prev && !m.skip && !skipped) {
              // Déplacement admis : celui des gestes qualifiés (≈ 500 cellules par unité d'avancement) et du vol
              // d'entrée (≈ 600 par unité de défilement) ; sans avancement, la matière ne bouge pas.
              const allowed =
                0.1 +
                500 * Math.abs(s.wa - prevWa) +
                600 * Math.abs(build - build0);
              e.poses.forEach((p, i) => {
                const q = prev![i];
                // Une pièce qui naît ou se résorbe (échelle nulle d'un côté) n'est pas un saut visible.
                if (Math.min(p.sx, q.sx) < 1e-6) return;
                const move = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / CELL;
                expect(
                  move,
                  `graine ${seed} cadre ${compact} course ${run} image ${frame} pièce ${i} a${s.a} b${s.b} k${s.k.toFixed(3)} wa${s.wa.toFixed(3)}`
                ).toBeLessThan(allowed);
              });
            }
            prevWa = s.wa;
            prev = e.poses.map((p) => ({ ...p }));
            skipped = m.skip;
          }
        }
      }
    }
  }, 600000);
});
