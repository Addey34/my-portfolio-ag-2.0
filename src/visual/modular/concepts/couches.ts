import { TECH_PER_FAMILY, TECH_SLOTS } from '../stackLayout';
import { pulse, techSignal } from './signal';
import type {
  ConceptState,
  ExtraSpec,
  ModuleFinish,
  PartSpec,
  PartStyle,
  RigStyle,
  StackConcept,
} from './types';

/**
 * Concept B — architecture décomposée. Quatre manchons concentriques, chacun
 * un anneau de six secteurs (une technologie par secteur), emboîtés comme un
 * télescope : l'interface enveloppe l'ensemble par le haut et le plus large,
 * la livraison est le noyau posé au sol. Les secteurs de deux manchons voisins
 * sont décalés de 15° : les vingt-quatre technologies ont chacune leur azimut
 * et un repère sur le cadran du sol. Déplier fait coulisser les manchons le
 * long de leur axe (pièces nées des cubes de l'horloge) ; choisir une
 * technologie fait pivoter son manchon pour la présenter à la caméra.
 */
const FAMILIES = 4;
/** Rayons intérieur et extérieur de chaque manchon, de l'interface (large) à la livraison (noyau). */
const R0 = [4.8, 3.7, 2.6, 1.5] as const;
const R1 = [5.8, 4.7, 3.6, 2.5] as const;
const SECTOR_HEIGHT = 2;
const HALF = (24 * Math.PI) / 180;
/** Hauteur du centre de chaque manchon : compact et déployé. */
const REST_Y = [5.2, 3.9, 2.6, 1.3] as const;
const LIFT = [9, 6, 3.2, 0.6] as const;
const PICK_LIFT = 0.9;
const TOOTH = 0.8;
const PICK_OUT = 1.1;
const SECTOR = (Math.PI * 2) / TECH_PER_FAMILY;
const STAGGER = (15 * Math.PI) / 180;
const CAMERA = -Math.PI / 2;
const DIAL_TICK = 6.5;
const DIAL_RING = 7.4;
const RAIL_RADIUS = 8.2;
const SPINDLE = 15;
const RING_CUBES = 40;
const RAIL_CUBES = 6;

/** Azimut (angle de lacet) de la technologie `rank` du manchon `family`. */
const azimuth = (family: number, rank: number): number =>
  rank * SECTOR + family * STAGGER;

const FORMS = ['split', 'solid', 'ribbed', 'solid', 'ribbed', 'solid'] as const;

function finish(family: number, rank: number): ModuleFinish {
  if (rank < 1) return 'alu';
  // L'interface est le seul manchon translucide : on voit ce qu'elle recouvre.
  if (family === 0 && rank % 2 === 1) return 'glass';
  return rank % 2 === 0 ? 'alu' : 'graphite';
}

const parts: PartSpec[] = TECH_SLOTS.map((slot) => {
  const f = slot.family;
  const mid = (R0[f] + R1[f]) / 2;
  const chord = 2 * mid * Math.sin(HALF);
  return {
    shape: {
      k: 'arc',
      r0: R0[f],
      r1: R1[f],
      half: HALF,
      form: FORMS[slot.index],
    },
    size: [2 * R1[f], SECTOR_HEIGHT, 2 * R1[f]],
    hit: {
      center: [mid, 0, 0],
      size: [R1[f] - R0[f], SECTOR_HEIGHT, chord],
    },
    finish: finish(f, slot.index),
    x: 0,
    y: REST_Y[f],
    z: 0,
    orient: 'up',
    yaw: azimuth(f, slot.index),
    role: `Secteur ${slot.name} · manchon ${f + 1}`,
  };
});

const extras: ExtraSpec[] = [];

const lerpLift = (family: number, s: ConceptState): number => {
  const picked = s.on > 0.001 && family === s.selected ? PICK_LIFT * s.on : 0;
  return s.amount * LIFT[family] + picked * Math.max(s.amount, 0.35);
};

function part(i: number, s: ConceptState): PartStyle {
  const slot = TECH_SLOTS[i];
  const f = slot.family;
  const out = techSignal(i, s);
  out.dy = lerpLift(f, s);
  const turn = s.aux[f] ?? 0;
  out.yaw = turn;
  // Extension radiale : dents en alternance au déploiement, secteur choisi poussé vers la caméra.
  let reach = slot.index % 2 === 0 ? TOOTH * s.amount : 0;
  if (s.on > 0.001 && f === s.selected && slot.index === s.component)
    reach += PICK_OUT * (0.55 + s.amount * 0.6) * s.on;
  const direction = azimuth(f, slot.index) + turn;
  out.dx = Math.cos(direction) * reach;
  out.dz = -Math.sin(direction) * reach;
  return out;
}

/** Position d'un point du cadran (azimut, rayon) dans le repère de la sculpture. */
const polar = (angle: number, radius: number): [number, number] => [
  Math.cos(angle) * radius,
  -Math.sin(angle) * radius,
];

function rig(i: number, s: ConceptState): RigStyle {
  const lit = (
    level: number,
    accent: boolean
  ): Pick<RigStyle, 'light' | 'accent'> =>
    accent ? { light: 0, accent: level } : { light: level, accent: 0 };
  if (i < SPINDLE) {
    // Axe du mécanisme : les cubes s'écartent le long de l'axe quand l'ensemble coulisse.
    const step = 0.5 + 0.5 * s.amount;
    const level = s.signal > 0.001 ? 0.28 * s.signal : 0;
    return {
      x: 0,
      y: 0.25 + i * step,
      z: 0,
      scale: 0.45,
      tone: 1,
      ...lit(level, false),
    };
  }
  const j = i - SPINDLE;
  if (j < 24) {
    // Repère de la technologie j sur le cadran : il suit le manchon qui tourne.
    const f = Math.floor(j / TECH_PER_FAMILY);
    const rank = j % TECH_PER_FAMILY;
    const angle = azimuth(f, rank) + (s.aux[f] ?? 0);
    const [x, z] = polar(angle, DIAL_TICK);
    const matches = s.techOn ? s.techOn[j] : true;
    const picked = s.on > 0.001 && f === s.selected;
    let level = 0;
    if (picked) level = (rank === s.component ? 1 : 0.55) * s.on;
    else if (s.techOn && matches) level = 0.9 * s.signal;
    else if (s.techOn) level = 0;
    return {
      x,
      y: 0.35,
      z,
      scale: 0.7,
      tone: 0,
      ...lit(level, picked),
    };
  }
  const k = j - 24;
  if (k < RING_CUBES) {
    const angle = (k / RING_CUBES) * Math.PI * 2;
    const [x, z] = polar(angle, DIAL_RING);
    let level = s.signal > 0.001 ? 0.16 * s.signal : 0;
    let accent = false;
    if (s.on > 0.001) {
      level = Math.max(level, pulse(k / RING_CUBES, s.time, 0.3) * 0.7 * s.on);
      accent = true;
    }
    return { x, y: 0.25, z, scale: 0.5, tone: 0, ...lit(level, accent) };
  }
  // Rails de guidage : quatre colonnes, une par manchon, qui s'étirent avec le déploiement.
  const r = k - RING_CUBES;
  const mast = Math.floor(r / RAIL_CUBES);
  const rank = r % RAIL_CUBES;
  const [x, z] = polar(Math.PI / 4 + (mast * Math.PI) / 2, RAIL_RADIUS);
  const step = 0.9 + 1.5 * s.amount;
  const accent = s.on > 0.001 && mast === s.selected;
  return {
    x,
    y: 0.45 + rank * step,
    z,
    scale: 0.55,
    tone: 0,
    ...lit(accent ? 0.85 * s.on : 0, accent),
  };
}

export const COUCHES_CONCEPT: StackConcept = {
  id: 'couches',
  parts,
  extras,
  rigCount: SPINDLE + 24 + RING_CUBES + FAMILIES * RAIL_CUBES,
  box: { halfX: RAIL_RADIUS + 0.5, halfZ: RAIL_RADIUS + 0.5, height: 8 },
  unfold: { w: 2, h: 13 },
  view: {
    yaw: 0.3,
    pitch: 0.42,
    stageYaw: 0,
    stagePitch: 0.34,
    fit: 0.8,
    widen: 1.12,
  },
  part,
  rig,
  auxTargets: (t) =>
    Array.from({ length: FAMILIES }, (_, f) =>
      f === t.selected ? CAMERA - azimuth(f, Math.max(0, t.component)) : 0
    ),
  auxAngle: [0, 1, 2, 3],
  spin: () => 0,
};
