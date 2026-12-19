import { Quaternion, Vector3 } from 'three';
import { TECH_SLOTS, type TechSlot } from '../stackLayout';
import { familyLit, pulse, techSignal } from './signal';
import type {
  ConceptState,
  ExtraSpec,
  PartSpec,
  PartStyle,
  RigStyle,
  StackConcept,
} from './types';

/**
 * Concept E — mécanisme modulaire (PORT-3D-STACK-003-R1). Une sculpture
 * mécanique autonome, faite des mêmes cubes que le Hero et l'horloge : quatre
 * couronnes de cubes, une par famille, emboîtées comme les cardans d'un
 * gyroscope et portant chacune leurs six technologies ; au centre, un noyau de
 * cubes de l'horloge dont les couches se tordent. Aucun socle, aucun pied.
 *
 * Mécanique : chaque couronne pivote sur la précédente autour d'un diamètre
 * (deux axes de cubes), perpendiculairement à elle ; la dernière tient le
 * noyau par le même dispositif. Les rotations sont synchronisées sur une base
 * commune (rapports 1 : −2 : 3) : toutes les 31 secondes, les cinq pièces se
 * retrouvent dans l'alignement de référence. Comme les couronnes sont des
 * coquilles de rayons différents, elles ne se heurtent jamais, quelle que soit
 * la rotation.
 *
 * Lecture : technologies (couronnes) → coordination (cardans) → production
 * (noyau, dont les cubes se mettent en forme pour le produit lu).
 *
 * Repère (cellules) : x à droite, y vers le haut, z vers la caméra. Au repos,
 * la couronne extérieure regarde la caméra, la suivante est à plat, la
 * troisième est de profil et la dernière regarde de nouveau la caméra.
 */
/** Rayons des chaînes de cubes, de la famille 0 (extérieure) à la famille 3 (intérieure). */
const RADII = [8.1, 6.5, 4.9, 3.3] as const;
const CUBE = 0.8;
const POD = 1.25;
/** Centre de la sculpture : elle flotte au-dessus du sol, ombre portée dessous. */
const CY = RADII[0] + 1.7;
/** Nombre de cubes de chaque chaîne (pair : les axes tombent sur des cubes). */
const CHAIN = RADII.map((r) => 2 * Math.round((Math.PI * r) / 0.96));
/** Emplacements des six technologies dans une couronne (degrés), hors des axes à 0, 90, 180 et 270. */
const POD_ANGLES = [28, 62, 135, 208, 242, 315] as const;
const KNUCKLES = [90, 270] as const;
const PINS = [0, 180] as const;

/** Pas du noyau (4 × 4 × 4 cubes) et échelle de ses cubes ; hauteur de la face portant l'axe. */
const PITCH = 0.78;
const CORE_SCALE = 0.72;
const CORE_TOP = PITCH * 1.5 + CORE_SCALE / 2;

/** Axes : de la bordure intérieure d'une chaîne à l'extérieur de l'articulation de la suivante. */
const pinFrom = (c: number): number => RADII[c] - CUBE / 2 + 0.06;
const pinTo = (c: number): number =>
  c < 3 ? RADII[c + 1] + 0.5 - 0.06 : CORE_TOP - 0.06;

/** Base de la synchronisation (rad/s) et rapports des quatre pivots : couronne 0 en balancier, puis 1, −2 et 3. */
const BASE = 0.2;
const RATES = [0, 1, -2, 3] as const;
const SWAY = 0.5;
/** Durée d'un cycle de torsion du noyau : un tiers de la période commune. */
const TWIST_CYCLE = (Math.PI * 2) / BASE / 3;

/** Déploiement : chaque couronne regarde la caméra et glisse sur sa profondeur, le noyau passe devant. */
const Z_OFF = [-6, -3.6, -1.2, 1.2] as const;
const CORE_Z = 4.2;

const rad = (deg: number): number => (deg * Math.PI) / 180;
const smooth = (v: number): number => {
  const k = Math.min(1, Math.max(0, v));
  return k * k * (3 - 2 * k);
};

// -------------------------------------------------------------------- cinématique

const AXIS_Y = new Vector3(0, 1, 0);
const AXIS_Z = new Vector3(0, 0, 1);
const IDENTITY = new Quaternion();
/** Permutation cyclique : la couronne fille a pour axes (z, x, y) du parent, donc un plan perpendiculaire et un axe de pivot partagé. */
const CYCLE = new Quaternion().setFromAxisAngle(
  new Vector3(1, 1, 1).normalize(),
  (-2 * Math.PI) / 3
);
const chain: Quaternion[] = RADII.map(() => new Quaternion());
const hinge = new Quaternion();
const flatQ: Quaternion[] = RADII.map(() => new Quaternion());
const coreQ = new Quaternion();
let solvedTime = Number.NaN;
let solvedAmount = Number.NaN;
let solvedOn = Number.NaN;
/** Décalage (x, y) à ajouter par cellule de profondeur pour que le plan reste centré à l'écran malgré la rotation de la scène. */
let parallaxX = 0;
let parallaxY = 0;
/** Part de la parallaxe conservée pour les couronnes : un peu de profondeur, sans décentrer. */
const RING_PARALLAX = 0.75;
/** Poses de la caméra : de la page (lacet, tangage) au cabinet, comme `view` plus bas. */
const PAGE_VIEW = [0.34, 0.22] as const;
const STAGE_VIEW = [-0.5, 0.2] as const;

/**
 * Orientation de chaque couronne et du noyau à l'instant et au déploiement
 * donnés. Mémorisée : tous les appels d'une même image partagent le résultat.
 */
function solve(time: number, amount: number, on: number): void {
  if (time === solvedTime && amount === solvedAmount && on === solvedOn) return;
  solvedTime = time;
  solvedAmount = amount;
  solvedOn = on;
  const pose = smooth(on);
  const yaw = PAGE_VIEW[0] + (STAGE_VIEW[0] - PAGE_VIEW[0]) * pose;
  const pitch = PAGE_VIEW[1] + (STAGE_VIEW[1] - PAGE_VIEW[1]) * pose;
  parallaxX = -Math.tan(yaw);
  parallaxY = Math.tan(pitch) / Math.cos(yaw);
  chain[0].setFromAxisAngle(AXIS_Y, SWAY * Math.sin(BASE * time));
  for (let c = 1; c < RADII.length; c += 1) {
    hinge.setFromAxisAngle(AXIS_Y, RATES[c] * BASE * time);
    chain[c]
      .copy(chain[c - 1])
      .multiply(CYCLE)
      .multiply(hinge);
  }
  coreQ.copy(chain[3]).multiply(CYCLE);
  // Déployé, tout regarde la caméra : la chaîne se redresse par le chemin le plus court.
  const open = smooth(amount);
  for (let c = 0; c < RADII.length; c += 1)
    flatQ[c].copy(chain[c]).slerp(IDENTITY, open);
  coreQ.slerp(IDENTITY, open);
}

/**
 * Ouverture de la sculpture : le déploiement du cabinet, ou la lecture d'un
 * produit, qui redresse les couronnes face à la caméra pour montrer la production.
 */
function openness(s: ConceptState): number {
  let weight = 0;
  for (let p = 0; p < 3; p += 1) weight = Math.max(weight, s.aux[p] ?? 0);
  return Math.max(s.amount, 0.9 * weight);
}

const zOffset = (c: number, amount: number): number =>
  Z_OFF[c] * smooth(amount);

const turnOf = (q: Quaternion): [number, number, number, number] => [
  q.x,
  q.y,
  q.z,
  q.w,
];

const scratch = new Vector3();
const scratchQ = new Quaternion();

/** Position locale (dans le repère de la couronne) d'un module, avec ses avancées de sélection. */
function podLocal(slot: TechSlot, s: ConceptState, out: Vector3): void {
  const angle = rad(POD_ANGLES[slot.index]);
  let radial = 0;
  let normal = 0;
  if (s.on > 0.001 && slot.family === s.selected) {
    radial += 0.2 * s.on;
    normal += 0.35 * s.on;
    if (slot.index === s.component) {
      radial += 0.5 * s.on;
      normal += 0.75 * s.on;
    }
  }
  if (s.techOn && s.techOn[TECH_SLOTS.indexOf(slot)]) normal += 0.3 * s.signal;
  const r = RADII[slot.family] + radial;
  out.set(Math.cos(angle) * r, Math.sin(angle) * r, normal);
}

/** Position monde (concept) d'un point local d'une couronne déjà résolue. */
function ringWorld(
  c: number,
  local: Vector3,
  amount: number,
  out: Vector3
): Vector3 {
  out.copy(local).applyQuaternion(flatQ[c]);
  const depth = zOffset(c, amount);
  out.x += depth * parallaxX * RING_PARALLAX;
  out.y += CY + depth * parallaxY * RING_PARALLAX;
  out.z += depth;
  return out;
}

// ------------------------------------------------------------------ technologies

const REST = new Vector3();
const restState: ConceptState = {
  on: 0,
  signal: 0,
  amount: 0,
  selected: 0,
  component: -1,
  product: -1,
  family: null,
  techOn: null,
  aux: [],
  compact: false,
  time: 0,
};
solve(0, 0, 0);
const REST_POS: Array<[number, number, number]> = TECH_SLOTS.map((slot) => {
  podLocal(slot, restState, scratch);
  ringWorld(slot.family, scratch, 0, REST);
  return [REST.x, REST.y, REST.z];
});

const parts: PartSpec[] = TECH_SLOTS.map((slot, i) => {
  const primary = slot.primary;
  const cavity: readonly [number, number] | undefined = primary
    ? [0.6, 0.6]
    : slot.index % 2 === 0
      ? [0.36, 0.36]
      : undefined;
  return {
    shape: { k: 'box', cavity },
    size: [POD, POD, POD],
    finish: primary || slot.index % 2 === 0 ? 'alu' : 'graphite',
    x: REST_POS[i][0],
    y: REST_POS[i][1],
    z: REST_POS[i][2],
    orient: 'up',
    yaw: 0,
    role: `Composant ${slot.name} · couronne ${slot.family + 1}`,
  };
});

/** Technologies : signal commun, position et orientation portées par leur couronne. */
function part(i: number, s: ConceptState): PartStyle {
  const slot = TECH_SLOTS[i];
  const out = techSignal(i, s);
  const open = openness(s);
  solve(s.time, open, s.on);
  podLocal(slot, s, scratch);
  ringWorld(slot.family, scratch, open, REST);
  out.dx = REST.x - REST_POS[i][0];
  out.dy = REST.y - REST_POS[i][1];
  out.dz = REST.z - REST_POS[i][2];
  scratchQ.setFromAxisAngle(AXIS_Z, rad(POD_ANGLES[slot.index]));
  out.turn = turnOf(scratchQ.premultiply(flatQ[slot.family]));
  return out;
}

// ------------------------------------------------------------------------ décor

interface Ring {
  c: number;
  layer: 'body' | 'teeth' | 'joint';
}

const LAYER_NAME = { body: 'chaine', teeth: 'dents', joint: 'pivot' } as const;
const LAYER_FINISH = {
  body: 'graphite',
  teeth: 'alu',
  joint: 'accent',
} as const;
const LAYER_ROLE = {
  body: 'Chaîne de cubes',
  teeth: 'Dents',
  joint: 'Articulation',
} as const;
const RING_OF = new Map<string, Ring>();
const extras: ExtraSpec[] = [];
for (let c = 0; c < RADII.length; c += 1)
  for (const layer of ['body', 'teeth', 'joint'] as const) {
    // La couronne extérieure ne tourne sur rien : elle n'a pas d'articulation.
    if (layer === 'joint' && c === 0) continue;
    const id = `modu-${LAYER_NAME[layer]}-${c}`;
    RING_OF.set(id, { c, layer });
    extras.push({
      id,
      shape: {
        k: 'ring',
        layer,
        r: RADII[c],
        n: CHAIN[c],
        cube: CUBE,
        pods: POD_ANGLES,
        knuckles: c > 0 ? KNUCKLES : [],
        pins: PINS,
        pinFrom: pinFrom(c),
        pinTo: pinTo(c),
      },
      size: [RADII[c] * 2 + 2, RADII[c] * 2 + 2, 1.2],
      finish: LAYER_FINISH[layer],
      x: 0,
      y: CY,
      z: 0,
      orient: 'up',
      yaw: 0,
      role: `${LAYER_ROLE[layer]} · couronne ${c + 1}`,
    });
  }

/** Décor : orientation et profondeur des couronnes, signal de la famille. */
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
  const ring = RING_OF.get(id);
  if (!ring) return out;
  const open = openness(s);
  solve(s.time, open, s.on);
  const { c } = ring;
  out.turn = turnOf(flatQ[c]);
  const chosen = s.on > 0.001 && s.selected === c;
  const depth = zOffset(c, open);
  out.dx = depth * parallaxX * RING_PARALLAX;
  out.dy = depth * parallaxY * RING_PARALLAX;
  out.dz = depth + (chosen ? 0.7 * s.on : 0);
  const teeth = ring.layer === 'teeth';
  // Les articulations gardent leur accent : elles sont déjà la couleur de la coordination.
  if (ring.layer === 'joint') return out;
  if (chosen) {
    out.accent = 1;
    out.glow = (teeth ? 0.34 : 0.16) * s.on;
  } else if (s.techOn) {
    if (familyLit(c, s)) out.glow = (teeth ? 0.16 : 0.06) * s.signal;
    else out.dim = 0.5 * s.signal;
  }
  return out;
}

// --------------------------------------------------------- cubes de l'horloge

const PORTS = 24;
const HINGES = 8;
const CORE = 64;
/** Indice du premier cube du noyau parmi les cubes de l'horloge (les 32 premiers sont des voyants). */
export const CORE_FIRST = PORTS + HINGES;
export const CORE_COUNT = CORE;

interface Lattice {
  ix: number;
  iy: number;
  iz: number;
  x: number;
  y: number;
  z: number;
}
/** Le noyau : 4 × 4 × 4 cubes, du centre vers l'extérieur (les premiers deviennent le cœur de chaque produit). */
const LATTICE: Lattice[] = (() => {
  const out: Lattice[] = [];
  for (let ix = 0; ix < 4; ix += 1)
    for (let iy = 0; iy < 4; iy += 1)
      for (let iz = 0; iz < 4; iz += 1)
        out.push({
          ix,
          iy,
          iz,
          x: (ix - 1.5) * PITCH,
          y: (iy - 1.5) * PITCH,
          z: (iz - 1.5) * PITCH,
        });
  return out.sort(
    (a, b) =>
      Math.hypot(a.x, a.y, a.z) - Math.hypot(b.x, b.y, b.z) ||
      a.iy - b.iy ||
      a.ix - b.ix ||
      a.iz - b.iz
  );
})();

/** Torsion d'une couche du noyau (rad) : un aller-retour de 90° en cascade, couches voisines en sens contraires. */
function twist(layer: number, time: number): number {
  const phase = (time / TWIST_CYCLE) % 1;
  const k = (phase - layer * 0.06) / 0.55;
  if (k <= 0 || k >= 1) return 0;
  const bump = Math.sin(Math.PI * k) ** 2;
  return (layer % 2 === 0 ? 1 : -1) * (Math.PI / 2) * bump;
}

/** Pièce de production, dans le plan de lecture (x, y relatifs au centre, z au-devant du centre). */
interface Spot {
  x: number;
  y: number;
  z: number;
  scale: number;
  tone: number;
  lit: number;
}

/** Échelle des représentations : elles tiennent dans la couronne intérieure. */
const PS = 0.76;
const spot = (
  x: number,
  y: number,
  scale: number,
  tone: number,
  lit = 1,
  dz = 0
): Spot => ({ x, y, z: 0.3 + dz, scale, tone, lit });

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
  for (const orbit of ORBITS) out.push(spot(orbit.r, 0, 0.7, 3, 1, 0.1));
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
  (k) => [(k / (LINKS - 1) - 0.5) * 4.4, 2.4],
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

/** Position animée (relative au centre) d'une pièce de production : planètes, salons, lecture de MagNotes. */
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
      return [Math.cos(angle) * orbit.r, Math.sin(angle) * orbit.r, data.z];
    }
  } else if (product === 1) {
    const room = n - ROOM0;
    if (room >= 0 && room < 6) {
      const angle = time * 0.9 + (room / 6) * Math.PI * 2;
      return [Math.cos(angle) * ROOM_R, Math.sin(angle) * ROOM_R, data.z];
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
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, data.z];
  }
  return [data.x, data.y, data.z];
}

const home = new Vector3();
const homeQ = new Quaternion();

function rig(i: number, s: ConceptState): RigStyle {
  const u = openness(s);
  solve(s.time, u, s.on);
  if (i < PORTS) {
    // Voyant de la technologie, sur la face du module : allumé quand la fiche du produit la déclare.
    const slot = TECH_SLOTS[i];
    const used = s.techOn ? s.techOn[i] : false;
    const picked = s.on > 0.001 && slot.family === s.selected;
    let level = used ? s.signal * pulse(i / PORTS, s.time, 0.5) : 0;
    if (picked)
      level = Math.max(level, (slot.index === s.component ? 1 : 0.6) * s.on);
    podLocal(slot, s, scratch);
    scratch.z += POD / 2 + 0.16;
    ringWorld(slot.family, scratch, u, home);
    return {
      turn: turnOf(flatQ[slot.family]),
      x: home.x,
      y: home.y,
      z: home.z,
      scale: 0.3,
      tone: 0,
      light: picked ? 0 : level,
      accent: picked ? level : 0,
    };
  }
  if (i < PORTS + HINGES) {
    // Articulation : la transmission d'une couronne à la suivante (la dernière, au noyau), allumée quand la famille travaille.
    const h = i - PORTS;
    const c = h >> 1;
    const side = h % 2 === 0 ? 1 : -1;
    const chosen = s.on > 0.001 && s.selected === c;
    const lit = s.techOn ? familyLit(c, s) : false;
    let level = lit ? s.signal * pulse(c / RADII.length, s.time, 0.5) : 0;
    if (chosen) level = Math.max(level, s.on);
    const middle = (pinFrom(c) + pinTo(c)) / 2;
    scratch.set(side * middle, 0, 0.23 + 0.17);
    ringWorld(c, scratch, u, home);
    return {
      turn: turnOf(flatQ[c]),
      x: home.x,
      y: home.y,
      z: home.z,
      scale: 0.34,
      tone: 0,
      light: chosen ? 0 : level,
      accent: chosen ? level : 0,
    };
  }
  // Noyau : les couches se tordent en cascade ; lu un produit, les cubes se mettent en forme dans le plan de lecture.
  const n = i - PORTS - HINGES;
  const cell = LATTICE[n];
  let weight = 0;
  for (let p = 0; p < CONFIGS.length; p += 1)
    weight = Math.max(weight, s.aux[p] ?? 0);
  const angle = twist(cell.iy, s.time) * (1 - weight);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  home.set(cell.x * cos + cell.z * sin, cell.y, -cell.x * sin + cell.z * cos);
  home.applyQuaternion(coreQ);
  const front = CORE_Z * smooth(u);
  home.x += front * parallaxX;
  home.y += CY + front * parallaxY;
  home.z += front;
  homeQ.copy(coreQ).multiply(scratchQ.setFromAxisAngle(AXIS_Y, angle));
  let x = home.x;
  let y = home.y;
  let z = home.z;
  let scale = CORE_SCALE;
  let tone = (cell.ix + cell.iy + cell.iz) % 2 === 0 ? 1 : 3;
  let light = s.signal > 0.001 ? 0.08 * s.signal : 0;
  const delay = (n / CORE) * 0.55;
  let flat = 0;
  for (let p = 0; p < CONFIGS.length; p += 1) {
    const w = s.aux[p] ?? 0;
    if (w < 0.002 || n >= CONFIGS[p].length) continue;
    const target = CONFIGS[p][n];
    const progress = smooth((w - delay) / 0.45);
    if (progress <= 0) continue;
    const [px, py, pz] = place(p, n, target, s.time);
    // Ouverte, la sculpture montre la production un peu plus grande, devant les couronnes.
    const ps = PS + 0.04 * smooth(u);
    const tx = px * ps + front * parallaxX;
    const ty = CY + py * ps + front * parallaxY;
    const tz = pz * ps + front;
    const hop = Math.sin(Math.PI * Math.min(1, progress)) * 1.2;
    x += (tx - home.x) * progress;
    y += (ty - home.y) * progress;
    z += (tz - home.z) * progress + hop;
    scale += (target.scale * ps - CORE_SCALE) * progress;
    if (progress > 0.5) tone = target.tone;
    light = Math.max(light, target.lit * 0.6 * progress * s.signal);
    flat = Math.max(flat, progress);
  }
  // Mis en forme, le cube se range sur la grille : il revient à l'alignement du monde.
  homeQ.slerp(IDENTITY, flat);
  return {
    turn: turnOf(homeQ),
    x,
    y,
    z,
    scale,
    tone,
    light,
    accent: 0,
  };
}

export const MODULAIRE_CONCEPT: StackConcept = {
  id: 'modulaire',
  parts,
  extras,
  rigCount: PORTS + HINGES + CORE,
  box: { halfX: RADII[0] + 1, halfZ: RADII[0] + 1, height: CY + RADII[0] + 1 },
  unfold: { w: 3, h: 0.5 },
  view: {
    yaw: 0.34,
    pitch: 0.22,
    stageYaw: -0.5,
    stagePitch: 0.2,
    fit: 0.92,
    widen: 1,
  },
  live: true,
  part,
  extra,
  rig,
  auxTargets: (t) => [0, 1, 2].map((p) => (t.product === p ? 1 : 0)),
  auxAngle: [],
  auxSmooth: 420,
  spin: () => 0,
};
