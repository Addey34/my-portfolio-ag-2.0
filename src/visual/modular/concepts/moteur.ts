import { TECH_SLOTS } from '../stackLayout';
import { pulse, techSignal } from './signal';
import type {
  ConceptState,
  ExtraSpec,
  ModuleFinish,
  PartSpec,
  PartStyle,
  RigStyle,
  ShapeSpec,
  StackConcept,
} from './types';

/**
 * Concept C — moteur de construction. Un établi : au fond, le râtelier des
 * vingt-quatre technologies (une rangée par famille) ; devant, un plateau où
 * les cubes de l'horloge attendent en palette. Lire un produit prélève des
 * cubes dans la palette et les assemble en une représentation symbolique de
 * ce que le produit fait réellement — système solaire (Galaxy), plateforme de
 * jeux autour d'un moteur commun (Ludora), un même jeu de notes lu en canvas,
 * Kanban puis chronologie (MagNotes). Chaque technologie déclarée par la
 * fiche du produit s'allume au râtelier et alimente le chantier par son
 * repère. Rien n'est simulé : seules les technologies et les parties que la
 * fiche et la page revendiquent sont représentées.
 */
const PITCH_X = 2.3;
const rackX = (rank: number): number => (rank - 2.5) * PITCH_X;
const ROW_Y = [10.2, 8, 5.8, 3.6] as const;
const RACK_Z = -4.5;
const PORT_Z = -3.35;
const BASE = 0.6;
const PLATFORM = { w: 15, d: 9.4, z: 1.4 } as const;
const BACK = { w: 15, h: 12, d: 0.5, z: -5.5 } as const;

function fit(
  family: number,
  rank: number,
  primary: boolean
): {
  shape: ShapeSpec;
  size: readonly [number, number, number];
  orient: PartSpec['orient'];
  finish: ModuleFinish;
} {
  const finish: ModuleFinish = primary || rank % 2 === 0 ? 'alu' : 'graphite';
  if (family === 0)
    return {
      shape: { k: 'chip', pins: 4 },
      size: [1.9, 0.7, 1.7],
      orient: 'front',
      finish,
    };
  if (family === 1)
    return rank % 2 === 0
      ? { shape: { k: 'dome' }, size: [1.7, 1, 1.7], orient: 'front', finish }
      : {
          shape: { k: 'drum', rings: 1 },
          size: [1.6, 0.8, 1.6],
          orient: 'front',
          finish: 'graphite',
        };
  if (family === 2)
    return {
      shape: { k: 'drum', rings: 2 },
      size: [1.5, primary ? 1.9 : 1.5, 1.5],
      orient: 'up',
      finish,
    };
  return {
    shape: { k: 'box', cavity: [0.8, 0.8] },
    size: [1.8, 1.5, 1.2],
    orient: 'up',
    finish: rank % 2 === 0 ? 'alu' : 'graphite',
  };
}

const parts: PartSpec[] = TECH_SLOTS.map((slot) => {
  const spec = fit(slot.family, slot.index, slot.primary);
  const depth = spec.orient === 'front' ? spec.size[1] : spec.size[2];
  const height = spec.orient === 'front' ? spec.size[2] : spec.size[1];
  return {
    ...spec,
    x: rackX(slot.index),
    y: ROW_Y[slot.family] + (height - 1.5) / 2,
    z: RACK_Z + depth / 2,
    yaw: 0,
    role: `Cartouche ${slot.name} · rangée ${slot.family + 1}`,
  };
});

const extras: ExtraSpec[] = [
  {
    id: 'moteur-fond',
    shape: { k: 'box' },
    size: [BACK.w, BACK.h, BACK.d],
    finish: 'graphite',
    x: 0,
    y: BACK.h / 2,
    z: BACK.z,
    orient: 'up',
    yaw: 0,
    role: 'Panneau du râtelier',
  },
  {
    id: 'moteur-plateau',
    shape: { k: 'box' },
    size: [PLATFORM.w, BASE, PLATFORM.d],
    finish: 'graphite',
    x: 0,
    y: BASE / 2,
    z: PLATFORM.z,
    orient: 'up',
    yaw: 0,
    role: "Plateau de l'établi",
  },
  ...ROW_Y.map((y, row): ExtraSpec => ({
    id: `moteur-etagere-${row}`,
    shape: { k: 'box' },
    size: [14, 0.3, 1.9],
    finish: 'alu',
    x: 0,
    y: y - 0.95,
    z: RACK_Z + 0.2,
    orient: 'up',
    yaw: 0,
    role: `Étagère ${row + 1}`,
  })),
];

// ----------------------------------------------------------- cubes de l'horloge

const PORTS = 24;
const BUILDERS = 79;

interface Spot {
  x: number;
  y: number;
  z: number;
  scale: number;
  tone: number;
  /** Éclat propre à la pièce quand son produit est lu (0 à 1). */
  lit: number;
}

/** Palette : quatre colonnes, cinq rangées, quatre niveaux ; les cubes servis par le haut en premier. */
const PALETTE: Spot[] = Array.from({ length: BUILDERS }, (_, i) => {
  const a = i % 4;
  const b = Math.floor(i / 4) % 5;
  const c = Math.floor(i / 20);
  return {
    x: -6.2 + a * 1.05,
    y: BASE + 0.5 + c * 1.05,
    z: -1.2 + b * 1.05,
    scale: 1,
    tone: 0,
    lit: 0,
  };
});

const ZONE = { x: 2.2, z: 1.8 } as const;
const onGround = (scale: number): number => BASE + scale / 2;
const spot = (
  x: number,
  z: number,
  scale: number,
  tone: number,
  lit = 1,
  lift = 0
): Spot => ({
  x: ZONE.x + x,
  y: onGround(scale) + lift,
  z: ZONE.z + z,
  scale,
  tone,
  lit,
});

const ORBITS = [
  { a: 2.1, b: 1.6, count: 13, speed: 0.55 },
  { a: 3.1, b: 2.3, count: 21, speed: 0.34 },
  { a: 4.1, b: 3, count: 30, speed: 0.21 },
] as const;

/** Indice de la première planète : le soleil, puis tous les cubes d'orbite. */
const PLANET0 = 1 + ORBITS.reduce((sum, orbit) => sum + orbit.count, 0);

/** Galaxy : le soleil, trois orbites, une planète par orbite et l'axe du temps (éphémérides). */
function galaxy(): Spot[] {
  const out: Spot[] = [spot(0, 0, 2, 2)];
  for (const orbit of ORBITS)
    for (let k = 0; k < orbit.count; k += 1) {
      const angle = (k / orbit.count) * Math.PI * 2;
      out.push(
        spot(Math.cos(angle) * orbit.a, Math.sin(angle) * orbit.b, 0.5, 0, 0.6)
      );
    }
  for (let k = 0; k < ORBITS.length; k += 1)
    out.push(spot(ORBITS[k].a, 0, 0.95, 3));
  for (let k = 0; k < 6; k += 1)
    out.push(spot(5.4, -2.5 + k * 0.7, 0.45, 1, 0.8));
  return out;
}

/** Ludora : un moteur commun (3 × 3), six jeux isolés, leurs liaisons, les salons et la progression. */
function ludora(): Spot[] {
  const out: Spot[] = [];
  for (let a = -1; a <= 1; a += 1)
    for (let b = -1; b <= 1; b += 1) out.push(spot(a * 1.05, b * 1.05, 1, 1));
  out.push(spot(0, 0, 1, 1, 1, 1.05));
  const rows = [-2.5, 0, 2.5];
  for (const side of [-1, 1])
    for (const row of rows) {
      for (let a = 0; a < 2; a += 1)
        for (let b = 0; b < 2; b += 1)
          out.push(
            spot(side * 4.3 + (a - 0.5) * 0.95, row + (b - 0.5) * 0.95, 0.88, 0)
          );
      for (let k = 1; k <= 2; k += 1)
        out.push(spot(side * (1.9 + k * 0.5), row * (1 - k * 0.2), 0.36, 3, 1));
    }
  for (let k = 0; k < 6; k += 1) out.push(spot(0, 0, 0.5, 2, 1, 2.6));
  for (let k = 0; k < 5; k += 1)
    out.push(spot(0, -3.2, 0.62, 1, 0.9, k * 0.68));
  return out;
}

/** Positions des vingt-quatre notes dans chacune des trois lectures (canvas, Kanban, chronologie). */
const NOTES = 24;
const hashed = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const NOTE_VIEWS: Array<[number, number, number][]> = [
  Array.from({ length: NOTES }, (_, n): [number, number, number] => [
    (hashed(n + 1) - 0.5) * 8.4,
    onGround(0.62) + (n % 3 === 0 ? 0.62 : 0),
    (hashed(n + 40) - 0.5) * 5.4,
  ]),
  Array.from({ length: NOTES }, (_, n): [number, number, number] => {
    const column = Math.floor(n / 8);
    const local = n % 8;
    return [
      (column - 1) * 2.8 + ((local % 2) - 0.5) * 0.7,
      onGround(0.62) + Math.floor(local / 2) * 0.68,
      0.2,
    ];
  }),
  Array.from({ length: NOTES }, (_, n): [number, number, number] => [
    ((n % 12) - 5.5) * 0.74,
    onGround(0.62) + Math.floor(n / 12) * 0.68,
    0.6 + ((n % 12) % 2) * 0.1,
  ]),
];
const LINKS = 16;
/** Liens : fils du canvas, en-têtes des colonnes puis axe de la chronologie. */
const LINK_VIEWS: Array<(k: number) => [number, number, number]> = [
  (k) => {
    const from = NOTE_VIEWS[0][k % NOTES];
    const to = NOTE_VIEWS[0][(k * 5 + 3) % NOTES];
    return [(from[0] + to[0]) / 2, onGround(0.3), (from[2] + to[2]) / 2];
  },
  (k) => [(k / (LINKS - 1) - 0.5) * 8.6, onGround(0.3) + 0.2, -1.5],
  (k) => [(k / (LINKS - 1) - 0.5) * 9.2, onGround(0.3), -0.5],
];

function magnotes(): Spot[] {
  const out: Spot[] = [];
  for (let n = 0; n < NOTES; n += 1)
    out.push({ ...spot(0, 0, 0.62, n % 8 === 0 ? 2 : 1), lit: 0.9 });
  for (let k = 0; k < LINKS; k += 1) out.push(spot(0, 0, 0.3, 3, 0.8));
  return out;
}

const CONFIGS: readonly Spot[][] = [galaxy(), ludora(), magnotes()];

/** Position animée d'une pièce : planètes sur leur orbite, salons autour du moteur, lecture de MagNotes. */
function place(
  product: number,
  n: number,
  spotData: Spot,
  time: number
): [number, number, number] {
  if (product === 0) {
    if (n >= PLANET0 && n < PLANET0 + ORBITS.length) {
      const orbit = ORBITS[n - PLANET0];
      const angle = time * orbit.speed + (n - PLANET0) * 2.1;
      return [
        ZONE.x + Math.cos(angle) * orbit.a,
        spotData.y,
        ZONE.z + Math.sin(angle) * orbit.b,
      ];
    }
  } else if (product === 1) {
    const room = n - (10 + 36);
    if (room >= 0 && room < 6) {
      const angle = time * 0.9 + (room / 6) * Math.PI * 2;
      return [
        ZONE.x + Math.cos(angle) * 1.45,
        spotData.y,
        ZONE.z + Math.sin(angle) * 1.45,
      ];
    }
  } else {
    // Un même modèle de notes, lu tour à tour en canvas, Kanban et chronologie (3,6 s chacun).
    const period = 3.6;
    const cycle = time / period;
    const view = Math.floor(cycle) % 3;
    const next = (view + 1) % 3;
    const mix = Math.min(
      1,
      Math.max(0, (cycle - Math.floor(cycle) - 0.72) / 0.28)
    );
    const k = mix * mix * (3 - 2 * mix);
    const at = (v: number): [number, number, number] =>
      n < NOTES ? NOTE_VIEWS[v][n] : LINK_VIEWS[v](n - NOTES);
    const a = at(view);
    const b = at(next);
    return [
      ZONE.x + a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k,
      ZONE.z + a[2] + (b[2] - a[2]) * k,
    ];
  }
  return [spotData.x, spotData.y, spotData.z];
}

const smoothstep = (v: number): number => {
  const k = Math.min(1, Math.max(0, v));
  return k * k * (3 - 2 * k);
};

function part(i: number, s: ConceptState): PartStyle {
  const slot = TECH_SLOTS[i];
  const out = techSignal(i, s);
  const u = s.amount;
  // Déplier : le râtelier s'ouvre, les cartouches se détachent du fond et les rangées s'écartent.
  out.dz = u * 1.7;
  out.dy = (1.5 - slot.family) * u * 1.1;
  out.dx = (slot.index - 2.5) * u * 0.45;
  if (s.on > 0.001 && slot.family === s.selected) {
    out.dz += 0.7 * s.on;
    if (slot.index === s.component) out.dz += 1.5 * s.on;
  }
  if (s.techOn && s.techOn[i]) out.dz += 0.45 * s.signal;
  return out;
}

function rig(i: number, s: ConceptState): RigStyle {
  if (i < PORTS) {
    // Repère d'alimentation : sous chaque cartouche, allumé quand la fiche du produit déclare la technologie.
    const slot = TECH_SLOTS[i];
    const used = s.techOn ? s.techOn[i] : false;
    const picked = s.on > 0.001 && slot.family === s.selected;
    let level = used ? s.signal * pulse(i / PORTS, s.time, 0.5) : 0;
    if (picked)
      level = Math.max(level, (slot.index === s.component ? 1 : 0.6) * s.on);
    return {
      x: rackX(slot.index) + (1.5 - slot.family) * 0 + 0,
      y: ROW_Y[slot.family] - 0.55 + (1.5 - slot.family) * s.amount * 1.1,
      z: PORT_Z + s.amount * 1.7,
      scale: 0.4,
      tone: 0,
      light: picked ? 0 : level,
      accent: picked ? level : 0,
    };
  }
  const n = i - PORTS;
  // Rang d'assemblage : les cubes du haut de la palette partent les premiers.
  const rank = BUILDERS - 1 - n;
  const home = PALETTE[n];
  let x = home.x;
  let y = home.y;
  let z = home.z;
  let scale = home.scale;
  let tone = 0;
  let light = s.signal > 0.001 ? 0.08 * s.signal : 0;
  const delay = (rank / BUILDERS) * 0.55;
  for (let p = 0; p < CONFIGS.length; p += 1) {
    const weight = s.aux[p] ?? 0;
    if (weight < 0.002 || rank >= CONFIGS[p].length) continue;
    const target = CONFIGS[p][rank];
    const progress = smoothstep((weight - delay) / 0.45);
    if (progress <= 0) continue;
    const [px, py, pz] = place(p, rank, target, s.time);
    const hop = Math.sin(Math.PI * Math.min(1, progress)) * 2.1;
    x += (px - home.x) * progress;
    y += (py - home.y) * progress + hop;
    z += (pz - home.z) * progress;
    scale += (target.scale - home.scale) * progress;
    if (progress > 0.5) tone = target.tone;
    light = Math.max(light, target.lit * 0.6 * progress * s.signal);
  }
  return { x, y, z, scale, tone, light, accent: 0 };
}

export const MOTEUR_CONCEPT: StackConcept = {
  id: 'moteur',
  parts,
  extras,
  rigCount: PORTS + BUILDERS,
  box: { halfX: PLATFORM.w / 2, halfZ: 6.2, height: 12 },
  unfold: { w: 3, h: 3 },
  view: {
    yaw: 0.26,
    pitch: 0.34,
    stageYaw: -0.22,
    stagePitch: 0.46,
    fit: 0.84,
    widen: 1.42,
  },
  part,
  rig,
  auxTargets: (t) => [0, 1, 2].map((p) => (t.product === p ? 1 : 0)),
  auxAngle: [],
  auxSmooth: 420,
  spin: () => 0,
};
