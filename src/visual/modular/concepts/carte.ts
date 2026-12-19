import { TECH_SLOTS } from '../stackLayout';
import { PRODUCT_TECHS } from './productTech';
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
 * Concept A — carte technologique. Un plateau, quatre zones (une par famille)
 * et vingt-quatre composants dont la silhouette dit la famille : boîtiers à
 * broches pour l'interface, dômes et condensateurs pour le temps réel,
 * cylindres hauts pour les données, blocs à cavité pour la livraison. Les
 * cubes de l'horloge deviennent les pistes : trois connecteurs (un par
 * produit, chacun avec son motif), un bus, un tronc par zone et une branche
 * par technologie. Lire un produit allume le chemin qui mène à chacune des
 * technologies que sa fiche déclare — et rien d'autre.
 */
const ZONE_PITCH = 5.4;
const zoneX = (family: number): number => (family - 1.5) * ZONE_PITCH;
const COL_X = [-1.6, 1.6] as const;
const ROW_Z = [-4, -1.6, 0.8] as const;
const BOARD = { w: 23, h: 0.8, d: 14.4 } as const;
const SPINE_Z = 3.4;
const SPINE_X0 = -10.5;
const SPINE_COUNT = 22;
const TRUNK_Z0 = 2.4;
const TRUNK_LENGTH = 9;
const SOCKET_X = [-5.4, 0, 5.4] as const;
const SOCKET_Z = 6;
const LINK_Z = [4.25, 4.8] as const;
/** Hauteur de dépliage de chaque famille : l'interface en haut, la livraison au plus près de la carte. */
const LIFT = [6.4, 4.6, 3, 1.4] as const;
/** Plaques de zone : un plateau surélevé par famille (hauteur et profondeur en cellules). */
const PAD = { w: 5, h: 0.28, z0: -6.2, z1: 2.9 } as const;
const PAD_TOP = BOARD.h + PAD.h;
const TRACE = BOARD.h + 0.35;
const ZONE_TRACE = PAD_TOP + 0.3;

interface Fit {
  shape: ShapeSpec;
  size: readonly [number, number, number];
  finish: ModuleFinish;
}

function fit(family: number, rank: number, primary: boolean): Fit {
  const finish: ModuleFinish = primary || rank % 2 === 0 ? 'alu' : 'graphite';
  const big = primary ? 1.12 : 1;
  switch (family) {
    case 0:
      return rank % 2 === 0
        ? {
            shape: { k: 'chip', pins: 4 },
            size: [1.5 * big, 0.6 * big, 1.5 * big],
            finish,
          }
        : {
            shape: { k: 'box', cavity: [0.7, 0.7] },
            size: [1.4, 0.5, 1.4],
            finish: 'graphite',
          };
    case 1:
      return rank % 2 === 0
        ? { shape: { k: 'dome' }, size: [1.4, 1.1 * big, 1.4], finish }
        : {
            shape: { k: 'drum', rings: 1 },
            size: [1.3, 1.3, 1.3],
            finish: 'graphite',
          };
    case 2:
      return {
        shape: { k: 'drum', rings: 2 },
        size: [1.3, (primary ? 2.5 : 1.6) + (rank % 3) * 0.25, 1.3],
        finish,
      };
    default:
      return rank % 2 === 0
        ? {
            shape: { k: 'chip', pins: 3 },
            size: [1.5, primary ? 1.4 : 0.9, 1.5],
            finish,
          }
        : {
            shape: { k: 'box', cavity: [0.7, 0.7] },
            size: [1.4, 1.3, 1.4],
            finish: 'graphite',
          };
  }
}

const parts: PartSpec[] = TECH_SLOTS.map((slot) => {
  const spec = fit(slot.family, slot.index, slot.primary);
  return {
    ...spec,
    x: zoneX(slot.family) + COL_X[slot.index % 2],
    y: PAD_TOP + spec.size[1] / 2,
    z: ROW_Z[Math.floor(slot.index / 2)],
    orient: 'up',
    yaw: 0,
    role: `Composant ${slot.name} · zone ${slot.family + 1}`,
  };
});

const extras: ExtraSpec[] = [
  ...[0, 1, 2, 3].map((family): ExtraSpec => ({
    id: `carte-zone-${family}`,
    shape: { k: 'box' },
    size: [PAD.w, PAD.h, PAD.z1 - PAD.z0],
    finish: family % 2 === 0 ? 'alu' : 'graphite',
    x: zoneX(family),
    y: BOARD.h + PAD.h / 2,
    z: (PAD.z0 + PAD.z1) / 2,
    orient: 'up',
    yaw: 0,
    role: `Zone ${family + 1} de la carte`,
  })),
  {
    id: 'carte-plateau',
    shape: { k: 'box' },
    size: [BOARD.w, BOARD.h, BOARD.d],
    finish: 'graphite',
    x: 0,
    y: BOARD.h / 2,
    z: 0,
    orient: 'up',
    yaw: 0,
    role: 'Plateau de la carte',
  },
];

// ------------------------------------------------------------------ pistes

type TraceKind = 'spine' | 'socket' | 'link' | 'trunk' | 'branch';
interface Trace {
  kind: TraceKind;
  x: number;
  y: number;
  z: number;
  scale: number;
  /** Zone du tronc ou de la branche, −1 ailleurs. */
  family: number;
  /** Technologie de la branche, −1 ailleurs. */
  tech: number;
  /** Produit du connecteur, −1 ailleurs. */
  product: number;
  /** Position le long de la piste, de 0 (bus) à 1 (fond de la zone). */
  chain: number;
  /** Produits dont le chemin passe par ce cube. */
  routes: number[];
}

/** Motif de cinq cubes de chaque connecteur : repère de lecture, sans texte. */
const SOCKET_PATTERNS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> =
  [
    // Galaxy : un soleil et quatre points cardinaux.
    [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ],
    // Ludora : un dé de jeu.
    [
      [0, 0],
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ],
    // MagNotes : trois colonnes de notes.
    [
      [-1, 0],
      [-1, 1],
      [0, 0],
      [1, 0],
      [1, 1],
    ],
  ];

function buildTraces(): Trace[] {
  const out: Trace[] = [];
  const base = (): Pick<
    Trace,
    'family' | 'tech' | 'product' | 'chain' | 'routes'
  > => ({
    family: -1,
    tech: -1,
    product: -1,
    chain: 0,
    routes: [],
  });
  for (let k = 0; k < SPINE_COUNT; k += 1)
    out.push({
      ...base(),
      kind: 'spine',
      x: SPINE_X0 + k,
      y: TRACE,
      z: SPINE_Z,
      scale: 0.7,
      chain: k / (SPINE_COUNT - 1),
    });
  SOCKET_X.forEach((sx, product) => {
    for (const [dx, dz] of SOCKET_PATTERNS[product])
      out.push({
        ...base(),
        kind: 'socket',
        x: sx + dx * 0.62,
        y: BOARD.h + 0.3,
        z: SOCKET_Z + dz * 0.62,
        scale: 0.5,
        product,
      });
    for (const z of LINK_Z)
      out.push({
        ...base(),
        kind: 'link',
        x: sx,
        y: TRACE,
        z,
        scale: 0.55,
        product,
      });
  });
  for (let family = 0; family < 4; family += 1)
    for (let k = 0; k < TRUNK_LENGTH; k += 1)
      out.push({
        ...base(),
        kind: 'trunk',
        x: zoneX(family),
        y: ZONE_TRACE,
        z: TRUNK_Z0 - k,
        scale: 0.7,
        family,
        chain: k / (TRUNK_LENGTH - 1),
      });
  for (const slot of TECH_SLOTS) {
    const side = slot.index % 2 === 0 ? -1 : 1;
    out.push({
      ...base(),
      kind: 'branch',
      x: zoneX(slot.family) + side * 0.62,
      y: ZONE_TRACE - 0.05,
      z: ROW_Z[Math.floor(slot.index / 2)],
      scale: 0.4,
      family: slot.family,
      tech: slot.family * 6 + slot.index,
    });
  }
  // Chemins réels : produit → bus → tronc de la zone → branche de chaque technologie déclarée.
  PRODUCT_TECHS.forEach((techs, product) => {
    const mark = (trace: Trace): void => {
      if (!trace.routes.includes(product)) trace.routes.push(product);
    };
    for (const trace of out) {
      if (trace.product === product) mark(trace);
    }
    for (const tech of techs) {
      const slot = TECH_SLOTS[tech];
      const zx = zoneX(slot.family);
      const lo = Math.min(SOCKET_X[product], zx);
      const hi = Math.max(SOCKET_X[product], zx);
      const rowZ = ROW_Z[Math.floor(slot.index / 2)];
      for (const trace of out) {
        if (
          trace.kind === 'spine' &&
          trace.x >= lo - 0.01 &&
          trace.x <= hi + 0.01
        )
          mark(trace);
        else if (
          trace.kind === 'trunk' &&
          trace.family === slot.family &&
          trace.z >= rowZ - 0.01
        )
          mark(trace);
        else if (trace.kind === 'branch' && trace.tech === tech) mark(trace);
      }
    }
  });
  return out;
}

const TRACES = buildTraces();

function rig(i: number, s: ConceptState): RigStyle {
  const trace = TRACES[i];
  let light = 0;
  let accent = 0;
  if (s.signal > 0.001) {
    if (s.product >= 0 && trace.routes.includes(s.product)) {
      light = 0.95 * s.signal;
      if (trace.kind === 'socket' || trace.kind === 'link') accent = s.signal;
    }
    if (s.on > 0.001) {
      if (trace.kind === 'trunk' && trace.family === s.selected) {
        // Une impulsion descend le tronc de la famille choisie, du bus vers le fond de la zone.
        accent = Math.max(accent, pulse(trace.chain, s.time) * s.on);
        light = Math.min(light, 1 - accent);
      } else if (trace.kind === 'branch' && trace.family === s.selected) {
        accent = Math.max(
          accent,
          (trace.tech % 6 === s.component ? 1 : 0.55) * s.on
        );
      }
    }
  }
  // Une branche suit son composant quand il se soulève, pour rester rattachée à sa zone.
  const lift = trace.kind === 'branch' ? s.amount * 0.15 : 0;
  return {
    x: trace.x,
    y: trace.y + lift,
    z: trace.z,
    scale: trace.scale,
    tone: 0,
    light,
    accent,
  };
}

function part(i: number, s: ConceptState): PartStyle {
  const slot = TECH_SLOTS[i];
  const out = techSignal(i, s);
  const u = s.amount;
  if (u > 0.0001) {
    const selectedFamily = slot.family === s.selected;
    const selectedTech = selectedFamily && slot.index === s.component;
    out.dy =
      u *
      (LIFT[slot.family] +
        (selectedFamily ? 1.6 : 0) +
        (selectedTech ? 1.1 : 0));
    out.dx = (slot.index % 2 === 0 ? -1 : 1) * u * 0.5;
    out.dz = selectedTech ? u * 1.4 : 0;
  }
  // Lire un produit : ses technologies se soulèvent à peine de la carte.
  if (s.techOn && s.techOn[i]) out.dy += 0.35 * s.signal;
  return out;
}

export const CARTE_CONCEPT: StackConcept = {
  id: 'carte',
  parts,
  extras,
  rigCount: TRACES.length,
  box: { halfX: BOARD.w / 2, halfZ: BOARD.d / 2, height: 3.6 },
  unfold: { w: 2, h: 9.5 },
  view: {
    yaw: 0.28,
    pitch: 0.26,
    stageYaw: -0.3,
    stagePitch: 0.5,
    fit: 0.84,
    widen: 1.12,
  },
  part,
  rig,
  auxTargets: () => [],
  auxAngle: [],
  spin: () => 0,
};
