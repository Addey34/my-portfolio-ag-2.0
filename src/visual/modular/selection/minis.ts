import {
  type Fin,
  type Module,
  type Pose,
  SceneBuilder,
  hash,
  lerp,
  type Quat,
  quatAxis,
  quatId,
  quatMul,
  quatSet,
  ramp,
  rotate,
  setBar,
  setBox,
  smooth,
  turn,
} from './kit';

/**
 * PORT-3D-SELECTION-002 — les trois miniatures de Sélection.
 *
 * Chacune est une petite sculpture volumétrique de matière modulaire, fidèle au
 * contenu du projet (`PROJECTS`) sans l'épuiser : le chapitre qui suit garde
 * son effet de découverte. Repère local : sol en y = 0, axe vertical en x = z = 0.
 * Toutes les poses sont des fonctions pures du temps, du focus (0 à 1) et du
 * départ vers Galaxy.
 */
export const MINI_HEIGHT = { galaxy: 7, ludora: 4, magnotes: 7 } as const;

const TAU = Math.PI * 2;
const v3 = { x: 0, y: 0, z: 0 };

/* ------------------------------------------------------------------ */
/* Galaxy — un système navigable : anneaux inclinés autour d'un axe      */
/* ------------------------------------------------------------------ */

interface RingSpec {
  r: number;
  n: number;
  tilt: number;
  yaw: number;
  turn: number;
  /** Orientation visée au départ vers Galaxy : les anneaux se concentrent comme ceux de l'astrolabe. */
  toTilt: number;
  toYaw: number;
}
const RINGS: readonly RingSpec[] = [
  { r: 2.6, n: 16, tilt: 0.16, yaw: 0.0, turn: 0.32, toTilt: 0, toYaw: 0 },
  {
    r: 3.9,
    n: 24,
    tilt: 1.02,
    yaw: 1.1,
    turn: -0.22,
    toTilt: Math.PI / 2,
    toYaw: 0,
  },
  {
    r: 5.2,
    n: 32,
    tilt: -0.64,
    yaw: 2.3,
    turn: 0.16,
    toTilt: Math.PI / 2,
    toYaw: Math.PI / 2,
  },
];
const GALAXY_Y = 3.3;

/** Orientation d'un anneau à l'instant t : précession autour de l'axe vertical, inclinaison variable. */
function ringFrame(
  k: number,
  t: number,
  foc: number,
  leave: number,
  p: Pose
): number {
  const spec = RINGS[k];
  const open = foc * (k === 1 ? -0.26 : 0.2);
  const settle = smooth(leave);
  const tilt = lerp(spec.tilt + open, spec.toTilt, settle);
  const yaw = lerp(
    spec.yaw + t * spec.turn * (1 + foc * 1.6),
    spec.toYaw,
    settle
  );
  quatId(p);
  turn(p, 'y', yaw);
  turn(p, 'x', tilt);
  return spec.r * (1 + foc * 0.14 + settle * 0.22);
}

export function galaxyMini(b: SceneBuilder, m: Module): void {
  // Axe de l'astrolabe, noyau et capuchons : l'âme de la miniature.
  b.cube(
    'a',
    m,
    (p, f) => {
      const L = ramp(f.leave, 0.0, 0.5);
      setBar(p, 0, -0.1, 0, 0, GALAXY_Y * 2 - 0.4, 0, 0.2 + 0.1 * L);
    },
    { tone: 1 }
  );
  for (const y of [0.1, GALAXY_Y * 2 - 0.5])
    b.fixed('a', m, [0, y, 0], [0.8, 0.28, 0.8], { tone: 1 });
  b.cube(
    'o',
    m,
    (p, f, foc) => {
      const s = 1.3 + foc * 0.3 + 0.15 * Math.sin(f.time * 1.6);
      setBox(p, 0, GALAXY_Y, 0, s, s, s);
      quatId(p);
      turn(p, 'y', f.time * 0.7);
      turn(p, 'x', 0.6);
      p.glow = 0.35 + 0.45 * foc;
    },
    { tone: 1 }
  );
  // Anneaux : arcs de cubes allongés dans le sens de la marche.
  RINGS.forEach((spec, k) => {
    for (let i = 0; i < spec.n; i += 1) {
      const fin: Fin = i % 4 === 0 ? 'a' : 'g';
      b.cube(
        fin,
        m,
        (p, f, foc) => {
          const radius = ringFrame(k, f.time, foc, f.leave, p);
          const theta = (TAU * i) / spec.n;
          rotate(p, radius * Math.cos(theta), 0, radius * Math.sin(theta), v3);
          const arc = ((TAU * radius) / spec.n) * 0.9;
          p.px = v3.x;
          p.py = GALAXY_Y + v3.y;
          p.pz = v3.z;
          turn(p, 'y', -(theta + Math.PI / 2));
          p.sx = arc;
          p.sy = fin === 'a' ? 0.56 : 0.42;
          p.sz = fin === 'a' ? 0.56 : 0.42;
          p.glow = fin === 'a' ? 0.08 + 0.2 * foc : 0;
        },
        { tone: 1 }
      );
    }
  });
  // Astres : un sur chaque anneau, plus une lune ; vitesses et profondeurs différentes.
  const bodies: Array<{
    ring: number;
    size: number;
    speed: number;
    phase: number;
    fin: Fin;
  }> = [
    { ring: 0, size: 0.78, speed: 0.9, phase: 0.4, fin: 'o' },
    { ring: 1, size: 0.96, speed: -0.58, phase: 2.2, fin: 'a' },
    { ring: 2, size: 0.62, speed: 0.36, phase: 4.1, fin: 'o' },
  ];
  bodies.forEach((body) => {
    b.cube(
      body.fin,
      m,
      (p, f, foc) => {
        const radius = ringFrame(body.ring, f.time, foc, f.leave, p);
        const theta = body.phase + f.time * body.speed * (1 + foc * 1.2);
        rotate(p, radius * Math.cos(theta), 0, radius * Math.sin(theta), v3);
        const s = body.size * (1 + 0.25 * foc);
        p.px = v3.x;
        p.py = GALAXY_Y + v3.y;
        p.pz = v3.z;
        p.sx = p.sy = p.sz = s;
        p.glow = body.fin === 'o' ? 0.25 + 0.35 * foc : 0.1 * foc;
      },
      { tone: 1 }
    );
  });
  b.cube(
    'a',
    m,
    (p, f, foc) => {
      const radius = ringFrame(2, f.time, foc, f.leave, p);
      const base = 4.1 + f.time * 0.36 * (1 + foc * 1.2);
      const moon = f.time * 2.6;
      // La lune tourne autour de l'astre, dans le plan de l'anneau.
      const mx = radius * Math.cos(base) + 1.05 * Math.cos(moon);
      const mz = radius * Math.sin(base) + 1.05 * Math.sin(moon);
      rotate(p, mx, 0, mz, v3);
      p.px = v3.x;
      p.py = GALAXY_Y + v3.y;
      p.pz = v3.z;
      p.sx = p.sy = p.sz = 0.3;
    },
    { tone: 1 }
  );
}

/* ------------------------------------------------------------------ */
/* Ludora — un plateau, des pièces, des règles                           */
/* ------------------------------------------------------------------ */

const BOARD = 5;
const PITCH = 1.58;
const TILE = 1.44;
const TILE_H = 0.5;

/** Hauteur d'une case : la règle de jeu court sur le plateau comme une vague. */
function tileHeight(i: number, j: number, t: number, foc: number): number {
  const wave = Math.max(
    0,
    Math.sin(TAU * (i * 0.17 + j * 0.23) - t * (1.1 + foc * 1.4))
  );
  return TILE_H + wave * (0.34 + 0.5 * foc);
}
const tileX = (i: number): number => (i - (BOARD - 1) / 2) * PITCH;

/** Parcours cyclique d'une pièce : cases successives, un saut par pas. */
const PATHS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1],
    [2, 2],
    [1, 2],
    [0, 2],
    [0, 1],
  ],
  [
    [4, 4],
    [3, 4],
    [3, 3],
    [2, 3],
    [2, 4],
    [3, 4],
    [4, 3],
    [4, 4],
  ],
  [
    [4, 0],
    [4, 1],
    [3, 1],
    [3, 2],
    [4, 2],
    [4, 3],
    [3, 3],
    [3, 2],
  ],
];
const STEP = 1.3;
const HOP = 0.62;

/** Case d'une pièce et progression du saut courant. */
function pawnAt(
  k: number,
  t: number,
  speed: number
): { x: number; z: number; u: number; i: number; j: number } {
  const path = PATHS[k];
  const clock = t * speed + k * 0.37;
  const n = Math.floor(clock / STEP);
  const u = (clock - n * STEP) / STEP;
  const a = path[((n % path.length) + path.length) % path.length];
  const c = path[(((n + 1) % path.length) + path.length) % path.length];
  const e = smooth(Math.min(1, u / HOP));
  return {
    x: tileX(lerp(a[0], c[0], e)),
    z: tileX(lerp(a[1], c[1], e)),
    u: Math.min(1, u / HOP),
    i: Math.round(lerp(a[0], c[0], e)),
    j: Math.round(lerp(a[1], c[1], e)),
  };
}

/**
 * Dé : roule d'une arête à l'autre, exactement (le centre décrit un quart de cercle autour de l'arête
 * basse). Le parcours est un carré ; l'orientation cumulée revient à l'identique tous les douze pas.
 */
const DIE = 1.3;
const ROLL = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;
const dieQ: Quat = { x: 0, y: 0, z: 0, w: 1 };
const rollQ: Quat = { x: 0, y: 0, z: 0, w: 1 };
function dieState(t: number, speed: number, out: Pose): void {
  const clock = t * speed;
  const total = Math.floor(clock);
  const e = smooth(Math.min(1, (clock - total) / 0.7));
  const steps = ((total % 12) + 12) % 12;
  const half = DIE / 2;
  quatId(dieQ);
  let cx = -half;
  let cz = -half;
  for (let s = 0; s < steps; s += 1) {
    const d = ROLL[s % 4];
    cx += d[0] * DIE;
    cz += d[1] * DIE;
    // Rotation monde de 90° autour de « vertical × direction » ; dieQ ← rotation ⊗ dieQ.
    quatAxis(rollQ, d[1], 0, -d[0], Math.PI / 2);
    quatMul(rollQ, dieQ);
    quatSet(dieQ, rollQ.x, rollQ.y, rollQ.z, rollQ.w);
  }
  const d = ROLL[steps % 4];
  quatAxis(rollQ, d[1], 0, -d[0], (Math.PI / 2) * e);
  rotate(rollQ, -d[0] * half, half, -d[1] * half, v3);
  out.px = cx + d[0] * half + v3.x;
  out.py = v3.y;
  out.pz = cz + d[1] * half + v3.z;
  quatMul(rollQ, dieQ);
  quatSet(out, rollQ.x, rollQ.y, rollQ.z, rollQ.w);
}

export function ludoraMini(b: SceneBuilder, m: Module): void {
  // Case par case : la vague de règles soulève les cases ; l'axe de la scène reste au centre.
  for (let i = 0; i < BOARD; i += 1)
    for (let j = 0; j < BOARD; j += 1) {
      const fin: Fin = (i + j) % 2 === 0 ? 'g' : 'a';
      b.cube(
        fin,
        m,
        (p, f, foc) => {
          const h = tileHeight(i, j, f.time, foc);
          setBox(p, tileX(i), h / 2, tileX(j), TILE, h, TILE);
          p.glow = fin === 'a' ? 0.05 : 0;
        },
        { tone: 2 }
      );
    }
  // Pièces : un socle et une tête, qui sautent de case en case.
  PATHS.forEach((_path, k) => {
    for (const head of [false, true])
      b.cube(
        head ? 'a' : 'o',
        m,
        (p, f, foc) => {
          const pos = pawnAt(k, f.time, 1 + foc * 0.9);
          const base = tileHeight(pos.i, pos.j, f.time, foc);
          const hop = Math.sin(Math.PI * pos.u) * 0.9;
          const size = head ? 0.56 : 0.86;
          const y = base + hop + (head ? 0.86 + size / 2 : 0.43);
          setBox(p, pos.x, y, pos.z, size, head ? size : 0.86, size);
          p.glow = head ? 0.1 : 0.25 + 0.4 * foc;
        },
        { tone: 2 }
      );
  });
  // Dé : roule d'arête en arête, partie après partie.
  b.cube(
    'a',
    m,
    (p, f, foc) => {
      dieState(f.time, 0.75 + foc * 0.7, p);
      const i = Math.min(
        BOARD - 1,
        Math.max(0, Math.round(p.px / PITCH + (BOARD - 1) / 2))
      );
      const j = Math.min(
        BOARD - 1,
        Math.max(0, Math.round(p.pz / PITCH + (BOARD - 1) / 2))
      );
      p.py += tileHeight(i, j, f.time, foc);
      p.sx = p.sy = p.sz = DIE;
      p.glow = 0.12 + 0.3 * foc;
    },
    { tone: 2 }
  );
}

/* ------------------------------------------------------------------ */
/* MagNotes — les mêmes notes, plusieurs lectures                        */
/* ------------------------------------------------------------------ */

const NOTES = 7;
const LAYER_Y = 0.7;
const CANVAS: ReadonlyArray<readonly [number, number]> = [
  [-2.3, -1.2],
  [-0.5, 1.15],
  [1.9, -0.7],
  [2.4, 1.3],
  [-2.5, 1.3],
  [0.2, -1.3],
  [0.9, 0.1],
];
const COLS = [-2.3, 0, 2.3];

function layerHeight(l: number, foc: number): number {
  return LAYER_Y + l * (2.15 + foc * 1.25);
}

/** Position d'une note dans la lecture `l` : 0 canevas libre, 1 colonnes, 2 frise. */
function notePos(
  l: number,
  n: number,
  t: number,
  foc: number,
  out: { x: number; z: number; yaw: number }
): void {
  if (l === 0) {
    const drift = 0.22 * (1 - foc * 0.6);
    out.x = CANVAS[n][0] + Math.sin(t * 0.5 + n * 1.7) * drift;
    out.z = CANVAS[n][1] + Math.cos(t * 0.43 + n * 2.3) * drift;
    out.yaw = (hash(n * 3.1) - 0.5) * 0.7 * (1 - foc * 0.8);
  } else if (l === 1) {
    // Colonnes de Kanban : une carte passe de colonne en colonne.
    const moving = n === 3;
    const shift = moving ? Math.floor(t / 2.6) : 0;
    const e = moving ? smooth((t / 2.6 - Math.floor(t / 2.6)) / 0.35) : 1;
    const col = n % 3;
    const from = COLS[(col + shift) % 3];
    const to = COLS[(col + shift + 1) % 3];
    out.x = moving ? lerp(from, to, Math.min(1, e)) : COLS[col];
    out.z = -1.25 + Math.floor(n / 3) * 1.25;
    out.yaw = 0;
  } else {
    // Frise : des jalons le long d'une ligne, en quinconce.
    out.x = -3.0 + (n * 6.0) / (NOTES - 1);
    out.z = n % 2 === 0 ? -0.35 : 0.35;
    out.yaw = 0;
  }
}

export function magnotesMini(b: SceneBuilder, m: Module): void {
  const pos = { x: 0, z: 0, yaw: 0 };
  // Trois lectures empilées : cadres ajourés, on voit à travers.
  for (let l = 0; l < 3; l += 1) {
    const edges: Array<[number, number, number, number]> = [
      [0, -2.5, 7.3, 0.3],
      [0, 2.5, 7.3, 0.3],
      // Les longerons s'arrêtent aux traverses de 0,6, joint compris.
      [-3.5, 0, 0.3, 4.5],
      [3.5, 0, 0.3, 4.5],
    ];
    for (const [x, z, sx, sz] of edges)
      b.cube(
        'g',
        m,
        (p, _f, foc) => {
          setBox(
            p,
            x,
            layerHeight(l, foc),
            z,
            sx,
            0.34,
            sz + (sz < 1 ? 0.3 : 0)
          );
        },
        { tone: 3 }
      );
  }
  // Montants : la structure commune qui tient les lectures ensemble.
  for (const x of [-3.5, 3.5])
    for (const z of [-2.5, 2.5])
      b.cube(
        'a',
        m,
        (p, _f, foc) => {
          const top = layerHeight(2, foc);
          setBox(p, x, (top + 0.2) / 2 - 0.1, z, 0.18, top + 0.2, 0.18);
        },
        { tone: 3 }
      );
  // Notes : les mêmes sept dans chaque lecture ; l'accent revient sur une note sur trois.
  for (let l = 0; l < 3; l += 1)
    for (let n = 0; n < NOTES; n += 1) {
      const fin: Fin = n % 3 === 0 ? 'o' : 'a';
      b.cube(
        fin,
        m,
        (p, f, foc) => {
          notePos(l, n, f.time, foc, pos);
          const w = l === 2 ? 0.9 : 1.6;
          setBox(
            p,
            pos.x,
            layerHeight(l, foc) + 0.3,
            pos.z,
            w,
            0.34,
            l === 2 ? 0.8 : 1.1
          );
          quatId(p);
          turn(p, 'y', pos.yaw);
          p.glow = fin === 'o' ? 0.2 + 0.4 * foc : 0.04 * foc;
        },
        { tone: 3 }
      );
    }
  // Fils : chaque note relie ses trois lectures ; ils s'éclairent avec la sélection.
  for (let n = 0; n < NOTES; n += 1)
    for (let l = 0; l < 2; l += 1)
      b.cube(
        'a',
        m,
        (p, f, foc) => {
          const a = { x: 0, z: 0, yaw: 0 };
          notePos(l, n, f.time, foc, a);
          notePos(l + 1, n, f.time, foc, pos);
          setBar(
            p,
            a.x,
            layerHeight(l, foc) + 0.3,
            a.z,
            pos.x,
            layerHeight(l + 1, foc) + 0.1,
            pos.z,
            0.1 + 0.06 * foc
          );
          p.glow = 0.02 + 0.45 * foc;
        },
        { tone: 3 }
      );
  // Repère de la frise : une graduation qui avance.
  b.cube(
    'o',
    m,
    (p, f, foc) => {
      const e = (f.time * 0.22) % 1;
      setBox(
        p,
        lerp(-3.2, 3.2, e),
        layerHeight(2, foc) + 0.12,
        1.15,
        0.2,
        0.2,
        0.7
      );
      p.glow = 0.4 + 0.4 * foc;
    },
    { tone: 3 }
  );
}
