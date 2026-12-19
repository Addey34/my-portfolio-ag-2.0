import type { V3 } from '../constructeur';
import type { SceneSpec } from './compose';
import type { PieceSpec } from './geste';
import {
  HOME_WIDE,
  MAGAZINE,
  Z,
  composite,
  piece,
  shrink,
  COMPACT_K,
  type PartIn,
} from './scenes';

/**
 * PORT-3D-SOLUTIONS-001-R9 — ouvrages des prestations Full-stack, 3D et Backend.
 *
 * Principe (décision R9) : la richesse visuelle vient de sous-ensembles rigides manipulés d'un seul
 * geste, jamais d'un nombre de gestes. Tous reposent sur le même socle que le Web qualifié : une
 * semelle posée au sol, puis des modules espacés (aucun n'est empilé sur un module plus large), enfin
 * une poutre de liaison. Les alvéoles sont choisies hors ligne par `diag/glouton.diag.test.ts`.
 */
const p = (
  kind: PartIn['kind'],
  size: V3,
  at: V3,
  extra: Partial<PartIn> = {}
): PartIn => ({ kind, size, at, ...extra });

const COMMON = {
  shiftY: -1.3,
  home: HOME_WIDE,
  magazine: MAGAZINE,
  extent: { w: 16, h: 14 },
} as const;

/** Semelle commune : la même pièce que le Web qualifié (premier geste éprouvé). */
const base = (slot: number): PieceSpec =>
  piece(slot, 1, 'g', [9.6, 0.7, 0.9], [0, -2.8, Z]);
const TOP = -2.45; // dessus de la semelle

/** Alvéoles et mains figées par `diag/glouton.diag.test.ts` : une entrée [alvéole, main] par geste. */
const assigned = (
  scene: SceneSpec,
  list: readonly (readonly [number, 0 | 1])[]
): SceneSpec => ({
  ...scene,
  pieces: scene.pieces.map((q, i) => ({
    ...q,
    slot: list[i][0],
    side: list[i][1],
  })),
});

/** Jeu de pose entre deux volumes : le joint des barres, comme entre la semelle et les modules du Web. */
const JOINT = 0.083;

/** Module composite posé sur la semelle : son dessous visible est à `y0` + joint, centré en x. */
const grounded = (
  slot: number,
  side: 0 | 1,
  x: number,
  parts: PartIn[],
  y0: number = TOP,
  extra: Partial<PieceSpec> = {}
): PieceSpec => {
  const c = composite(slot, side, [x, 0, Z], parts, extra);
  return { ...c, seat: [c.seat[0], y0 + JOINT + c.size[1] / 2, c.seat[2]] };
};
/** Dessus visible d'une pièce. */
const topOf = (q: PieceSpec): number => q.seat[1] + q.size[1] / 2;
/** Poutre de liaison posée sur une rangée de modules. */
const beam = (
  slot: number,
  w: number,
  h: number,
  mods: PieceSpec[]
): PieceSpec =>
  piece(
    slot,
    0,
    'a',
    [w, h, 0.9],
    [0, Math.max(...mods.map(topOf)) + JOINT + (h - 1 / 6) / 2, Z]
  );

// ------------------------------------------------------------------ Full-stack
/** Données (réseau de cubes), API (portique), interface (écran à barres), puis poutre de liaison. */
const dataBlock: PartIn[] = [];
for (const sx of [-1, 1])
  for (const sy of [-1, 1])
    for (const sz of [-1, 1])
      dataBlock.push(
        p('core', [0.95, 0.95, 0.95], [sx * 0.52, sy * 0.52, sz * 0.52], {
          tone: (sx + sy + sz + 3) % 4 === 0 ? 2 : sx * sy * sz > 0 ? 3 : 1,
        })
      );
const apiGate: PartIn[] = [
  p('g', [0.5, 2.3, 0.6], [-0.85, 0, 0]),
  p('g', [0.5, 2.3, 0.6], [0.85, 0, 0]),
  p('o', [2.2, 0.55, 0.7], [0, 0.88, 0], { flow: 0.1 }),
  p('o', [1.2, 0.3, 0.5], [0, -0.2, 0], { flow: 0.4 }),
];
const uiScreen: PartIn[] = [
  p('g', [2.1, 2.3, 0.3], [0, 0, -0.25]),
  p('o', [1.6, 0.4, 0.3], [0, 0.7, 0.05], { flow: 0.2 }),
  p('o', [1.0, 0.4, 0.3], [-0.3, 0.1, 0.05], { flow: 0.5 }),
  p('o', [1.3, 0.4, 0.3], [-0.15, -0.5, 0.05], { flow: 0.8 }),
];
const fsMods = [
  grounded(13, 0, -3.1, dataBlock),
  grounded(16, 1, 0, apiGate),
  grounded(12, 1, 3.1, uiScreen),
];
export const FULLSTACK: SceneSpec = assigned(
  {
    id: 'fullstack',
    view: { yaw: 0.3, pitch: 0.18 },
    ...COMMON,
    duration: 12000,
    pieces: [base(15), ...fsMods, beam(14, 7.8, 0.4, fsMods)],
  },
  [
    [15, 1],
    [13, 0],
    [16, 1],
    [14, 1],
    [17, 0],
  ]
);

// ------------------------------------------------------------------ 3D
/** Trois sous-ensembles espacés (grille de cubes, repère d'axes, grille tournée) puis cadre de vue. */
const lattice = (n: number, tone: number): PartIn[] => {
  const out: PartIn[] = [];
  const pitch = 0.76;
  for (let i = 0; i < n; i += 1)
    for (let j = 0; j < n; j += 1)
      for (let k = 0; k < n; k += 1)
        out.push(
          p(
            'core',
            [0.66, 0.66, 0.66],
            [
              (i - (n - 1) / 2) * pitch,
              (j - (n - 1) / 2) * pitch,
              (k - (n - 1) / 2) * pitch,
            ],
            { tone: (i + j + k + tone) & 3 }
          )
        );
  return out;
};
const axes: PartIn[] = [
  p('o', [0.75, 0.75, 0.75], [0, 0, 0]),
  p('o', [1.8, 0.34, 0.34], [0.95, 0, 0], { flow: 0.1 }),
  p('core', [0.5, 0.5, 0.5], [2.0, 0, 0], { tone: 2 }),
  p('a', [0.34, 1.8, 0.34], [0, 0.95, 0], { flow: 0.4 }),
  p('core', [0.5, 0.5, 0.5], [0, 2.0, 0], { tone: 1 }),
  p('o', [0.34, 0.34, 1.8], [0, 0, 0.95], { flow: 0.7 }),
  p('core', [0.5, 0.5, 0.5], [0, 0, 2.0], { tone: 3 }),
];
const xpMods = [
  grounded(13, 0, -3.65, lattice(3, 0)),
  grounded(16, 1, 0, axes),
  grounded(12, 1, 3.65, lattice(3, 2), TOP, { tilt: [0, Math.PI / 4, 0] }),
];
export const EXPERIENCE: SceneSpec = assigned(
  {
    id: 'experience',
    view: { yaw: 0.5, pitch: 0.22 },
    ...COMMON,
    duration: 12000,
    pieces: [base(15), ...xpMods, beam(14, 8.6, 0.35, xpMods)],
  },
  [
    [15, 1],
    [13, 0],
    [16, 1],
    [12, 1],
    [14, 0],
  ]
);

// ------------------------------------------------------------------ Backend
/** Deux armoires de serveurs, un convoyeur entre elles, trois modules de traitement posés dessus. */
const cabinet: PartIn[] = [
  p('g', [1.7, 3.6, 1.5], [0, 0, 0]),
  p('o', [1.3, 0.35, 0.3], [0, 1.2, 0.8], { flow: 0.1 }),
  p('o', [1.3, 0.35, 0.3], [0, 0.4, 0.8], { flow: 0.4 }),
  p('o', [1.3, 0.35, 0.3], [0, -0.4, 0.8], { flow: 0.7 }),
];
const belt: PartIn[] = [
  p('g', [4.4, 0.6, 1.3], [0, 0, 0]),
  p('o', [4.0, 0.5, 0.45], [0, 0.3, 0.5], { flow: 0.2 }),
  p('o', [4.0, 0.5, 0.45], [0, 0.3, -0.5], { flow: 0.6 }),
];
const beltPiece = grounded(16, 1, 0, belt);
/** Hauteur du centre d'un module de 1,0 posé sur le convoyeur. */
const ON_BELT = beltPiece.seat[1] + beltPiece.size[1] / 2 + JOINT + 0.5;
export const BACKEND: SceneSpec = assigned(
  {
    id: 'backend',
    view: { yaw: 0.4, pitch: 0.2 },
    ...COMMON,
    duration: 12000,
    pieces: [
      base(15),
      grounded(13, 0, -3.6, cabinet),
      grounded(12, 1, 3.6, cabinet),
      beltPiece,
      piece(14, 0, 'pod', [1.2, 1.2, 1.2], [-1.25, ON_BELT + 0.1, Z], {
        tone: 1,
      }),
      piece(17, 1, 'pod', [1.2, 1.2, 1.2], [1.25, ON_BELT + 0.1, Z], {
        tone: 1,
      }),
    ],
  },
  [
    [15, 1],
    [13, 0],
    [16, 1],
    [12, 1],
    [17, 1],
    [14, 0],
  ]
);

// ------------------------------------------------------------------ Variantes B (R10)
/**
 * Seconde composition de chaque prestation : « tour et ailes ». Un module central haut est posé
 * le premier entre les deux ailes basses (qui arrivent ensuite par l'extérieur), puis une
 * couronne vient coiffer la tour. Même semelle, mêmes alvéoles de départ que la référence : seuls
 * les sous-ensembles changent.
 */
const crown = (
  slot: number,
  side: 0 | 1,
  tower: PieceSpec,
  parts: PartIn[]
): PieceSpec => grounded(slot, side, 0, parts, topOf(tower) - JOINT);

const towerScene = (
  id: SceneSpec['id'],
  view: { yaw: number; pitch: number },
  tower: PartIn[],
  left: PartIn[],
  right: PartIn[],
  top: PartIn[],
  slots: readonly (readonly [number, 0 | 1])[],
  wingsFirst = false
): SceneSpec => {
  const t = grounded(13, 0, 0, tower);
  const wings = [grounded(13, 0, -3.5, left), grounded(12, 1, 3.5, right)];
  return assigned(
    {
      id,
      view,
      ...COMMON,
      duration: 12000,
      pieces: [
        base(15),
        ...(wingsFirst ? [...wings, t] : [t, ...wings]),
        crown(14, 0, t, top),
      ],
    },
    slots
  );
};

/** Fenêtre de navigateur : barre d'adresse, bandeau, colonnes de texte ; deux cartes en ailes ; curseur en couronne. */
export const WEB_B: SceneSpec = towerScene(
  'web',
  { yaw: -0.25, pitch: 0.18 },
  [
    p('g', [2.4, 4.0, 0.4], [0, 0, -0.25]),
    p('o', [2.4, 0.55, 0.7], [0, 1.75, 0.05], { flow: 0.1 }),
    p('o', [1.9, 0.45, 0.5], [0, 0.9, 0.0], { flow: 0.4 }),
    p('o', [1.9, 0.3, 0.5], [0, 0.2, 0.0]),
    p('o', [1.9, 0.3, 0.5], [0, -0.35, 0.0]),
    p('core', [0.8, 0.8, 0.8], [-0.6, -1.3, 0.1], { tone: 2 }),
    p('core', [0.8, 0.8, 0.8], [0.6, -1.3, 0.1], { tone: 1 }),
  ],
  [
    p('g', [2.1, 2.2, 0.5], [0, 0, -0.2]),
    p('o', [1.6, 0.4, 0.5], [0, 0.6, 0.15], { flow: 0.5 }),
    p('core', [0.9, 0.9, 0.9], [0, -0.45, 0.1], { tone: 3 }),
  ],
  [
    p('g', [2.1, 2.2, 0.5], [0, 0, -0.2]),
    p('o', [1.6, 0.4, 0.5], [0, 0.6, 0.15], { flow: 0.8 }),
    p('core', [0.9, 0.9, 0.9], [0, -0.45, 0.1], { tone: 1 }),
  ],
  [
    p('core', [0.9, 0.9, 0.9], [0, 0.45, 0], { tone: 2 }),
    p('o', [0.4, 1.1, 0.4], [0, 0, 0]),
  ],
  [
    [15, 1],
    [13, 0],
    [16, 1],
    [14, 1],
    [17, 0],
  ]
);

/** Passerelle d'API : trois dalles empilées en tour ; base de données en tambour et interface en écran ; nuage en couronne. */
export const FULLSTACK_B: SceneSpec = towerScene(
  'fullstack',
  { yaw: -0.25, pitch: 0.18 },
  [
    p('g', [2.2, 0.8, 1.6], [0, -1.4, 0], { tone: 1 }),
    p('o', [2.0, 0.8, 1.4], [0, -0.35, 0], { flow: 0.2 }),
    p('g', [2.2, 0.8, 1.6], [0, 0.7, 0]),
    p('o', [2.0, 0.8, 1.4], [0, 1.75, 0], { flow: 0.6 }),
  ],
  [
    p('core', [1.5, 0.55, 1.5], [0, -0.75, 0], { tone: 3 }),
    p('core', [1.5, 0.55, 1.5], [0, -0.1, 0], { tone: 1 }),
    p('core', [1.5, 0.55, 1.5], [0, 0.55, 0], { tone: 3 }),
    p('o', [0.4, 1.9, 0.4], [-0.95, 0, 0.0]),
    p('o', [0.4, 1.9, 0.4], [0.95, 0, 0.0]),
  ],
  [
    p('g', [2.1, 2.3, 0.3], [0, 0, -0.25]),
    p('o', [1.7, 0.45, 0.35], [0, 0.65, 0.05], { flow: 0.3 }),
    p('o', [1.1, 0.45, 0.35], [-0.3, -0.05, 0.05], { flow: 0.6 }),
    p('o', [1.4, 0.45, 0.35], [-0.15, -0.7, 0.05], { flow: 0.9 }),
  ],
  [
    p('core', [1.0, 0.7, 1.0], [-0.55, 0, 0], { tone: 1 }),
    p('core', [1.2, 0.8, 1.2], [0.4, 0.05, 0], { tone: 2 }),
  ],
  [
    [15, 1],
    [13, 0],
    [16, 1],
    [12, 1],
    [17, 1],
  ],
  true
);

/** Réseau central 3×3×3, repère d'axes et dalle maillée en ailes, cadre filaire en couronne. */
const meshTiles: PartIn[] = [];
for (let i = 0; i < 3; i += 1)
  for (let k = 0; k < 3; k += 1)
    meshTiles.push(
      p('core', [0.62, 0.3, 0.62], [(i - 1) * 0.8, 0, (k - 1) * 0.8], {
        tone: (i + k) & 3,
      })
    );
export const EXPERIENCE_B: SceneSpec = towerScene(
  'experience',
  { yaw: -0.25, pitch: 0.22 },
  lattice(3, 1),
  axes,
  [
    ...meshTiles,
    p('o', [0.35, 1.6, 0.35], [-1.15, 0.9, -1.15]),
    p('o', [0.35, 1.6, 0.35], [1.15, 0.9, 1.15]),
    p('core', [0.8, 0.8, 0.8], [0, 1.7, 0], { tone: 2 }),
  ],
  [
    p('core', [0.8, 0.8, 0.8], [0, 0.3, 0], { tone: 2 }),
    p('o', [1.6, 0.3, 0.3], [0, -0.25, 0], { flow: 0.2 }),
    p('o', [0.3, 0.3, 1.6], [0, -0.25, 0], { flow: 0.6 }),
  ],
  [
    [15, 1],
    [13, 0],
    [16, 1],
    [12, 1],
    [17, 0],
  ],
  true
);

/** Baie de serveurs en tour, file de caisses et tambour de stockage en ailes, routeur en couronne. */
export const BACKEND_B: SceneSpec = towerScene(
  'backend',
  { yaw: -0.25, pitch: 0.2 },
  [
    p('g', [2.2, 4.2, 1.5], [0, 0, 0]),
    p('o', [1.7, 0.35, 0.3], [0, 1.4, 0.8], { flow: 0.1 }),
    p('o', [1.7, 0.35, 0.3], [0, 0.6, 0.8], { flow: 0.4 }),
    p('o', [1.7, 0.35, 0.3], [0, -0.2, 0.8], { flow: 0.7 }),
    p('o', [1.7, 0.35, 0.3], [0, -1.0, 0.8], { flow: 1.0 }),
  ],
  [
    p('pod', [1.1, 1.1, 1.1], [-0.55, -0.6, 0.0]),
    p('pod', [1.1, 1.1, 1.1], [0.55, -0.6, 0.0]),
    p('pod', [1.1, 1.1, 1.1], [0, 0.55, 0.0]),
  ],
  [
    p('g', [1.9, 0.4, 1.9], [0, -0.9, 0]),
    p('g', [1.9, 0.4, 1.9], [0, 0, 0]),
    p('g', [1.9, 0.4, 1.9], [0, 0.9, 0]),
    p('o', [0.45, 2.3, 0.45], [0, 0, 0], { flow: 0.5 }),
  ],
  [
    p('o', [1.8, 0.3, 0.9], [0, 0, 0], { flow: 0.3 }),
    p('core', [0.7, 0.7, 0.7], [-0.6, 0.4, 0], { tone: 2 }),
    p('core', [0.7, 0.7, 0.7], [0.6, 0.4, 0], { tone: 2 }),
  ],
  [
    [15, 1],
    [13, 0],
    [16, 1],
    [12, 1],
    [17, 1],
  ],
  true
);

// ------------------------------------------------------------------ Portrait
const COMPACT_HOME: readonly [V3, V3] = [
  [-7.4, 4.4, 1.4],
  [7.4, 4.4, 1.4],
];
const COMPACT_EXTENT = { w: 13.6, h: 14 };
const narrow = (s: SceneSpec): SceneSpec =>
  shrink(s, COMPACT_K, COMPACT_HOME, COMPACT_EXTENT);
export const FULLSTACK_COMPACT = narrow(FULLSTACK);
export const EXPERIENCE_COMPACT = narrow(EXPERIENCE);
export const BACKEND_COMPACT = narrow(BACKEND);
export const WEB_B_COMPACT = narrow(WEB_B);
export const FULLSTACK_B_COMPACT = narrow(FULLSTACK_B);
export const EXPERIENCE_B_COMPACT = narrow(EXPERIENCE_B);
export const BACKEND_B_COMPACT = narrow(BACKEND_B);
