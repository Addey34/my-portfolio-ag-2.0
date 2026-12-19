import { TECH_SLOTS } from '../stackLayout';
import { gearRadii } from './gear';
import { familyLit, pulse, techSignal } from './signal';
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
 * Concept D — mécanisme d'orchestration (PORT-3D-STACK-003). Un train de roues
 * dentées vu de face : quatre rotors, un par famille, engrènent une couronne
 * centrale, la seule à les coordonner. Chaque rotor est une bague dentée qui
 * tourne autour d'une platine fixe portant ses six technologies ; la couronne
 * enferme, en son centre, la réserve de cubes de l'horloge, qui se mettent en
 * forme pour produire la représentation du produit lu.
 *
 * Lecture : technologies (platines) → coordination (denture) → production
 * (centre de la couronne). Les engrènements sont exacts : mêmes modules,
 * phases calculées, rapports de vitesse Nc / Nr. Rien n'est inventé : la
 * famille d'une technologie et les technologies déclarées par chaque fiche
 * sont les seules relations montrées.
 *
 * Repère (cellules) : x à droite, y vers le haut, z vers la caméra ; les roues
 * regardent la caméra, dans le plan xy.
 */
const MODULE = 0.34;
const N_CORE = 28;
const N_ROTOR = 20;
const CORE = gearRadii(N_CORE, MODULE);
const ROTOR = gearRadii(N_ROTOR, MODULE);
/** Entraxe couronne – rotor, et décalage (x, y) d'un rotor posé en diagonale. */
const DISTANCE = CORE.pitch + ROTOR.pitch;
const A = DISTANCE / Math.SQRT2;
/** Hauteur du centre de la couronne : le bas des rotors est à 3 cellules du sol. */
const CY = 2.4 + A + ROTOR.tip;
const RING_BORE = ROTOR.root - 0.5;
const PLATE_R = RING_BORE - 0.1;
const CORE_BORE = CORE.root - 0.55;

/** Vitesse de la couronne (rad/s) ; les rotors tournent en sens inverse dans le rapport des dents. */
const OMEGA = 0.13;
const RATIO = N_CORE / N_ROTOR;

/** Profondeurs (cellules) : la bague au plan 0, la platine juste derrière, les technologies devant. */
const Z_RING = 0;
const T_RING = 0.7;
const Z_PLATE = -0.1;
const T_PLATE = 0.5;
const PLATE_FRONT = Z_PLATE + T_PLATE / 2;

/** Rotors : famille → sens (+ droite, − gauche ; + haut, − bas) et angle de la ligne des centres. */
const SIDES: ReadonlyArray<{ sx: number; sy: number; phi: number }> = [
  { sx: -1, sy: 1, phi: (3 * Math.PI) / 4 },
  { sx: 1, sy: 1, phi: Math.PI / 4 },
  { sx: -1, sy: -1, phi: (5 * Math.PI) / 4 },
  { sx: 1, sy: -1, phi: (7 * Math.PI) / 4 },
];
const rotorX = (family: number): number => SIDES[family].sx * A;
const rotorY = (family: number): number => CY + SIDES[family].sy * A;

/** Technologies d'une famille, en hexagone autour de l'axe du rotor, du haut dans le sens horaire. */
const HEX_R = 1.55;
const podAngle = (rank: number): number => Math.PI / 2 - (rank * Math.PI) / 3;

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
      size: [1.25, 0.65, 1.15],
      orient: 'front',
      finish,
    };
  if (family === 1)
    return rank % 2 === 0
      ? {
          shape: { k: 'dome', seg: 24 },
          size: [1.2, 0.8, 1.2],
          orient: 'front',
          finish,
        }
      : {
          shape: { k: 'drum', rings: 1, seg: 24 },
          size: [1.2, 0.55, 1.2],
          orient: 'front',
          finish: 'graphite',
        };
  if (family === 2)
    return {
      shape: { k: 'drum', rings: 2, seg: 24 },
      size: [1.1, primary ? 1.45 : 1.3, 1.1],
      orient: 'up',
      finish,
    };
  return {
    shape: { k: 'box', cavity: [0.7, 0.7] },
    size: [1.22, 1.15, 1],
    orient: 'up',
    finish: rank % 2 === 0 ? 'alu' : 'graphite',
  };
}

const parts: PartSpec[] = TECH_SLOTS.map((slot) => {
  const spec = fit(slot.family, slot.index, slot.primary);
  const angle = podAngle(slot.index);
  const depth = spec.orient === 'front' ? spec.size[1] : spec.size[2];
  return {
    ...spec,
    x: rotorX(slot.family) + Math.cos(angle) * HEX_R,
    y: rotorY(slot.family) + Math.sin(angle) * HEX_R,
    z: PLATE_FRONT + depth / 2,
    yaw: 0,
    role: `Composant ${slot.name} · rotor ${slot.family + 1}`,
  };
});

// --------------------------------------------------------------------- décor

type Role =
  | 'noyau'
  | 'fond'
  | 'bague'
  | 'platine'
  | 'bouchon'
  | 'axe'
  | 'axe-noyau'
  | 'pied'
  | 'socle';

interface Extra {
  spec: ExtraSpec;
  role: Role;
  family: number;
}

const gear = (
  teeth: number,
  bore: number,
  tip: number,
  thickness: number
): { shape: ShapeSpec; size: readonly [number, number, number] } => ({
  shape: { k: 'gear', teeth, module: MODULE, bore },
  size: [tip * 2, thickness, tip * 2],
});

const EXTRAS: Extra[] = [];
const addExtra = (
  role: Role,
  family: number,
  spec: Omit<ExtraSpec, 'yaw' | 'orient'> & {
    yaw?: number;
    orient?: ExtraSpec['orient'];
  }
): void => {
  EXTRAS.push({
    role,
    family,
    spec: { yaw: 0, orient: 'front', ...spec },
  });
};

addExtra('noyau', -1, {
  id: 'meca-noyau',
  ...gear(N_CORE, CORE_BORE, CORE.tip, T_RING),
  finish: 'alu',
  x: 0,
  y: CY,
  z: Z_RING,
  // Une dent de la couronne tombe exactement sur chaque ligne des centres (voir l'en-tête).
  yaw: Math.PI / N_CORE,
  role: 'Couronne de coordination',
});
addExtra('fond', -1, {
  id: 'meca-fond',
  shape: { k: 'drum' },
  size: [(CORE_BORE + 0.12) * 2, 0.25, (CORE_BORE + 0.12) * 2],
  finish: 'graphite',
  x: 0,
  y: CY,
  z: -1.5,
  role: 'Fond de la chambre de production',
});
addExtra('axe-noyau', -1, {
  id: 'meca-axe-noyau',
  shape: { k: 'drum' },
  size: [0.8, 3, 0.8],
  finish: 'graphite',
  x: 0,
  y: CY,
  z: -1.85,
  role: 'Axe de la couronne',
});
for (let f = 0; f < 4; f += 1) {
  addExtra('bague', f, {
    id: `meca-bague-${f}`,
    ...gear(N_ROTOR, RING_BORE, ROTOR.tip, T_RING),
    finish: 'alu',
    x: rotorX(f),
    y: rotorY(f),
    z: Z_RING,
    role: `Bague dentée · rotor ${f + 1}`,
  });
  addExtra('platine', f, {
    id: `meca-platine-${f}`,
    shape: { k: 'drum' },
    size: [PLATE_R * 2, T_PLATE, PLATE_R * 2],
    finish: 'graphite',
    x: rotorX(f),
    y: rotorY(f),
    z: Z_PLATE,
    role: `Platine · rotor ${f + 1}`,
  });
  addExtra('bouchon', f, {
    id: `meca-bouchon-${f}`,
    shape: { k: 'drum', seg: 28 },
    size: [1.1, 0.4, 1.1],
    finish: 'alu',
    x: rotorX(f),
    y: rotorY(f),
    z: PLATE_FRONT + 0.2,
    role: `Axe du rotor ${f + 1}`,
  });
  addExtra('axe', f, {
    id: `meca-axe-${f}`,
    shape: { k: 'drum' },
    size: [0.8, 3, 0.8],
    finish: 'graphite',
    x: rotorX(f),
    y: rotorY(f),
    z: -1.85,
    role: `Arbre du rotor ${f + 1}`,
  });
}
for (const side of [-1, 1])
  addExtra('pied', -1, {
    id: `meca-pied-${side < 0 ? 'g' : 'd'}`,
    shape: { k: 'box' },
    size: [1, CY - A - 0.7, 0.8],
    orient: 'up',
    finish: 'graphite',
    x: side * A,
    y: 0.7 + (CY - A - 0.7) / 2,
    z: -2.6,
    role: 'Pied de la maquette',
  });
addExtra('socle', -1, {
  id: 'meca-socle',
  shape: { k: 'box' },
  size: [17.5, 0.7, 6.4],
  orient: 'up',
  finish: 'graphite',
  x: 0,
  y: 0.35,
  z: -1.2,
  role: 'Socle',
});

const extras: ExtraSpec[] = EXTRAS.map((entry) => entry.spec);
const EXTRA_BY_ID = new Map(EXTRAS.map((entry) => [entry.spec.id, entry]));

const offsetOf = (family: number, amount: number): [number, number] => [
  Math.cos(SIDES[family].phi) * amount,
  Math.sin(SIDES[family].phi) * amount,
];

/** Écart radial d'un rotor quand le cabinet déplie la maquette, en cellules. */
const SPREAD = 0.9;
/** Avancée de chaque couche quand elle se déplie (cellules à pleine ouverture). */
const LAYER = {
  noyau: 2.2,
  fond: -2.6,
  bague: 2.2,
  platine: 0.7,
  bouchon: 5,
  axe: -4.4,
  'axe-noyau': -4.4,
  pied: -4.8,
  socle: -2.6,
} as const;

/** Décor : rotation des roues (en phase), écartement par couches, signal de la famille. */
function extra(id: string, s: ConceptState): PartStyle {
  const out: PartStyle = {
    dx: 0,
    dy: 0,
    dz: 0,
    yaw: 0,
    dim: 0,
    glow: 0,
    accent: 0,
  };
  const entry = EXTRA_BY_ID.get(id);
  if (!entry) return out;
  const u = s.amount;
  const angle = s.time * OMEGA;
  if (entry.role === 'noyau') out.yaw = angle;
  else if (entry.role === 'bague') out.yaw = -angle * RATIO;
  out.dz = LAYER[entry.role] * u;
  if (entry.role === 'socle' || entry.role === 'pied') out.dy = -0.8 * u;
  const family = entry.family;
  if (family < 0) return out;
  const [dx, dy] = offsetOf(family, SPREAD * u);
  out.dx = dx;
  out.dy = dy;
  const chosen = s.on > 0.001 && s.selected === family;
  if (chosen) {
    if (entry.role === 'bague') out.dz += 0.7 * s.on;
    if (entry.role === 'platine') out.dz += 0.5 * s.on;
  }
  if (entry.role === 'bague' || entry.role === 'platine') {
    const lit = familyLit(family, s);
    if (chosen) {
      out.accent = 1;
      out.glow = (entry.role === 'bague' ? 0.34 : 0.2) * s.on;
    } else if (s.techOn) {
      if (lit) out.glow = (entry.role === 'bague' ? 0.16 : 0.08) * s.signal;
      else out.dim = 0.5 * s.signal;
    }
  }
  return out;
}

/** Technologies : signal commun, écartement radial autour de l'axe de leur rotor, avancée vers la caméra. */
function part(i: number, s: ConceptState): PartStyle {
  const slot = TECH_SLOTS[i];
  const out = techSignal(i, s);
  const u = s.amount;
  const angle = podAngle(slot.index);
  const [fx, fy] = offsetOf(slot.family, SPREAD * u);
  out.dx = fx + Math.cos(angle) * 0.5 * u;
  out.dy = fy + Math.sin(angle) * 0.5 * u;
  out.dz = u * 5.4;
  if (s.on > 0.001 && slot.family === s.selected) {
    out.dz += 0.9 * s.on;
    if (slot.index === s.component) out.dz += 1.4 * s.on;
  }
  if (s.techOn && s.techOn[i]) out.dz += 0.4 * s.signal;
  return out;
}

// ----------------------------------------------------------- cubes de l'horloge

const PORTS = 24;
const SPARKS = 4;
const STOCK = 75;

interface Spot {
  x: number;
  y: number;
  z: number;
  scale: number;
  tone: number;
  /** Éclat propre à la pièce quand son produit est lu (0 à 1). */
  lit: number;
}

/** Réserve : deux couches de cubes en réseau hexagonal derrière le plan de production. */
const STOCK_Z = [-0.2, -0.95] as const;
const HEX_STEP = 0.62;
const hexPoints = (count: number): Array<[number, number]> => {
  const out: Array<[number, number]> = [];
  for (let q = -5; q <= 5; q += 1)
    for (let r = -5; r <= 5; r += 1) {
      if (Math.abs(q + r) > 5) continue;
      out.push([(q + r / 2) * HEX_STEP, ((r * Math.sqrt(3)) / 2) * HEX_STEP]);
    }
  out.sort(
    (a, b) =>
      Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]) ||
      Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])
  );
  return out.slice(0, count);
};
const HEX = hexPoints(38);
const HOME: Spot[] = Array.from({ length: STOCK }, (_, n) => {
  const layer = n < 37 ? 0 : 1;
  const [x, y] = HEX[n < 37 ? n : n - 37];
  return {
    x,
    y: CY + y,
    z: STOCK_Z[layer],
    scale: 0.55,
    tone: 0,
    lit: 0,
  };
});

/** Plan de production : devant la réserve, à l'intérieur de la couronne. */
const ZP = 0.75;
const spot = (
  x: number,
  y: number,
  scale: number,
  tone: number,
  lit = 1,
  dz = 0
): Spot => ({ x, y: CY + y, z: ZP + dz, scale, tone, lit });

const ORBITS = [
  { r: 1.45, count: 10, speed: 0.5 },
  { r: 2.25, count: 15, speed: 0.32 },
  { r: 3.05, count: 21, speed: 0.2 },
] as const;
const PLANET0 = 1 + ORBITS.reduce((sum, orbit) => sum + orbit.count, 0);

/** Galaxy, vue de face : le soleil, trois orbites de cubes et une planète sur chacune. */
function galaxy(): Spot[] {
  const out: Spot[] = [spot(0, 0, 1.25, 2)];
  for (const orbit of ORBITS)
    for (let k = 0; k < orbit.count; k += 1) {
      const angle = (k / orbit.count) * Math.PI * 2;
      out.push(
        spot(Math.cos(angle) * orbit.r, Math.sin(angle) * orbit.r, 0.42, 0, 0.7)
      );
    }
  for (const orbit of ORBITS) out.push(spot(orbit.r, 0, 0.78, 3, 1, 0.1));
  return out;
}

const ENGINE_STEP = 0.56;
const TILES = 6;
const TILE_R = 2.75;
const LINK_R = 1.95;
const ROOM_R = 1.55;

/** Ludora : un moteur commun (3 × 3), six jeux isolés autour, leurs liaisons et les salons qui tournent. */
function ludora(): Spot[] {
  const out: Spot[] = [];
  for (let a = -1; a <= 1; a += 1)
    for (let b = -1; b <= 1; b += 1)
      out.push(spot(a * ENGINE_STEP, b * ENGINE_STEP, 0.5, 1));
  out.push(spot(0, 0, 0.4, 1, 1, 0.5));
  for (let t = 0; t < TILES; t += 1) {
    const angle = Math.PI / 6 + (t * Math.PI) / 3;
    const cx = Math.cos(angle) * TILE_R;
    const cy = Math.sin(angle) * TILE_R;
    for (let a = 0; a < 2; a += 1)
      for (let b = 0; b < 2; b += 1)
        out.push(spot(cx + (a - 0.5) * 0.56, cy + (b - 0.5) * 0.56, 0.5, 0));
  }
  for (let t = 0; t < TILES; t += 1) {
    const angle = Math.PI / 6 + (t * Math.PI) / 3;
    out.push(spot(Math.cos(angle) * LINK_R, Math.sin(angle) * LINK_R, 0.3, 3));
  }
  for (let k = 0; k < 6; k += 1) out.push(spot(ROOM_R, 0, 0.36, 2, 1, 0.1));
  return out;
}
const ROOM0 = 9 + 1 + TILES * 4 + TILES;

const NOTES = 24;
const LINKS = 16;
const hashed = (n: number): number => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** Positions (x, y) des vingt-quatre notes dans chacune des trois lectures : canvas, Kanban, chronologie. */
const NOTE_VIEWS: Array<Array<[number, number]>> = [
  (() => {
    const cells: Array<[number, number]> = [];
    for (let i = -2; i <= 2; i += 1)
      for (let j = -2; j <= 2; j += 1) {
        if (i === 0 && j === 0) continue;
        cells.push([i * 0.98, j * 0.98]);
      }
    return cells
      .slice(0, NOTES)
      .map(([x, y], n): [number, number] => [
        x + (hashed(n + 1) - 0.5) * 0.36,
        y + (hashed(n + 40) - 0.5) * 0.36,
      ]);
  })(),
  Array.from({ length: NOTES }, (_, n): [number, number] => [
    (Math.floor(n / 8) - 1) * 1.9,
    2.15 - (n % 8) * 0.62,
  ]),
  Array.from({ length: NOTES }, (_, n): [number, number] => [
    ((n % 12) - 5.5) * 0.5,
    n < 12 ? 0.78 : -0.78,
  ]),
];
/** Liens : fils du canvas, en-têtes des colonnes puis axe de la chronologie. */
const LINK_VIEWS: Array<(k: number) => [number, number]> = [
  (k) => {
    const from = NOTE_VIEWS[0][k % NOTES];
    const to = NOTE_VIEWS[0][(k * 5 + 3) % NOTES];
    return [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  },
  (k) => [(k / (LINKS - 1) - 0.5) * 5.6, 2.85],
  (k) => [(k / (LINKS - 1) - 0.5) * 6, 0],
];

function magnotes(): Spot[] {
  const out: Spot[] = [];
  for (let n = 0; n < NOTES; n += 1)
    out.push({ ...spot(0, 0, 0.5, n % 8 === 0 ? 2 : 1), lit: 0.9 });
  for (let k = 0; k < LINKS; k += 1) out.push(spot(0, 0, 0.3, 3, 0.8, -0.1));
  return out;
}

const CONFIGS: readonly Spot[][] = [galaxy(), ludora(), magnotes()];

/** Position animée d'une pièce de production : planètes sur leur orbite, salons autour du moteur, lecture de MagNotes. */
function place(
  product: number,
  n: number,
  data: Spot,
  time: number
): [number, number, number] {
  if (product === 0) {
    if (n >= PLANET0 && n < PLANET0 + ORBITS.length) {
      const orbit = ORBITS[n - PLANET0];
      const angle = time * orbit.speed + (n - PLANET0) * 2.1;
      return [
        Math.cos(angle) * orbit.r,
        CY + Math.sin(angle) * orbit.r,
        data.z,
      ];
    }
  } else if (product === 1) {
    const room = n - ROOM0;
    if (room >= 0 && room < 6) {
      const angle = time * 0.9 + (room / 6) * Math.PI * 2;
      return [Math.cos(angle) * ROOM_R, CY + Math.sin(angle) * ROOM_R, data.z];
    }
  } else {
    // Un même modèle de notes, lu tour à tour en canvas, Kanban et chronologie (3,6 s chacun).
    const cycle = time / 3.6;
    const view = Math.floor(cycle) % 3;
    const next = (view + 1) % 3;
    const mix = Math.min(
      1,
      Math.max(0, (cycle - Math.floor(cycle) - 0.72) / 0.28)
    );
    const k = mix * mix * (3 - 2 * mix);
    const at = (v: number): [number, number] =>
      n < NOTES ? NOTE_VIEWS[v][n] : LINK_VIEWS[v](n - NOTES);
    const a = at(view);
    const b = at(next);
    return [a[0] + (b[0] - a[0]) * k, CY + a[1] + (b[1] - a[1]) * k, data.z];
  }
  return [data.x, data.y, data.z];
}

const smoothstep = (v: number): number => {
  const k = Math.min(1, Math.max(0, v));
  return k * k * (3 - 2 * k);
};

function rig(i: number, s: ConceptState): RigStyle {
  const u = s.amount;
  if (i < PORTS) {
    // Voyant de la technologie, au pied de son composant : allumé quand la fiche du produit la déclare.
    const slot = TECH_SLOTS[i];
    const angle = podAngle(slot.index);
    const used = s.techOn ? s.techOn[i] : false;
    const picked = s.on > 0.001 && slot.family === s.selected;
    let level = used ? s.signal * pulse(i / PORTS, s.time, 0.5) : 0;
    if (picked)
      level = Math.max(level, (slot.index === s.component ? 1 : 0.6) * s.on);
    const [fx, fy] = offsetOf(slot.family, SPREAD * u);
    return {
      x: rotorX(slot.family) + Math.cos(angle) * 0.72 + fx,
      y: rotorY(slot.family) + Math.sin(angle) * 0.72 + fy,
      z: PLATE_FRONT + 0.15 + u * 5.8,
      scale: 0.3,
      tone: 0,
      light: picked ? 0 : level,
      accent: picked ? level : 0,
    };
  }
  if (i < PORTS + SPARKS) {
    // Point d'engrènement : la transmission d'un rotor à la couronne, allumée quand la famille travaille.
    const family = i - PORTS;
    const side = SIDES[family];
    const chosen = s.on > 0.001 && s.selected === family;
    const lit = s.techOn ? familyLit(family, s) : false;
    let level = lit ? s.signal * pulse(family / SPARKS, s.time, 0.5) : 0;
    if (chosen) level = Math.max(level, s.on);
    const [fx, fy] = offsetOf(family, SPREAD * u * 0.5);
    return {
      x: Math.cos(side.phi) * CORE.pitch + fx,
      y: CY + Math.sin(side.phi) * CORE.pitch + fy,
      z: 0.7 + u * 2.4,
      scale: 0.44,
      tone: 0,
      light: chosen ? 0 : level,
      accent: chosen ? level : 0,
    };
  }
  const n = i - PORTS - SPARKS;
  const home = HOME[n];
  let x = home.x;
  let y = home.y;
  let z = home.z;
  let scale = home.scale;
  let tone = 0;
  let light = s.signal > 0.001 ? 0.08 * s.signal : 0;
  const delay = (n / STOCK) * 0.55;
  for (let p = 0; p < CONFIGS.length; p += 1) {
    const weight = s.aux[p] ?? 0;
    if (weight < 0.002 || n >= CONFIGS[p].length) continue;
    const target = CONFIGS[p][n];
    const progress = smoothstep((weight - delay) / 0.45);
    if (progress <= 0) continue;
    const [px, py, pz] = place(p, n, target, s.time);
    const hop = Math.sin(Math.PI * Math.min(1, progress)) * 1.2;
    x += (px - home.x) * progress;
    y += (py - home.y) * progress;
    z += (pz - home.z) * progress + hop;
    scale += (target.scale - home.scale) * progress;
    if (progress > 0.5) tone = target.tone;
    light = Math.max(light, target.lit * 0.6 * progress * s.signal);
  }
  return { x, y, z: z + u * 7.2, scale, tone, light, accent: 0 };
}

export const MECANISME_CONCEPT: StackConcept = {
  id: 'mecanisme',
  parts,
  extras,
  rigCount: PORTS + SPARKS + STOCK,
  box: { halfX: 10.5, halfZ: 4.2, height: CY + A + ROTOR.tip },
  unfold: { w: 7, h: 1.5 },
  view: {
    yaw: 0.34,
    pitch: 0.22,
    stageYaw: -0.5,
    stagePitch: 0.2,
    fit: 0.9,
    widen: 1.04,
  },
  part,
  extra,
  rig,
  auxTargets: (t) => [0, 1, 2].map((p) => (t.product === p ? 1 : 0)),
  auxAngle: [],
  auxSmooth: 420,
  spin: () => 0,
};
