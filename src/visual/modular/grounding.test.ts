import { describe, expect, it } from 'vitest';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import {
  sculpturePresence,
  Envelope,
  envelopeDip,
  groundedY,
  worldUp,
  type GroundBox,
} from './grounding';
import { groundDip, type SolState } from './solutions/blend';
import { CELL } from './journeyFormations';
import { newXf } from './solutions/layouts';
import { ludoraScene, type LudoraVariant } from './ludora/scene';
import { magnotesScene } from './magnotes/scene';
import { aigenScene } from './aigen/scene';
import { siteguardianScene } from './siteguardian/scene';
import { contactScene } from './contact/scene';
import type { DiagFrame } from './siteguardian/model';
import type { RunSlot } from './aigen/model';
import { galaxyScene } from './galaxy';
import { selectionScene } from './selection';
import type { SelFrame, SelectionScene } from './selection';
import { FLOOR_Y_DESKTOP } from '../foundations/FoundationRig';
import { MODULE_JOINT } from './journeyFormations';

/**
 * PORT-3D-GROUNDING-001 — la matière de Ludora et de MagNotes repose sur le sol du studio. Le groupe est incliné
 * autour de son centre : son arête basse passe sous la demi-hauteur de l'emprise non inclinée, et le directeur doit
 * relever la matière de cet enfoncement réel. Ces tests recalculent l'enveloppe avec Three.js (indépendamment du
 * module testé) sur les poses réelles des scènes.
 */

const rng = (seed: number): (() => number) => {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

/** Sommets monde (repère du groupe incliné) d'une boîte, par Three.js. */
function worldCorners(
  b: GroundBox,
  rotation: Euler,
  out: Vector3[] = []
): Vector3[] {
  const local = new Matrix4().compose(
    new Vector3(b.x, b.y, b.z),
    new Quaternion(b.qx, b.qy, b.qz, b.qw),
    new Vector3(b.sx, b.sy, b.sz)
  );
  const group = new Matrix4().makeRotationFromEuler(rotation);
  const full = group.multiply(local);
  for (let k = 0; k < 8; k += 1)
    out.push(
      new Vector3(
        k & 1 ? 0.5 : -0.5,
        k & 2 ? 0.5 : -0.5,
        k & 4 ? 0.5 : -0.5
      ).applyMatrix4(full)
    );
  return out;
}

function box(
  p: [number, number, number],
  s: [number, number, number],
  q: Quaternion = new Quaternion()
): GroundBox {
  return {
    x: p[0],
    y: p[1],
    z: p[2],
    sx: s[0],
    sy: s[1],
    sz: s[2],
    qx: q.x,
    qy: q.y,
    qz: q.z,
    qw: q.w,
  };
}

it('synchronise le volume et son ombre au changement de pièce', () => {
  expect(sculpturePresence(-1)).toBe(sculpturePresence(0));
  expect(sculpturePresence(0)).toBeLessThan(0.01);
  expect(sculpturePresence(0.5)).toBeGreaterThan(0.8);
  expect(sculpturePresence(1)).toBe(1);
  expect(sculpturePresence(2)).toBe(1);
});

describe('verticale du monde dans le repère du groupe', () => {
  it('coïncide avec l’inverse de la rotation Euler XYZ de Three.js', () => {
    const next = rng(7);
    for (let i = 0; i < 40; i += 1) {
      const yaw = (next() - 0.5) * 1.4;
      const pitch = next() * 0.8;
      const up = worldUp(yaw, pitch, { x: 0, y: 0, z: 0 });
      const rotation = new Matrix4().makeRotationFromEuler(
        new Euler(pitch, yaw, 0, 'XYZ')
      );
      const expected = new Vector3(0, 1, 0).applyMatrix4(
        rotation.clone().transpose()
      );
      expect(up.x).toBeCloseTo(expected.x, 9);
      expect(up.y).toBeCloseTo(expected.y, 9);
      expect(up.z).toBeCloseTo(expected.z, 9);
    }
  });

  it('est verticale sans inclinaison et unitaire', () => {
    const up = worldUp(0.4, 0, { x: 9, y: 9, z: 9 });
    expect(up.x).toBeCloseTo(0, 12);
    expect(up.y).toBeCloseTo(1, 12);
    expect(up.z).toBeCloseTo(0, 12);
    const tilted = worldUp(-0.3, 0.5, { x: 0, y: 0, z: 0 });
    expect(Math.hypot(tilted.x, tilted.y, tilted.z)).toBeCloseTo(1, 12);
  });
});

describe('enveloppe : sommet le plus bas', () => {
  it('égale le minimum des huit sommets de chaque boîte orientée (Three.js)', () => {
    const next = rng(11);
    for (let trial = 0; trial < 25; trial += 1) {
      const env = new Envelope();
      const boxes: GroundBox[] = [];
      for (let i = 0; i < 12; i += 1) {
        const q = new Quaternion().setFromEuler(
          new Euler(next() * 3, next() * 3, next() * 3)
        );
        boxes.push(
          box(
            [(next() - 0.5) * 20, next() * 6, (next() - 0.5) * 14],
            [0.2 + next() * 4, 0.2 + next() * 2, 0.2 + next() * 4],
            q
          )
        );
      }
      for (const b of boxes) env.add(b);
      env.seal(Math.PI / 2 - 0.01);
      const yaw = (next() - 0.5) * 0.9;
      const pitch = next() * 0.6;
      const up = worldUp(yaw, pitch, { x: 0, y: 0, z: 0 });
      let expected = Infinity;
      for (const b of boxes)
        for (const c of worldCorners(b, new Euler(pitch, yaw, 0, 'XYZ')))
          expected = Math.min(expected, c.y);
      expect(env.lowest(up)).toBeCloseTo(expected, 4);
    }
  });

  it('ignore les cubes minuscules et reste vide sans cube', () => {
    const env = new Envelope();
    env.add(box([0, -50, 0], [0.001, 0.001, 0.001]));
    env.seal();
    expect(env.points.length).toBe(0);
    expect(env.lowest({ x: 0, y: 1, z: 0 })).toBe(Infinity);
    expect(envelopeDip(env, { x: 0, y: 1, z: 0 }, 1)).toBe(0);
  });

  it('écarter les sommets hauts ne change pas l’arête basse pour les inclinaisons visées', () => {
    const next = rng(23);
    const env = new Envelope();
    const all: GroundBox[] = [];
    for (let i = 0; i < 80; i += 1) {
      const b = box(
        [(next() - 0.5) * 24, next() * 12, (next() - 0.5) * 16],
        [0.4 + next() * 3, 0.4 + next() * 2, 0.4 + next() * 3]
      );
      all.push(b);
      env.add(b);
    }
    // Un socle large au sol, comme dans les scènes réelles.
    const base = box([0, 0, 0], [26, 0.6, 18]);
    all.push(base);
    env.add(base);
    env.seal();
    for (let yaw = -0.6; yaw <= 0.6; yaw += 0.1)
      for (let pitch = 0; pitch <= 0.6; pitch += 0.05) {
        const up = worldUp(yaw, pitch, { x: 0, y: 0, z: 0 });
        let expected = Infinity;
        for (const b of all)
          for (const c of worldCorners(b, new Euler(pitch, yaw, 0, 'XYZ')))
            expected = Math.min(expected, c.y);
        expect(env.lowest(up)).toBeCloseTo(expected, 4);
      }
  });
});

describe('enfoncement et relèvement', () => {
  it('suit la formule analytique d’une dalle inclinée', () => {
    // Dalle 10 × 2 × 6 centrée : demi-hauteur 1, demi-profondeur 3, tangage p : cos p + 3 sin p − 1.
    const env = new Envelope();
    env.add(box([0, 0, 0], [10, 2, 6]));
    env.seal(Math.PI / 2 - 0.01);
    for (const pitch of [0, 0.1, 0.3, 0.4]) {
      const up = worldUp(0, pitch, { x: 0, y: 0, z: 0 });
      const expected = Math.cos(pitch) + 3 * Math.sin(pitch) - 1;
      expect(envelopeDip(env, up, 1)).toBeCloseTo(Math.max(0, expected), 9);
    }
  });

  it('est nul à plat et ne descend jamais sous l’emprise', () => {
    const env = new Envelope();
    env.add(box([0, 0, 0], [10, 2, 6]));
    env.seal();
    expect(envelopeDip(env, { x: 0, y: 1, z: 0 }, 1)).toBeCloseTo(0, 12);
    // Emprise plus haute que la matière : l'enveloppe ne descend pas, aucun relèvement négatif.
    expect(envelopeDip(env, { x: 0, y: 1, z: 0 }, 5)).toBe(0);
  });

  it('relève le pivot proportionnellement au dosage et à l’échelle', () => {
    expect(groundedY(1, 2, 0.5, 1)).toBeCloseTo(2, 12);
    expect(groundedY(1, 2, 0.5, 0.5)).toBeCloseTo(1.5, 12);
    expect(groundedY(1, 2, 0.5, 0)).toBe(1);
    expect(groundedY(1, 2, 0.5, 7)).toBeCloseTo(2, 12);
    expect(groundedY(1, 0, 0.5, 1)).toBe(1);
  });
});

/* ------------------------------------------------------------------ */
/* Poses réelles des scènes                                            */
/* ------------------------------------------------------------------ */

const NO_FOCUS: readonly number[] = [0, 0, 0];
const frameOf = (
  compact: boolean,
  time: number,
  extra: Partial<SelFrame> = {}
): SelFrame => ({
  time,
  focus: NO_FOCUS,
  compact,
  leave: 0,
  depart: 0,
  ...extra,
});

/** Toutes les boîtes d'une scène à un cadre donné, en unités du groupe (comme `placeLudora` et `placeMagnotes`). */
function sceneBoxes(scene: SelectionScene, frame: SelFrame): GroundBox[] {
  const xf = newXf();
  const out: GroundBox[] = [];
  for (const list of [scene.g, scene.a, scene.o])
    for (const place of list) {
      place(frame, xf);
      const side = (cells: number): number =>
        Math.max(0.002, cells * CELL - MODULE_JOINT);
      if (xf.sx <= 0 && xf.sy <= 0 && xf.sz <= 0) continue;
      out.push({
        x: xf.x * CELL,
        y: xf.y * CELL,
        z: xf.z * CELL,
        sx: side(xf.sx),
        sy: side(xf.sy),
        sz: side(xf.sz),
        qx: xf.qx,
        qy: xf.qy,
        qz: xf.qz,
        qw: xf.qw,
      });
    }
  return out;
}

const sol = (extra: Partial<SolState> = {}): SolState => ({
  build: 1,
  a: 0,
  b: 0,
  k: 0,
  wa: 0,
  wb: 0,
  exit: 1,
  leave: 1,
  depart: 1,
  dep2: 0,
  dep3: 0,
  dep4: 0,
  proj: 0,
  variant: 0,
  compact: 0,
  ...extra,
});

/**
 * Hauteur de l'arête basse de la matière au-dessus du plan visé, en unités du groupe, une fois le relèvement
 * appliqué : positif = jeu au-dessus du sol, négatif = enfoncement.
 */
function clearance(
  scene: SelectionScene,
  frame: SelFrame,
  state: SolState,
  yaw: number,
  pitch: number
): number {
  const rotation = new Euler(pitch, yaw, 0, 'XYZ');
  let low = Infinity;
  for (const b of sceneBoxes(scene, frame))
    for (const c of worldCorners(b, rotation)) low = Math.min(low, c.y);
  const up = worldUp(yaw, pitch, { x: 0, y: 0, z: 0 });
  const dip = groundDip(state, up);
  return low + (scene.extent.h * CELL) / 2 + dip;
}

/** Inclinaisons rencontrées : celle de la vue, plus le pointeur aux quatre coins (±0,17 de lacet, ±0,06 de tangage). */
function tilts(
  view: { yaw: number; pitch: number },
  amplitude: number
): [number, number][] {
  const out: [number, number][] = [];
  for (const dy of [-0.17 - 0.045, 0, 0.17 + 0.045])
    for (const dp of [-0.06, 0, 0.06])
      out.push([
        view.yaw * amplitude + dy * amplitude,
        view.pitch * amplitude + dp * amplitude,
      ]);
  return out;
}

describe('Ludora : la salle des règles repose sur le sol', () => {
  for (const compact of [false, true])
    for (const variant of [0, 1, 2] as LudoraVariant[]) {
      it(`variante ${variant}${compact ? ' (cadre étroit)' : ''} : jamais sous le plan, au contact`, () => {
        const scene = ludoraScene(compact, variant);
        for (const [yaw, pitch] of tilts(scene.view, compact ? 0.6 : 1)) {
          let min = Infinity;
          // Cadres décalés par rapport à l'échantillonnage de l'enveloppe (autre instant de la partie).
          for (const time of [0.7, 4.3, 9.1, 17.9, 31.3, 55.7, 101.3]) {
            const c = clearance(
              scene,
              frameOf(compact, time),
              sol({ variant, compact: compact ? 1 : 0 }),
              yaw,
              pitch
            );
            min = Math.min(min, c);
          }
          // Tolérance : 1 mm monde (≈ 0,003 unité du groupe) ; le contact doit être exact, pas flottant.
          expect(min).toBeGreaterThanOrEqual(-0.003);
          expect(min).toBeLessThanOrEqual(0.003);
        }
      });
    }
});

describe('Sélection : le totem repose sur le sol', () => {
  /** Aucun bras, chaque bras seul, et le survol qui passe de l'un à l'autre. */
  const focuses: number[][] = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
    [0.5, 0.5, 0],
    [0, 0.5, 0.5],
    [0.5, 0, 0.5],
    [0.3, 0.3, 0.3],
  ];
  for (const compact of [false, true])
    it(`${compact ? 'cadre étroit' : 'cadre large'} : jamais enfoncé, flottement borné, relèvement indépendant du survol`, () => {
      const scene = selectionScene(compact);
      let worst = Infinity;
      let floating = -Infinity;
      let neutral = -Infinity;
      for (const [yaw, pitch] of tilts(scene.view, compact ? 0.6 : 1))
        for (const time of [0.7, 4.3, 9.1, 17.9, 31.3])
          for (const focus of focuses) {
            const c = clearance(
              scene,
              frameOf(compact, time, { focus }),
              sol({ leave: 0, depart: 0, compact: compact ? 1 : 0, focus }),
              yaw,
              pitch
            );
            worst = Math.min(worst, c);
            floating = Math.max(floating, c);
          }
      // Inclinaison de la vue seule (pointeur au centre), aucun bras choisi : la pose que voit le visiteur.
      for (const time of [0.7, 4.3, 9.1, 17.9, 31.3])
        neutral = Math.max(
          neutral,
          clearance(
            scene,
            frameOf(compact, time),
            sol({ leave: 0, depart: 0, compact: compact ? 1 : 0 }),
            scene.view.yaw * (compact ? 0.6 : 1),
            scene.view.pitch * (compact ? 0.6 : 1)
          )
        );
      // Aucun enfoncement (tolérance : 1 mm monde, ≈ 0,003 unité du groupe).
      expect(worst).toBeGreaterThanOrEqual(-0.003);
      // L'enveloppe est l'union des bras : la composition peut flotter d'une fraction de cellule. Mesures : 0,14
      // (large) et 0,39 (étroit) aux inclinaisons extrêmes du pointeur ; 0,06 et 0,28 à la pose neutre.
      expect(floating).toBeLessThan(compact ? 0.45 : 0.16);
      expect(neutral).toBeLessThan(compact ? 0.3 : 0.09);
      // Le relèvement ne dépend pas de la mise en avant : survoler un bras ne fait pas bouger le groupe.
      const up = worldUp(0.2, 0.3, { x: 0, y: 0, z: 0 });
      const none = groundDip(
        sol({ leave: 0, depart: 0, compact: compact ? 1 : 0 }),
        up
      );
      for (const focus of focuses)
        expect(
          groundDip(
            sol({ leave: 0, depart: 0, compact: compact ? 1 : 0, focus }),
            up
          )
        ).toBe(none);
    });
});

describe('Galaxy : la table d’échelle repose sur le sol', () => {
  for (const compact of [false, true])
    it(`${compact ? 'cadre étroit' : 'cadre large'} : au contact pour les deux échelles de l'observatoire, à tout instant`, () => {
      const scene = galaxyScene(compact);
      const state = sol({ leave: 1, depart: 0, compact: compact ? 1 : 0 });
      for (const [yaw, pitch] of tilts(scene.view, compact ? 0.6 : 1))
        for (const radii of [
          undefined,
          [0.03, 0.17, 1],
          [0.43, 0.65, 1],
          [0.12, 0.3, 1],
        ])
          for (const time of [0.7, 4.3, 9.1, 17.9, 31.3, 55.7]) {
            const c = clearance(
              scene,
              frameOf(compact, time, { leave: 1, radii }),
              state,
              yaw,
              pitch
            );
            expect(c).toBeGreaterThanOrEqual(-0.003);
            expect(c).toBeLessThanOrEqual(0.003);
          }
    });
});

describe('cause racine : sans relèvement, le groupe incliné s’enfonce dans le sol', () => {
  it('Ludora et MagNotes passent de 0,5 à 1,5 unité du groupe sous le plan avec l’inclinaison de leur vue', () => {
    const lud = ludoraScene(false, 0);
    const mag = magnotesScene(false);
    for (const [scene, state, frame] of [
      [lud, sol({ variant: 0 }), frameOf(false, 4.3)],
      [mag, sol({ dep2: 1 }), frameOf(false, 3.3, { proj: 0, liveK: 1 })],
    ] as const) {
      const up = worldUp(scene.view.yaw, scene.view.pitch, {
        x: 0,
        y: 0,
        z: 0,
      });
      const corrected = clearance(
        scene,
        frame,
        state,
        scene.view.yaw,
        scene.view.pitch
      );
      const uncorrected = corrected - groundDip(state, up);
      expect(uncorrected).toBeLessThan(-0.5);
      expect(uncorrected).toBeGreaterThan(-1.5);
    }
  });
});

describe('MagNotes : le moteur de projections repose sur le sol', () => {
  for (const compact of [false, true])
    it(`trois projections et leurs passages${compact ? ' (cadre étroit)' : ''} : au contact, jamais enfoncé`, () => {
      const scene = magnotesScene(compact);
      for (const [yaw, pitch] of tilts(scene.view, compact ? 0.6 : 1)) {
        let min = Infinity;
        for (const proj of [0, 0.4, 1, 1.35, 2, 2.6])
          for (const time of [0, 3.3, 11.2, 18.6, 22.6]) {
            const c = clearance(
              scene,
              frameOf(compact, time, { proj, liveK: 1 }),
              sol({
                dep2: 1,
                proj,
                compact: compact ? 1 : 0,
              }),
              yaw,
              pitch
            );
            min = Math.min(min, c);
          }
        expect(min).toBeGreaterThanOrEqual(-0.003);
        expect(min).toBeLessThanOrEqual(0.003);
      }
    });

  it('la file d’attente de la sortie vers les études ne passe pas sous le plan', () => {
    const scene = magnotesScene(false);
    for (const dep3 of [0, 0.2, 0.4, 0.6])
      for (const [yaw, pitch] of tilts(scene.view, 1)) {
        const c = clearance(
          scene,
          frameOf(false, 5, { proj: 0, depart: dep3, liveK: 1 }),
          sol({ dep2: 1 }),
          yaw,
          pitch
        );
        expect(c).toBeGreaterThanOrEqual(-0.02);
      }
  });
});

describe('AIGen : l’atelier de calcul repose sur le sol', () => {
  const RUNS: (readonly RunSlot[] | undefined)[] = [
    undefined,
    [
      { s: 1, p: 0.17 },
      { s: 0, p: 0 },
      { s: 0, p: 0 },
      { s: 0, p: 0 },
    ],
    [
      { s: 1, p: 0.83 },
      { s: 0, p: 0 },
      { s: 0, p: 0 },
      { s: 0, p: 0 },
    ],
    [
      { s: 2, p: 1 },
      { s: 3, p: 0.5 },
      { s: 1, p: 0.33 },
      { s: 4, p: 0 },
    ],
  ];
  for (const compact of [false, true])
    it(`cycle complet, mode piloté et début de sortie${compact ? ' (cadre étroit)' : ''} : au contact, jamais enfoncé`, () => {
      const scene = aigenScene(compact);
      for (const [yaw, pitch] of tilts(scene.view, compact ? 0.6 : 1)) {
        let min = Infinity;
        // Instants et états décalés par rapport à l'échantillonnage de l'enveloppe.
        for (const run of RUNS)
          for (const time of [
            0.7, 2.9, 5.3, 8.1, 10.7, 13.3, 16.9, 23.1, 31.7, 47.3,
          ])
            for (const depart of [0, 0.13, 0.31]) {
              const c = clearance(
                scene,
                frameOf(compact, time, { depart, run }),
                sol({ dep2: 1, dep3: 1, compact: compact ? 1 : 0 }),
                yaw,
                pitch
              );
              min = Math.min(min, c);
            }
        expect(min).toBeGreaterThanOrEqual(-0.003);
        expect(min).toBeLessThanOrEqual(0.003);
      }
    });
});

describe('SiteGuardian : le portique de vérification repose sur le sol', () => {
  const DIAGS: (DiagFrame | undefined)[] = [
    undefined,
    ...[0, 1, 2, 3].flatMap((st) => [
      { s: st, hist: [], active: st >= 2 },
      {
        s: st,
        hist: Array.from({ length: 18 }, (_, i) => (i % 4 === 0 ? 0 : 1)),
        active: st >= 2,
      },
    ]),
  ];
  const TIMES = [
    0.7, 2.3, 4.1, 6.9, 8.7, 10.3, 12.9, 14.1, 15.7, 17.3, 19.1, 21.7, 22.9,
    24.7, 31.3, 47.9,
  ];
  for (const compact of [false, true])
    it(`deux cycles et états du laboratoire${compact ? ' (cadre étroit)' : ''} : au contact, jamais enfoncé`, () => {
      const scene = siteguardianScene(compact);
      for (const [yaw, pitch] of tilts(scene.view, compact ? 0.6 : 1)) {
        let min = Infinity;
        // Instants décalés par rapport à l'échantillonnage de l'enveloppe, états lissés du laboratoire compris.
        for (const diag of DIAGS)
          for (const time of TIMES) {
            const c = clearance(
              scene,
              frameOf(compact, time, { diag }),
              sol({
                dep2: 1,
                dep3: 1,
                dep4: 1,
                diag,
                compact: compact ? 1 : 0,
              }),
              yaw,
              pitch
            );
            min = Math.min(min, c);
          }
        expect(min).toBeGreaterThanOrEqual(-0.003);
        expect(min).toBeLessThanOrEqual(0.003);
      }
    });
});

describe('Contact : le courrier repose sur le sol', () => {
  // Poses décalées par rapport à l'échantillonnage de l'enveloppe (40 pas) : feuille en retrait, en cours de glissement,
  // en place, puis cachet en l'air et posé.
  const SEATS = Array.from({ length: 1001 }, (_, i) => i / 1000);
  for (const compact of [false, true])
    it(`glissement de la feuille et pose du cachet${compact ? ' (cadre étroit)' : ''} : au contact, jamais enfoncé`, () => {
      const scene = contactScene(compact);
      for (const [yaw, pitch] of tilts(scene.view, compact ? 0.6 : 1)) {
        let min = Infinity;
        for (const seat of SEATS)
          min = Math.min(
            min,
            clearance(
              scene,
              frameOf(compact, 0, { seat }),
              sol({
                dep2: 1,
                dep3: 1,
                dep4: 1,
                dep5: 1,
                compact: compact ? 1 : 0,
              }),
              yaw,
              pitch
            )
          );
        expect(min).toBeGreaterThanOrEqual(-0.003);
        expect(min).toBeLessThanOrEqual(0.003);
      }
    });
});

describe('Contact : état d’arrivée et signe du relèvement', () => {
  for (const compact of [false, true])
    it(`assemblé : contact exact pour toutes les inclinaisons ; soulevé : jeu borné${compact ? ' (cadre étroit)' : ''}`, () => {
      const scene = contactScene(compact);
      const state = sol({
        dep2: 1,
        dep3: 1,
        dep4: 1,
        dep5: 1,
        compact: compact ? 1 : 0,
      });
      for (const [yaw, pitch] of tilts(scene.view, compact ? 0.6 : 1)) {
        // Arrivée directe sur #contact : l'état final pose exactement, ni enfoncé ni flottant.
        const rest = clearance(
          scene,
          frameOf(compact, 0, { seat: 1 }),
          state,
          yaw,
          pitch
        );
        expect(Math.abs(rest)).toBeLessThanOrEqual(0.003);
        // Feuille en retrait, cachet en l'air : le pied (les coins de l'enveloppe) ne bouge pas, le jeu reste borné à 0,03.
        const lifted = clearance(
          scene,
          frameOf(compact, 0, { seat: 0 }),
          state,
          yaw,
          pitch
        );
        expect(lifted).toBeGreaterThanOrEqual(-0.003);
        expect(lifted).toBeLessThanOrEqual(0.03);
      }
    });

  it('le relèvement de Contact est celui de son enveloppe (fini) ; SiteGuardian garde le sien', () => {
    const scene = contactScene(false);
    const up = worldUp(0, 0.3, { x: 0, y: 0, z: 0 });
    const contact = sol({ dep2: 1, dep3: 1, dep4: 1, dep5: 1 });
    expect(Number.isFinite(groundDip(contact, up))).toBe(true);
    // SiteGuardian (dep5 = 0) garde un relèvement positif ou nul : le contrat des chapitres approuvés est inchangé.
    const gantry = sol({ dep2: 1, dep3: 1, dep4: 1, dep5: 0 });
    expect(groundDip(gantry, up)).toBeGreaterThanOrEqual(0);
    expect(scene.extent.h).toBeGreaterThan(0);
  });
});

describe('relèvement : continuité, absence de mémoire, périmètre', () => {
  const up = worldUp(0.34, 0.36, { x: 0, y: 0, z: 0 });

  it('est nul tant que la matière est celle de Solutions (règle son propre sol), puis croît avec la formation de Sélection', () => {
    expect(groundDip(sol({ exit: 0, leave: 0, depart: 0 }), up)).toBe(0);
    let previous = 0;
    for (let i = 0; i <= 100; i += 1) {
      const dip = groundDip(sol({ exit: i / 100, leave: 0, depart: 0 }), up);
      expect(dip).toBeGreaterThanOrEqual(0);
      expect(Math.abs(dip - previous)).toBeLessThan(0.05);
      previous = dip;
    }
    expect(previous).toBeGreaterThan(0.01);
  });

  it('passe sans à-coup de Sélection à Galaxy (leave), puis de Galaxy à Ludora (depart)', () => {
    let previous = groundDip(sol({ leave: 0, depart: 0 }), up);
    for (let i = 0; i <= 100; i += 1) {
      const dip = groundDip(sol({ leave: i / 100, depart: 0 }), up);
      expect(Math.abs(dip - previous)).toBeLessThan(0.1);
      previous = dip;
    }
    // Galaxy s'enfonce bien plus que Sélection : la valeur finale du balayage est celle de Galaxy.
    expect(previous).toBeGreaterThan(0.5);
  });

  it('glisse sans à-coup du relèvement de Galaxy à celui de Ludora (départ), puis à celui de MagNotes', () => {
    let previous = groundDip(sol({ depart: 0 }), up);
    for (let i = 0; i <= 100; i += 1) {
      const dip = groundDip(sol({ depart: i / 100 }), up);
      expect(Math.abs(dip - previous)).toBeLessThan(0.1);
      previous = dip;
    }
    let step = 0;
    previous = groundDip(sol({ depart: 1 }), up);
    for (let i = 0; i <= 100; i += 1) {
      const dip = groundDip(sol({ dep2: i / 100 }), up);
      step = Math.max(step, Math.abs(dip - previous));
      previous = dip;
    }
    expect(step).toBeLessThan(0.1);
  });

  it('glisse sans à-coup du relèvement de MagNotes à celui d’AIGen (dep3)', () => {
    let previous = groundDip(sol({ dep2: 1, dep3: 0 }), up);
    for (let i = 0; i <= 100; i += 1) {
      const dip = groundDip(sol({ dep2: 1, dep3: i / 100 }), up);
      expect(Math.abs(dip - previous)).toBeLessThan(0.1);
      previous = dip;
    }
  });

  it('glisse sans à-coup du relèvement d’AIGen à celui de SiteGuardian (dep4), puis de celui du portique à celui de Contact (dep5)', () => {
    let previous = groundDip(sol({ dep2: 1, dep3: 1, dep4: 0 }), up);
    for (let i = 0; i <= 100; i += 1) {
      const dip = groundDip(sol({ dep2: 1, dep3: 1, dep4: i / 100 }), up);
      expect(Math.abs(dip - previous)).toBeLessThan(0.1);
      previous = dip;
    }
    previous = groundDip(sol({ dep2: 1, dep3: 1, dep4: 1, dep5: 0 }), up);
    for (let i = 0; i <= 100; i += 1) {
      const dip = groundDip(
        sol({ dep2: 1, dep3: 1, dep4: 1, dep5: i / 100 }),
        up
      );
      expect(Math.abs(dip - previous)).toBeLessThan(0.1);
      previous = dip;
    }
    // Contact tenu : le relèvement ne bouge plus une fois le monogramme posé.
    expect(
      groundDip(sol({ dep2: 1, dep3: 1, dep4: 1, dep5: 1 }), up)
    ).toBeCloseTo(previous, 12);
  });

  it('est une fonction de l’état seul : aller, retour et répétition donnent la même valeur', () => {
    const path = [0, 0.3, 0.8, 1, 0.5, 0.1, 0.3, 0.8];
    const first = path.map((v) => groundDip(sol({ depart: v }), up));
    const again = path.map((v) => groundDip(sol({ depart: v }), up));
    expect(again).toEqual(first);
    expect(first[1]).toBe(first[6]);
    expect(first[2]).toBe(first[7]);
  });

  it('suit l’inclinaison : un groupe plus penché s’enfonce davantage, un groupe à plat pas du tout', () => {
    const flat = groundDip(
      sol({ depart: 1 }),
      worldUp(0, 0, { x: 0, y: 0, z: 0 })
    );
    const tilted = groundDip(sol({ depart: 1 }), up);
    const more = groundDip(
      sol({ depart: 1 }),
      worldUp(0.34, 0.5, { x: 0, y: 0, z: 0 })
    );
    expect(flat).toBeLessThan(0.05);
    expect(tilted).toBeGreaterThan(1);
    expect(more).toBeGreaterThan(tilted);
  });
});

describe('niveau du sol', () => {
  it('le directeur et le rig partagent la ligne de sol du studio', () => {
    expect(FLOOR_Y_DESKTOP).toBe(-3.15);
  });
});
