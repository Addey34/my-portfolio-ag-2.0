import {
  Module,
  SceneBuilder,
  setBar,
  setBox,
  turn,
  type Pose,
  type SelFrame,
  type SelectionScene,
} from '../selection/kit';
import { sealOf, slideOf } from './scene';

/**
 * PORT-TRIO-007 — prototype « Correspondance AG ».
 * Une enveloppe ouverte, son pli inférieur, deux panneaux de papier
 * articulés autour de leur pli commun et un cachet portant AG.
 * La feuille glisse dans l'espace réel entre les parois ; le cachet
 * rejoint la façade. Pas de plateau ni de mouvement perpétuel.
 */
const PAPER = 7;
const STEEL = 8;
const COPPER = 0;
const W = 14.2;
const FLOOR = -9;
const REAR_Z = -0.53;
const FRONT_Z = 0.65;
const CARD_Z = 0.08;
const CARD_BOTTOM = -5.1;
const LOWER_H = 6.2;
const UPPER_H = 3.8;
const CARD_W = 10.3;
const CARD_T = 0.16;

type Point = readonly [number, number, number];

function build(compact: boolean): SelectionScene {
  const b = new SceneBuilder();
  const root = new Module(0, () => {});
  const k = compact ? 0.82 : 1;
  const x = (n: number) => n * k;
  const fixed = (
    fin: 'g' | 'a' | 'o',
    p: Point,
    size: Point,
    tone = 0,
    glow = 0
  ) =>
    b.fixed(fin, root, [x(p[0]), p[1], p[2]], [x(size[0]), size[1], size[2]], {
      tone,
      glow,
    });
  const line = (
    fin: 'g' | 'a' | 'o',
    a: Point,
    c: Point,
    thick: number,
    tone = 0,
    glow = 0
  ) =>
    b.cube(
      fin,
      root,
      (p) => {
        setBar(p, x(a[0]), a[1], a[2], x(c[0]), c[1], c[2], thick);
      },
      { tone, glow }
    );

  // Deux parois minces, reliées par le pli inférieur et les soufflets
  // latéraux. La poche n'est pas un bloc plein derrière la feuille.
  fixed('g', [0, -4.1, REAR_Z], [W, 9.8, 0.24]);
  fixed('a', [0, -4.1, REAR_Z + 0.15], [W - 0.44, 9.36, 0.06], PAPER, -0.22);
  fixed('g', [0, -5.75, FRONT_Z], [W, 6.5, 0.23]);
  fixed(
    'g',
    [0, FLOOR + 0.13, (REAR_Z + FRONT_Z) / 2],
    [W, 0.26, FRONT_Z - REAR_Z + 0.23]
  );
  for (const side of [-1, 1]) {
    const px = side * (W / 2 - 0.12);
    fixed(
      'g',
      [px, -5.75, (REAR_Z + FRONT_Z) / 2],
      [0.24, 6.5, FRONT_Z - REAR_Z]
    );
    fixed('a', [px, -5.75, FRONT_Z + 0.13], [0.12, 6.1, 0.1], STEEL);
    line(
      'a',
      [side * 6.68, -2.65, FRONT_Z + 0.14],
      [side * 1.35, -5.25, FRONT_Z + 0.14],
      0.11,
      COPPER
    );
    line(
      'a',
      [side * 6.68, -8.65, FRONT_Z + 0.14],
      [side * 1.35, -5.25, FRONT_Z + 0.14],
      0.1,
      STEEL,
      -0.12
    );
  }
  fixed('a', [0, -2.57, FRONT_Z + 0.14], [W - 0.35, 0.14, 0.1], COPPER);
  fixed('a', [0, -8.76, FRONT_Z + 0.14], [W - 0.35, 0.13, 0.1], STEEL);

  // Le pli supérieur de la feuille est calculé dans le repère du
  // panneau inférieur : aucun écart entre les deux charnières.
  function onPaper(
    p: Pose,
    f: SelFrame,
    panel: 0 | 1,
    lx: number,
    ly: number,
    lz: number,
    size: Point
  ) {
    const remaining = 1 - slideOf(f.seat);
    const bottom = CARD_BOTTOM + 2.95 * remaining;
    const ang = panel === 0 ? 0 : 0.12 + 0.2 * remaining;
    const base = bottom + (panel === 0 ? 0 : LOWER_H);
    setBox(
      p,
      x(lx),
      base + ly * Math.cos(ang) - lz * Math.sin(ang),
      CARD_Z + ly * Math.sin(ang) + lz * Math.cos(ang),
      x(size[0]),
      size[1],
      size[2]
    );
    if (ang !== 0) turn(p, 'x', ang);
  }
  for (const panel of [0, 1] as const) {
    const height = panel === 0 ? LOWER_H : UPPER_H;
    b.cube(
      'a',
      root,
      (p, f) =>
        onPaper(p, f, panel, 0, height / 2, 0, [
          CARD_W,
          height - 0.025,
          CARD_T,
        ]),
      { tone: PAPER, glow: -0.25 }
    );
    // Fin liseré en tête et lignes de composition volontairement
    // abstraites : le vrai contenu et les coordonnées restent en HTML.
    const rows = panel === 0 ? [4.85, 4.12, 3.4] : [2.65, 1.78, 0.9];
    rows.forEach((y, i) => {
      const length = i === 0 && panel === 1 ? 4.3 : 7.9 - i * 0.6;
      b.cube(
        i === 0 && panel === 1 ? 'o' : 'g',
        root,
        (p, f) => {
          onPaper(p, f, panel, -4.05 + length / 2, y, CARD_T / 2 + 0.027, [
            length,
            i === 0 && panel === 1 ? 0.16 : 0.12,
            0.045,
          ]);
        },
        { tone: i === 0 && panel === 1 ? COPPER : 0, glow: 0 }
      );
    });
  }

  // Cachet facetté (neuf bandes contiguës, non deux carrés superposés).
  // Les traits AG et la cire relisent la même pose du cachet.
  const sealPosition = (f: SelFrame): Point => {
    const remaining = 1 - sealOf(f.seat);
    return [
      x(3.9),
      -5.25 + 0.65 * remaining,
      FRONT_Z + 0.21 + 1.15 * remaining,
    ];
  };
  const radius = 1.34;
  const row = (2 * radius) / 9;
  for (let i = 0; i < 9; i++) {
    const yy = -radius + (i + 0.5) * row;
    const width = 2 * Math.sqrt(Math.max(0, radius * radius - yy * yy));
    b.cube(
      'o',
      root,
      (p, f) => {
        const at = sealPosition(f);
        setBox(p, at[0], at[1] + yy, at[2], x(width), row + 0.005, 0.19);
      },
      { tone: COPPER, glow: -0.16 }
    );
  }
  const mark = (ax: number, ay: number, bx: number, by: number) =>
    b.cube('g', root, (p, f) => {
      const at = sealPosition(f);
      setBar(
        p,
        at[0] + x(ax),
        at[1] + ay,
        at[2] + 0.12,
        at[0] + x(bx),
        at[1] + by,
        at[2] + 0.12,
        0.105
      );
    });
  // A : deux lames, traverse. G : contour ouvert, retour intérieur.
  mark(-1.04, -0.58, -0.61, 0.62);
  mark(-0.61, 0.62, -0.18, -0.58);
  mark(-0.89, -0.15, -0.33, -0.15);
  mark(0.98, 0.53, 0.28, 0.53);
  mark(0.28, 0.53, 0.06, 0.27);
  mark(0.06, 0.27, 0.06, -0.32);
  mark(0.06, -0.32, 0.28, -0.56);
  mark(0.28, -0.56, 0.98, -0.56);
  mark(0.98, -0.56, 0.98, -0.08);
  mark(0.98, -0.08, 0.52, -0.08);

  return {
    id: 'contact',
    extent: { w: 15.1 * k, h: 18 },
    view: { yaw: -0.25, pitch: 0.11 },
    g: b.g,
    a: b.a,
    o: b.o,
    order: b.order,
    anchors: [[0, 0, 0]],
  };
}

const cache: Array<SelectionScene | undefined> = [];
/** Prototype isolé : Contact 004 reste le chemin actif. */
export function contactAtelier007(compact = false): SelectionScene {
  const i = compact ? 1 : 0;
  return (cache[i] ??= build(compact));
}
