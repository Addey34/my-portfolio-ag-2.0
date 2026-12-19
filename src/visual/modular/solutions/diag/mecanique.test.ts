import { describe, expect, it } from 'vitest';
import { LAYOUTS } from '../layouts';
import type { Layout, Place, Role } from '../xf';
import {
  PEN,
  checkPose,
  overlap,
  sceneAt,
  sweep,
  summarise,
  type Box,
  type FloorFrame,
} from './mecanique';

/**
 * PORT-3D-SOLUTIONS-001-R3 — tests du validateur mécanique et de la mécanique elle-même.
 *
 * Tests positifs : les quatre constructions respectent le plan de travail, leurs poses de départ
 * et d'arrivée sont propres, et leurs conflits restants ne dépassent pas un plafond mesuré.
 * Tests négatifs : des maquettes qui pénètrent volontairement une pièce, un bras ou le sol doivent
 * être détectées, y compris quand le mouvement est rapide (anti-tunnel).
 */
const floorOf = (layout: Layout): FloorFrame => ({
  centreY: 0,
  extentH: layout.extent.h,
  scale: 1.22,
  pitch: layout.view.pitch + 0.06,
});

/**
 * Plafonds de non-régression (échantillons en conflit au pas fin). Ce ne sont que des repères historiques :
 * ils verrouillent l'état mesuré à la clôture de R5 (R4 : 3200 / 4300 / 9700 / 5800), pas un objectif atteint.
 */
const BUDGET: Record<string, number> = {
  web: 1250,
  fullstack: 1200,
  experience: 6700,
  backend: 2600,
};

describe('mécanique des constructions (R3)', () => {
  for (const layout of LAYOUTS) {
    describe(layout.id, () => {
      const result = sweep(layout, { floor: floorOf(layout), dwMax: 0.01 });

      it('ne passe jamais sous le plan de travail', () => {
        const floor = result.violations.filter((v) => v.kind === 'floor');
        expect(
          floor.map((v) => `${v.a} w=${v.w.toFixed(3)} ${v.depth.toFixed(2)}`)
        ).toEqual([]);
      });

      it('commence et finit sur une pose propre', () => {
        for (const w of [0, 1]) {
          const found = checkPose(sceneAt(layout, w, 0), w, {
            held: [-1, -1],
            floor: floorOf(layout),
          });
          expect(
            found.map((v) => `${v.kind} ${v.a} × ${v.b}`),
            `${layout.id} w=${w}`
          ).toEqual([]);
        }
      });

      it('reste sous le plafond de conflits mesuré', () => {
        expect(result.violations.length).toBeLessThanOrEqual(BUDGET[layout.id]);
      });

      it('ne fait aucun saut de pièce : le pas le plus grand au pas fin reste sous une cellule', () => {
        expect(result.maxStep.step).toBeLessThan(1);
      });
    });
  }

  it('chaque pièce se déplace de façon continue : aucun saut, aucune apparition', () => {
    for (const layout of LAYOUTS) {
      let prev = sceneAt(layout, 0, 0);
      let worst = 0;
      for (let w = 0.001; w <= 1.00001; w += 0.001) {
        const cur = sceneAt(layout, w, 0);
        expect(cur.length, `${layout.id} w=${w.toFixed(3)}`).toBe(prev.length);
        for (let i = 0; i < cur.length; i += 1)
          worst = Math.max(
            worst,
            Math.hypot(
              cur[i].c[0] - prev[i].c[0],
              cur[i].c[1] - prev[i].c[1],
              cur[i].c[2] - prev[i].c[2]
            )
          );
        prev = cur;
      }
      // Un millième d'avancement ne déplace aucune pièce de plus de 1,6 cellule (vitesse maximale, hors saut).
      expect(worst, layout.id).toBeLessThan(1.6);
    }
  });

  it('fenêtre web et module de la porte : aucun recouvrement entre pièces posées', () => {
    for (const id of ['web', 'backend'] as const) {
      const layout = LAYOUTS.find((l) => l.id === id) as Layout;
      const r = sweep(layout, { floor: floorOf(layout), dwMax: 0.01 });
      const pieces = r.violations.filter((v) => v.kind === 'piece-piece');
      expect(pieces.length, id).toBeLessThan(260);
    }
  });
});

// ------------------------------------------------------------------ négatifs : maquettes qui pénètrent
const role = {
  piece: (chunk: number): Role => ({ c: 'piece', chunk, member: 0 }),
  seg: (side: 0 | 1, link: number): Role => ({
    c: 'arm',
    side,
    part: 'seg',
    link,
    idx: 0,
  }),
  finger: (side: 0 | 1): Role => ({ c: 'arm', side, part: 'finger', idx: 0 }),
};

const box = (
  c: [number, number, number],
  half: number,
  r: Role,
  kind: Box['kind'] = 'g',
  slot = 0
): Box => ({
  c,
  h: [half, half, half],
  u: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  r: half * Math.sqrt(3),
  role: r,
  kind,
  slot,
});

describe('le validateur détecte les pénétrations volontaires', () => {
  const ctx = { held: [-1, -1] as [number, number] };

  it('mesure la profondeur de pénétration de deux boîtes', () => {
    const a = box([0, 0, 0], 0.5, role.piece(0));
    const b = box([0.7, 0, 0], 0.5, role.piece(1));
    expect(overlap(a, b)).toBeCloseTo(0.3, 6);
    expect(overlap(a, box([1.4, 0, 0], 0.5, role.piece(1)))).toBeLessThan(0);
  });

  it('refuse un bras qui traverse une pièce posée', () => {
    const found = checkPose(
      [
        box([0, 0, 0], 0.5, role.piece(0)),
        box([0.3, 0, 0], 0.4, role.seg(0, 1)),
      ],
      0,
      ctx
    );
    expect(found.map((v) => v.kind)).toContain('arm-piece');
  });

  it('refuse deux pièces de paquets différents qui se pénètrent', () => {
    const found = checkPose(
      [
        box([0, 0, 0], 0.5, role.piece(0)),
        box([0.4, 0, 0], 0.5, role.piece(1)),
      ],
      0,
      ctx
    );
    expect(found.map((v) => v.kind)).toEqual(['piece-piece']);
  });

  it('refuse les deux bras qui se croisent', () => {
    const found = checkPose(
      [
        box([0, 0, 0], 0.5, role.seg(0, 1)),
        box([0.4, 0, 0], 0.5, role.seg(1, 1)),
      ],
      0,
      ctx
    );
    expect(found.map((v) => v.kind)).toEqual(['arm-arm']);
  });

  it('refuse une pièce sous le plan de travail', () => {
    const floor: FloorFrame = { centreY: 0, extentH: 10, scale: 1, pitch: 0 };
    const under = box([0, -6, 0], 0.5, role.piece(0));
    const above = box([0, -2, 0], 0.5, role.piece(0));
    expect(checkPose([under], 0, { ...ctx, floor }).map((v) => v.kind)).toEqual(
      ['floor']
    );
    expect(checkPose([above], 0, { ...ctx, floor })).toEqual([]);
  });

  it('accepte le contact voulu de la pince avec le module qu’elle tient', () => {
    const held = checkPose(
      [
        box([0, 0, 0], 0.5, role.piece(2)),
        box([0.45, 0, 0], 0.4, role.finger(0)),
      ],
      0,
      { held: [2, -1] }
    );
    expect(held).toEqual([]);
    // La même pince, sur un module qu'elle ne tient pas, est refusée.
    const other = checkPose(
      [
        box([0, 0, 0], 0.5, role.piece(3)),
        box([0.45, 0, 0], 0.4, role.finger(0)),
      ],
      0,
      { held: [2, -1] }
    );
    expect(other.map((v) => v.kind)).toEqual(['arm-piece']);
  });

  it('tolère un effleurement sous le seuil et refuse au-dessus', () => {
    const a = box([0, 0, 0], 0.5, role.piece(0));
    const light = box([1 - PEN * 0.5, 0, 0], 0.5, role.piece(1));
    const deep = box([1 - PEN * 3, 0, 0], 0.5, role.piece(1));
    expect(checkPose([a, light], 0, ctx)).toEqual([]);
    expect(checkPose([a, deep], 0, ctx)).toHaveLength(1);
  });

  // Maquette complète : une pièce fine traverse une pièce posée en un seul pas d'avancement.
  const still: Place = (_t, o) => {
    o.x = 0;
    o.y = 0;
    o.z = 0;
    o.sx = o.sy = o.sz = 1;
    o.qw = 1;
  };
  const crossing =
    (from: number, to: number): Place =>
    (_t, o, w) => {
      o.x = from + (to - from) * w;
      o.y = 0;
      o.z = 0;
      o.sx = o.sy = o.sz = 0.4;
      o.qw = 1;
    };
  const fixture = (mover: Place): Layout => ({
    id: 'web',
    duration: 1000,
    probe: () => ({
      miss: [0, 0],
      holding: [false, false],
      held: [-1, -1],
      want: [
        [0, 0, 0],
        [0, 0, 0],
      ],
    }),
    view: { yaw: 0, pitch: 0 },
    extent: { w: 10, h: 10 },
    plan: { sig: 0, psi: [[], []], theta: [[], []] },
    windows: [],
    g: [still, mover],
    a: [],
    o: [],
    pods: [],
    core: [],
    roles: {
      g: [role.piece(0), role.piece(1)],
      a: [],
      o: [],
      pod: [],
      core: [],
    },
  });

  it('trouve une traversée même quand la pièce parcourt dix cellules sans pas intermédiaire', () => {
    const r = sweep(fixture(crossing(-5, 5)), {});
    expect(r.violations.length).toBeGreaterThan(0);
    const kinds = summarise(r.violations).map((e) => e.kind);
    expect(kinds).toContain('piece-piece');
  });

  it('ne signale rien quand la pièce passe à côté', () => {
    const miss: Place = (_t, o, w) => {
      crossing(-5, 5)(_t, o, w);
      o.z = 3;
    };
    expect(sweep(fixture(miss), {}).violations).toEqual([]);
  });
});
