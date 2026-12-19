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
import { ludoraScene, type LudoraVariant } from '../ludora/scene';
import { selectionScene, type SelFrame } from '../selection';
import {
  LAG,
  NOTES,
  PERIOD,
  POSTER,
  RELATIONS,
  SCRIPT,
  SNAPSHOTS,
  TWEEN,
  autoProjection,
  liveOf,
  modelAt,
  type Live,
} from './model';
import { COMPACT, WIDE, layoutOf } from './layouts';
import { NOTE_COUNT, TONE_STATUS, magnotesScene, weights } from './scene';

/**
 * PORT-3D-MAGNOTES-001 — le modèle de notes, ses trois projections et la scène qui les montre sont des fonctions pures :
 * mêmes entrées, mêmes sorties, aucune mutation des données sources, identités conservées d'une lecture à l'autre.
 */
const FINISHES = ['g', 'a', 'o'] as const;
const frame = (
  time: number,
  proj = 0,
  depart = 0,
  compact = false,
  live?: Live
): SelFrame => ({
  time,
  focus: [0, 0, 0],
  compact,
  leave: 0,
  depart,
  proj,
  live,
});
const finite = (o: Xf): boolean =>
  [o.x, o.y, o.z, o.sx, o.sy, o.sz, o.qx, o.qy, o.qz, o.qw, o.glow].every(
    Number.isFinite
  );

describe('modèle de notes', () => {
  it('garde des identifiants uniques et des relations qui désignent des notes existantes', () => {
    const ids = new Set(NOTES.map((n) => n.id));
    expect(ids.size).toBe(NOTES.length);
    for (const r of RELATIONS) {
      expect(ids.has(r.from)).toBe(true);
      expect(ids.has(r.to)).toBe(true);
      expect(r.from).not.toBe(r.to);
    }
    expect(new Set(RELATIONS.map((r) => r.id)).size).toBe(RELATIONS.length);
  });

  it('reprend les trois notes de l’atelier du chapitre comme N01 à N03', () => {
    expect(NOTES.slice(0, 3).map((n) => [n.id, n.status, n.day])).toEqual([
      ['N01', 0, 1],
      ['N02', 1, 3],
      ['N03', 2, 6],
    ]);
  });

  it('place chaque note sur une case libre du canvas', () => {
    const cells = new Set(NOTES.map((n) => `${n.cx}.${n.cy}.${n.layer}`));
    expect(cells.size).toBe(NOTES.length);
  });

  it('conserve les identifiants, la longueur du contenu et les places de chaque révision', () => {
    for (const snapshot of SNAPSHOTS) {
      expect(snapshot.notes.map((n) => n.id)).toEqual(NOTES.map((n) => n.id));
      expect(snapshot.notes.map((n) => n.lines)).toEqual(
        NOTES.map((n) => n.lines)
      );
      expect(snapshot.notes.map((n) => [n.cx, n.cy, n.layer])).toEqual(
        NOTES.map((n) => [n.cx, n.cy, n.layer])
      );
    }
  });

  it('ne modifie jamais les données sources et revient à l’état initial après la remise à zéro', () => {
    const before = JSON.stringify(NOTES);
    for (let t = 0; t < 3 * PERIOD; t += 0.37) modelAt(t);
    expect(JSON.stringify(NOTES)).toBe(before);
    expect(SNAPSHOTS[SNAPSHOTS.length - 1]).toBe(SNAPSHOTS[0]);
    expect(SCRIPT[SCRIPT.length - 1].kind).toBe('reset');
  });

  it('applique chaque modification à la bonne note et à elle seule', () => {
    const [link, status, day] = [SNAPSHOTS[1], SNAPSHOTS[2], SNAPSHOTS[3]];
    expect(link.links.filter((x) => x === 1).length).toBe(
      SNAPSHOTS[0].links.filter((x) => x === 1).length + 1
    );
    const changed = (a: (typeof SNAPSHOTS)[number], b: typeof a): string[] =>
      a.notes.flatMap((n, i) =>
        n.status !== b.notes[i].status || n.day !== b.notes[i].day ? [n.id] : []
      );
    expect(changed(link, status)).toHaveLength(1);
    expect(changed(status, day)).toHaveLength(1);
    expect(changed(SNAPSHOTS[0], link)).toHaveLength(0);
  });

  it('est périodique, pure et continue en son temps', () => {
    for (const t of [0.4, 4.9, 11.3, 19.2, 23.7]) {
      const a = modelAt(t);
      const b = modelAt(t + PERIOD);
      expect(b.cur).toBe(a.cur);
      expect(b.prev).toBe(a.prev);
      expect(b.k).toBeCloseTo(a.k, 9);
      expect(a.k).toBeGreaterThanOrEqual(0);
      expect(a.k).toBeLessThanOrEqual(1);
    }
    // À l'instant d'une modification, le glissement part de zéro et s'achève au bout de TWEEN.
    const at = SCRIPT[1].at;
    expect(modelAt(at).k).toBeCloseTo(0, 9);
    expect(modelAt(at + TWEEN).k).toBe(1);
    expect(modelAt(at - 0.001).cur).toBe(SNAPSHOTS[1]);
  });

  it('choisit la lecture automatique par tiers du cycle, avec un vol d’avance', () => {
    expect(autoProjection(0)).toBe(0);
    expect(autoProjection(7.3)).toBe(0);
    expect(autoProjection(7.5)).toBe(1);
    expect(autoProjection(15.6)).toBe(2);
    expect(autoProjection(23.5)).toBe(0);
    expect(autoProjection(POSTER)).toBe(0);
  });

  it('convertit les réglages de l’atelier sans toucher aux notes de la sculpture', () => {
    const live = liveOf([
      { status: 'working', day: 5, gx: 2, gy: 1 },
      { status: 'clear', day: 12, gx: -3, gy: 9 },
      { status: 'inconnu', day: 3, gx: 1, gy: 1 },
    ]);
    expect(live.notes.map((n) => n.status)).toEqual([1, 2, NOTES[2].status]);
    // Valeurs bornées : jour 1–7, case 0–2.
    expect(live.notes[1]).toMatchObject({ day: 7, gx: 0, gy: 2 });
    expect(liveOf([{ status: 'working', day: 5, gx: 2, gy: 1 }]).key).toBe(
      liveOf([{ status: 'working', day: 5, gx: 2, gy: 1 }]).key
    );
    const state = modelAt(2, live);
    expect(state.cur.notes[0]).toMatchObject({
      id: 'N01',
      status: 1,
      day: 5,
      cx: 2,
      cy: 1,
      layer: 0,
    });
    // Les autres notes et la source restent inchangées.
    expect(state.cur.notes[4]).toEqual(NOTES[4]);
    expect(NOTES[0]).toMatchObject({ status: 0, day: 1, cx: 0, cy: 2 });
  });
});

describe('projections', () => {
  for (const compact of [false, true]) {
    const q = compact ? COMPACT : WIDE;
    const label = compact ? 'portrait' : 'bureau';

    it(`calcule les trois projections de chaque révision, finies et sans mutation (${label})`, () => {
      const before = JSON.stringify(SNAPSHOTS);
      for (const snapshot of SNAPSHOTS) {
        const layout = layoutOf(snapshot, compact);
        expect(layout).toBe(layoutOf(snapshot, compact));
        expect(layout.pos.length).toBe(3 * NOTE_COUNT * 3);
        for (const v of layout.pos) expect(Number.isFinite(v)).toBe(true);
      }
      expect(JSON.stringify(SNAPSHOTS)).toBe(before);
    });

    it(`range le Kanban par statut et la chronologie par jour (${label})`, () => {
      for (const snapshot of SNAPSHOTS) {
        const { pos } = layoutOf(snapshot, compact);
        snapshot.notes.forEach((note, i) => {
          expect(pos[(1 * NOTE_COUNT + i) * 3]).toBeCloseTo(
            (note.status - 1) * q.colDx,
            9
          );
          // Deux fiches du même jour et du même statut se superposent en cascade (0,5 cellule par rang).
          expect(
            Math.abs(pos[(2 * NOTE_COUNT + i) * 3] - (note.day - 4) * q.dayDx)
          ).toBeLessThan(1);
        });
      }
    });

    it(`ne superpose jamais deux fiches dans le canvas ni le Kanban (${label})`, () => {
      for (const snapshot of SNAPSHOTS)
        for (const p of [0, 1]) {
          const { pos } = layoutOf(snapshot, compact);
          for (let i = 0; i < NOTE_COUNT; i += 1)
            for (let j = i + 1; j < NOTE_COUNT; j += 1) {
              const o = (p * NOTE_COUNT + i) * 3;
              const r = (p * NOTE_COUNT + j) * 3;
              const apart =
                Math.abs(pos[o] - pos[r]) >= q.cw * 0.5 ||
                Math.abs(pos[o + 1] - pos[r + 1]) >= q.ch * 0.5 ||
                Math.abs(pos[o + 2] - pos[r + 2]) >= q.ct;
              expect(apart).toBe(true);
            }
        }
    });

    it(`garde les fiches dans l’emprise (${label})`, () => {
      for (const snapshot of SNAPSHOTS) {
        const { pos } = layoutOf(snapshot, compact);
        for (let p = 0; p < 3; p += 1)
          for (let i = 0; i < NOTE_COUNT; i += 1) {
            const o = (p * NOTE_COUNT + i) * 3;
            expect(Math.abs(pos[o]) + q.cw / 2).toBeLessThanOrEqual(q.w / 2);
            expect(pos[o + 1] - q.ch / 2).toBeGreaterThan(-q.h / 2);
            expect(pos[o + 1] + q.ch / 2).toBeLessThan(q.h / 2);
          }
      }
    });
  }

  it('suit les réglages de l’atelier dans chaque projection', () => {
    const live = liveOf([{ status: 'clear', day: 7, gx: 2, gy: 0 }]);
    const base = layoutOf(modelAt(0).cur, false).pos;
    const moved = layoutOf(modelAt(0, live).cur, false).pos;
    // N01 : colonne « clarifié » du Kanban, jour 7 de la chronologie, case (2, rangée du haut) du canvas.
    expect(moved[(1 * NOTE_COUNT + 0) * 3]).toBeCloseTo(WIDE.colDx, 9);
    expect(moved[(2 * NOTE_COUNT + 0) * 3]).toBeGreaterThan(
      base[(2 * NOTE_COUNT + 0) * 3]
    );
    expect(moved[(0 * NOTE_COUNT + 0) * 3]).toBeGreaterThan(
      base[(0 * NOTE_COUNT + 0) * 3]
    );
  });
});

for (const compact of [false, true]) {
  const scene = magnotesScene(compact);
  const label = compact ? 'portrait' : 'bureau';
  const times = [0, 1.3, 4.1, 9.7, 12.4, 19.6, 23.2, 47];

  describe(`moteur de projections (${label})`, () => {
    it('place chaque cube sans valeur non finie ni taille négative, à tout instant, projection et sortie', () => {
      const out = newXf();
      for (const fin of FINISHES)
        for (const place of scene[fin])
          for (const time of times)
            for (const proj of [0, 0.4, 1, 1.5, 2, 2.8])
              for (const depart of [0, 0.5, 1]) {
                place(frame(time, proj, depart, compact), out);
                expect(finite(out)).toBe(true);
                expect(out.sx).toBeGreaterThanOrEqual(0);
                expect(out.sy).toBeGreaterThanOrEqual(0);
                expect(out.sz).toBeGreaterThanOrEqual(0);
              }
    });

    it('reste au-dessus du sol et dans l’emprise aux trois projections', () => {
      const out = newXf();
      const floor = -scene.extent.h / 2;
      for (const fin of FINISHES)
        for (const place of scene[fin])
          for (const time of times)
            for (const proj of [0, 1, 2]) {
              place(frame(time, proj, 0, compact), out);
              if (out.sx + out.sy + out.sz < 0.01) continue;
              expect(out.y - out.sy / 2).toBeGreaterThan(floor - 0.25);
              expect(out.y + out.sy / 2).toBeLessThan(scene.extent.h / 2 + 1);
              expect(Math.abs(out.x)).toBeLessThan(scene.extent.w / 2 + 1);
            }
    });

    it('est une fonction pure : même cadre, même pose, quel que soit l’ordre des appels', () => {
      const a = newXf();
      const b = newXf();
      for (const fin of FINISHES)
        scene[fin].forEach((place, i) => {
          if (i % 4) return;
          place(frame(6.5, 1.3, 0.3, compact), a);
          place(frame(2, 2, 1, compact), b);
          place(frame(6.5, 1.3, 0.3, compact), b);
          expect(b).toEqual(a);
        });
    });

    it('montre toujours les douze fiches, chacune avec sa teinte de statut', () => {
      const out = newXf();
      for (const proj of [0, 0.5, 1, 1.7, 2, 2.5])
        for (const time of times) {
          let strips = 0;
          for (const place of scene.o) {
            place(frame(time, proj, 0, compact), out);
            if (
              TONE_STATUS.includes(out.tone) &&
              out.sx > 1 &&
              out.sy > 0.5 &&
              out.sy < 0.7 &&
              out.sz > 0.9
            )
              strips += 1;
          }
          expect(strips).toBeGreaterThanOrEqual(NOTE_COUNT);
        }
    });

    it('replie la composition quand le départ vers les études est terminé', () => {
      const out = newXf();
      for (const fin of FINISHES)
        for (const place of scene[fin]) {
          place(frame(1, 0, 1, compact), out);
          expect(out.sx + out.sy + out.sz).toBeLessThan(0.05);
        }
    });

    it('aligne les fiches en file d’attente en profondeur avant de se replier', () => {
      const out = newXf();
      const zs: number[] = [];
      const xs: number[] = [];
      for (const place of scene.o) {
        place(frame(2, 1, 0.66, compact), out);
        // Les corps de fiches sont les grands cubes de la finition accent (la file est déjà un peu réduite).
        if (out.sx > 1.8 && out.sy > 1.4 && out.sz > 0.6) {
          zs.push(out.z);
          xs.push(out.x);
        }
      }
      expect(zs.length).toBe(NOTE_COUNT);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(1.5);
      expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(3);
    });

    it('évolue réellement avec le temps (le scénario du modèle se joue)', () => {
      const a = newXf();
      const b = newXf();
      let moved = 0;
      for (const fin of FINISHES)
        scene[fin].forEach((place) => {
          place(frame(POSTER - 3, 1, 0, compact), a);
          place(frame(SCRIPT[1].at + LAG + TWEEN / 2, 1, 0, compact), b);
          if (
            Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.sx - b.sx) >
            0.05
          )
            moved += 1;
        });
      expect(moved).toBeGreaterThan(2);
    });

    it('passe d’une projection à l’autre sans saut (continuité à toute vitesse)', () => {
      const a = newXf();
      const b = newXf();
      for (const fin of FINISHES)
        scene[fin].forEach((place, i) => {
          if (i % 3) return;
          let worst = 0;
          for (let u = 0; u < 3; u += 0.01) {
            place(frame(9, u, 0, compact), a);
            place(frame(9, u + 0.01, 0, compact), b);
            worst = Math.max(
              worst,
              Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
            );
          }
          // Un centième de projection ne déplace aucune pièce de plus de quelques cellules.
          expect(worst).toBeLessThan(2.5);
        });
    });

    it('est cyclique : la projection 3 est la projection 0', () => {
      const a = newXf();
      const b = newXf();
      for (const fin of FINISHES)
        scene[fin].forEach((place) => {
          place(frame(5, 3, 0, compact), a);
          place(frame(5, 0, 0, compact), b);
          expect(b).toEqual(a);
        });
    });

    it('relit les réglages de l’atelier sans modifier les autres notes', () => {
      const live = liveOf([{ status: 'clear', day: 7, gx: 2, gy: 0 }]);
      const a = newXf();
      const b = newXf();
      let moved = 0;
      let same = 0;
      for (const place of scene.o) {
        // Canvas : seule la fiche N01 et ses liens changent de place ; le Kanban, lui, réordonne ses colonnes.
        place(frame(2, 0, 0, compact), a);
        place(frame(2, 0, 0, compact, live), b);
        if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 0.05) moved += 1;
        else same += 1;
      }
      // Une fiche et ses liens changent de place ; la grande majorité reste immobile.
      expect(moved).toBeGreaterThan(0);
      expect(moved).toBeLessThan(10);
      expect(same).toBeGreaterThan(moved);
    });

    it('expose un seul ancrage dans l’emprise', () => {
      expect(scene.anchors).toHaveLength(1);
      const [x, y] = scene.anchors[0];
      expect(Math.abs(x)).toBeLessThan(scene.extent.w / 2);
      expect(Math.abs(y)).toBeLessThan(scene.extent.h / 2);
    });
  });
}

describe('poids des projections', () => {
  it('est un enchaînement : l’ancienne s’efface avant que la nouvelle ne se monte', () => {
    const w = [0, 0, 0];
    for (let u = 0; u < 3; u += 0.05) {
      weights(u, w);
      for (const v of w) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
      // Jamais deux structures entièrement présentes en même temps.
      expect(w.filter((v) => v > 0.95).length).toBeLessThanOrEqual(1);
    }
    expect(weights(1, [0, 0, 0])).toEqual([0, 1, 0]);
    expect(weights(3, [0, 0, 0])).toEqual([1, 0, 0]);
  });
});

describe('vol de la salle des règles vers MagNotes', () => {
  const VARIANTS: LudoraVariant[] = [0, 1, 2];
  /** Taille du réservoir de pièces d'une finition : le maximum demandé par toutes les compositions. */
  const pool = (fin: 'g' | 'a' | 'o'): number =>
    Math.max(
      selectionScene(false)[fin].length,
      galaxyScene(false)[fin].length,
      ...LAYOUTS.map((layout) => layout[fin].length),
      ...VARIANTS.map((v) => ludoraScene(false, v)[fin].length),
      magnotesScene(false)[fin].length,
      magnotesScene(true)[fin].length
    );
  beforeAll(() => {
    for (const fin of FINISHES) setSelectionPieceCount(fin, pool(fin));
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
    depart: 1,
    wa: 0,
    wb: 0,
    ...over,
  });

  it('ne change rien à la salle des règles tant que le vol n’a pas commencé', () => {
    const out = newXf();
    const ref = newXf();
    for (const variant of VARIANTS)
      for (const kind of FINISHES as readonly PieceKind[])
        for (let i = 0; i < 60; i += 7) {
          solvePiece(kind, i, i, stack, sol({ dep2: 0, variant }), 2.2, 0, out);
          // Même état sans les champs de MagNotes : la salle est celle de Ludora 001.
          solvePiece(kind, i, i, stack, sol({ variant }), 2.2, 0, ref);
          expect(out).toEqual(ref);
          expect(finite(out)).toBe(true);
        }
  });

  it('reste fini à tout instant du vol et de la sortie, pour chaque jeu, y compris à l’envers', () => {
    const out = newXf();
    for (const variant of VARIANTS)
      for (const compact of [0, 1])
        for (const dep2 of [0, 0.3, 0.7, 1])
          for (const dep3 of [0, 0.4, 1])
            for (const proj of [0, 1.4, 2])
              for (const kind of FINISHES as readonly PieceKind[])
                for (let i = 0; i < 80; i += 9) {
                  solvePiece(
                    kind,
                    i,
                    i,
                    stack,
                    sol({ dep2, dep3, proj, variant, compact }),
                    3.7,
                    0,
                    out
                  );
                  expect(finite(out)).toBe(true);
                  expect(out.sx).toBeGreaterThanOrEqual(0);
                }
  });

  it('finit sur le même moteur de projections, quel que soit le jeu quitté', () => {
    // À dep2 = 1, la matière est celle de MagNotes : chaque jeu y amène les mêmes poses (pièces appariées autrement).
    const poses = (variant: LudoraVariant, kind: PieceKind): string[] => {
      const out = newXf();
      const list: string[] = [];
      const count = pool(kind as 'g' | 'a' | 'o');
      for (let i = 0; i < count; i += 1) {
        solvePiece(
          kind,
          i,
          i,
          stack,
          sol({ dep2: 1, proj: 1, variant }),
          2,
          0,
          out
        );
        if (out.sx + out.sy + out.sz > 0.001)
          list.push(
            [out.x, out.y, out.z, out.sx, out.sy, out.sz]
              .map((v) => v.toFixed(4))
              .join(',')
          );
      }
      return list.sort();
    };
    for (const kind of FINISHES as readonly PieceKind[]) {
      const ref = poses(0, kind);
      expect(ref.length).toBeGreaterThan(0);
      expect(poses(1, kind)).toEqual(ref);
      expect(poses(2, kind)).toEqual(ref);
    }
  });

  it('mélange emprise et vue de la salle vers celles de MagNotes', () => {
    const l = solutionExtent(sol({ exit: 1, dep2: 0, variant: 1 }));
    const m = solutionExtent(sol({ exit: 1, dep2: 1, variant: 1 }));
    expect(l.w).toBeCloseTo(ludoraScene(false, 1).extent.w, 3);
    expect(m.w).toBeCloseTo(magnotesScene(false).extent.w, 3);
    expect(m.h).toBeCloseTo(magnotesScene(false).extent.h, 3);
    const v = solutionView(sol({ exit: 1, dep2: 1, variant: 1 }));
    expect(v.yaw).toBeCloseTo(magnotesScene(false).view.yaw, 3);
  });
});
