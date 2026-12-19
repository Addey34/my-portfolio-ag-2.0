/**
 * PORT-3D-STACK-001 — cube technologique modulaire (fonctions pures).
 *
 * Les vingt-quatre technologies du portfolio forment un cube de 3 × 3 × 3
 * cases dont la colonne centrale est un puits vide : vingt-quatre cases
 * restent, réparties en quatre panneaux de 2 × 3 posés en moulinet autour du
 * puits (un panneau par famille, une face chacun). Le puits porte quatre
 * cubes-noyaux, un par famille, du navigateur (haut) au déploiement (bas).
 * L'ossature (quatre poteaux d'angle, un cadre au sol) est faite des cubes de
 * l'horloge, qui se réorganisent pour la former.
 *
 * Aucune dépendance technique n'est inventée : le cube ne montre que
 * l'appartenance d'une technologie à sa famille (la même que dans les quatre
 * familles HTML) et les familles qui servent chaque produit (« Lire par
 * produit »). Rien ici ne dépend de Three.js.
 *
 * Unités : la cellule du monogramme (0,3 unité monde), comme le reste du
 * parcours. Repère avant recentrage : x à droite, y vers le haut (sol à 0),
 * z vers la caméra ; le cube est centré en x et en z.
 */

import {
  SKILL_FAMILIES,
  SKILL_SLOTS,
  baseSkills,
  type SkillFamilyId,
} from '@/content/skills';

export const FAMILY_COUNT = 4;
export const TECH_PER_FAMILY = SKILL_SLOTS;
export const TECH_COUNT = FAMILY_COUNT * TECH_PER_FAMILY;
/** Pas du réseau de cases, en cellules. */
export const PITCH = 4;
/** Arête d'un module technologique, en cellules (un jeu le sépare de son voisin). */
export const TECH_SIZE = 3.2;
/** Hauteur du centre d'un niveau, en cellules (le cadre au sol occupe 0 à 1). */
export const LEVEL_Y = (level: number): number => 3.5 + PITCH * level;
/** Demi-côté du cadre au sol et position des poteaux, en cellules. */
export const RING_HALF = 6;

export interface StackFamily {
  /** Clé stable : identifiants de modules, `data-layer` du HTML. */
  id: SkillFamilyId;
  /** Normale de la face portée par la famille (x, z). */
  normal: readonly [number, number];
  /** Sens de lecture gauche → droite sur cette face (x, z). */
  tangent: readonly [number, number];
  /** Cases (a, c) de 0 à 2 occupées, dans l'ordre de lecture. */
  cells: readonly [readonly [number, number], readonly [number, number]];
  /** Façade de base : les six premières technologies de `skills.ts`. */
  techs: readonly string[];
  primary: number;
  /** Corner (x, z) du poteau de la famille. */
  post: readonly [number, number];
}

type FamilyGeometry = Pick<
  StackFamily,
  'normal' | 'tangent' | 'cells' | 'post'
>;

/** Moulinet : face avant (+z), droite (+x), arrière (−z), gauche (−x). */
const GEOMETRY: Readonly<Record<SkillFamilyId, FamilyGeometry>> = {
  interface: {
    normal: [0, 1],
    tangent: [1, 0],
    cells: [
      [0, 2],
      [1, 2],
    ],
    post: [-RING_HALF, RING_HALF],
  },
  realtime: {
    normal: [1, 0],
    tangent: [0, -1],
    cells: [
      [2, 2],
      [2, 1],
    ],
    post: [RING_HALF, RING_HALF],
  },
  data: {
    normal: [0, -1],
    tangent: [-1, 0],
    cells: [
      [2, 0],
      [1, 0],
    ],
    post: [RING_HALF, -RING_HALF],
  },
  deploy: {
    normal: [-1, 0],
    tangent: [0, 1],
    cells: [
      [0, 0],
      [0, 1],
    ],
    post: [-RING_HALF, -RING_HALF],
  },
};

/**
 * Les noms et leur ordre viennent de `src/content/skills.ts` : ce fichier ne
 * porte que la géométrie. Les technologies au-delà de la sixième n'ont pas de
 * case fixe ; les baies les font défiler (`slotNames`).
 */
export const STACK_FAMILIES: readonly StackFamily[] = SKILL_FAMILIES.map(
  (family) => ({
    id: family.id,
    ...GEOMETRY[family.id],
    techs: baseSkills(family),
    primary: family.primary,
  })
);

export interface TechSlot {
  /** Identifiant du module (`interface-0` à `deploy-5`). */
  id: string;
  family: number;
  /** Rang dans la famille, de 0 à 5. */
  index: number;
  name: string;
  primary: boolean;
  /** Niveau de 0 (bas) à 2 (haut) et colonne de 0 à 1 dans le panneau. */
  level: number;
  column: number;
  /** Centre au repos, en cellules. */
  x: number;
  y: number;
  z: number;
}

function buildSlots(): TechSlot[] {
  const slots: TechSlot[] = [];
  STACK_FAMILIES.forEach((family, f) => {
    for (let t = 0; t < TECH_PER_FAMILY; t += 1) {
      // Lecture : du haut vers le bas, de gauche à droite.
      const level = 2 - Math.floor(t / 2);
      const column = t % 2;
      const [a, c] = family.cells[column];
      slots.push({
        id: `${family.id}-${t}`,
        family: f,
        index: t,
        name: family.techs[t],
        primary: t < family.primary,
        level,
        column,
        x: (a - 1) * PITCH,
        y: LEVEL_Y(level),
        z: (c - 1) * PITCH,
      });
    }
  });
  return slots;
}

/** Les vingt-quatre technologies et leur case dans le cube compact. */
export const TECH_SLOTS: readonly TechSlot[] = buildSlots();

export type RigRole = 'post' | 'ring' | 'core';

export interface RigCube {
  role: RigRole;
  family: number;
  /** Rang dans son rôle (hauteur d'un poteau, position sur le cadre, niveau du noyau). */
  index: number;
  x: number;
  y: number;
  z: number;
  /** Échelle du cube de l'horloge : 1 pour l'ossature, plus pour le noyau. */
  size: number;
}

/** Hauteur des noyaux dans le puits, du haut (interface) vers le bas (livraison). */
export const CORE_Y = [11.7, 8.9, 6.1, 3.3] as const;
export const CORE_SIZE = 2;
export const POST_CUBES = 12;
const POST_Y0 = 1.5;

/** Famille portant une case du cadre au sol (moulinet : un angle par famille). */
function ringFamily(x: number, z: number): number {
  if (z === RING_HALF && x < RING_HALF) return 0;
  if (x === RING_HALF && z > -RING_HALF) return 1;
  if (z === -RING_HALF && x > -RING_HALF) return 2;
  return 3;
}

function buildRig(): RigCube[] {
  const cubes: RigCube[] = [];
  STACK_FAMILIES.forEach((family, f) => {
    for (let i = 0; i < POST_CUBES; i += 1)
      cubes.push({
        role: 'post',
        family: f,
        index: i,
        x: family.post[0],
        y: POST_Y0 + i,
        z: family.post[1],
        size: 1,
      });
  });
  let ring = 0;
  for (let x = -RING_HALF; x <= RING_HALF; x += 1)
    for (let z = -RING_HALF; z <= RING_HALF; z += 1) {
      if (Math.max(Math.abs(x), Math.abs(z)) !== RING_HALF) continue;
      cubes.push({
        role: 'ring',
        family: ringFamily(x, z),
        index: ring,
        x,
        y: 0.5,
        z,
        size: 1,
      });
      ring += 1;
    }
  for (let f = 0; f < FAMILY_COUNT; f += 1)
    cubes.push({
      role: 'core',
      family: f,
      index: f,
      x: 0,
      y: CORE_Y[f],
      z: 0,
      size: CORE_SIZE,
    });
  return cubes;
}

/** Cubes de l'ossature (poteaux, cadre au sol) et des noyaux : tous issus de l'horloge. */
export const RIG_CUBES: readonly RigCube[] = buildRig();

/** Emprise du cube compact avec son ossature, en cellules (centré en x et z, sol à 0). */
export const STACK_BOX = {
  halfX: RING_HALF + 0.5,
  halfZ: RING_HALF + 0.5,
  height: POST_Y0 + POST_CUBES + 0.5,
} as const;

/** Part du déploiement : écart radial maximal d'un panneau, en cellules. */
export const UNFOLD_RADIAL = 5;
/** Écartement des technologies dans leur panneau, en cellules. */
export const UNFOLD_SPREAD = 1.3;
/** Avancée supplémentaire de la famille et de la technologie choisies. */
export const PICK_FAMILY = 2.2;
export const PICK_TECH = 1.6;
/** Écart vertical des noyaux, en cellules. */
export const CORE_SPREAD = 2.2;

export interface UnfoldState {
  /** Déploiement de 0 (compact) à 1 (déplié). */
  amount: number;
  /** Famille choisie de 0 à 3. */
  selected: number;
  /** Technologie choisie dans la famille (0 à 5) ou −1. */
  component: number;
}

export type Vec3Tuple = readonly [number, number, number];

/** Décalage d'une technologie quand le cube se déplie. Fonction pure et réversible. */
export function techOffset(slot: TechSlot, state: UnfoldState): Vec3Tuple {
  const family = STACK_FAMILIES[slot.family];
  const u = state.amount;
  const radial =
    u * UNFOLD_RADIAL +
    (slot.family === state.selected ? u * PICK_FAMILY : 0) +
    (slot.family === state.selected && slot.index === state.component
      ? u * PICK_TECH
      : 0);
  const lateral = (slot.column - 0.5) * UNFOLD_SPREAD * u;
  const vertical = (slot.level - 1) * UNFOLD_SPREAD * u;
  return [
    family.normal[0] * radial + family.tangent[0] * lateral,
    vertical,
    family.normal[1] * radial + family.tangent[1] * lateral,
  ];
}

/** Décalage d'un cube d'ossature : les noyaux s'écartent, les poteaux suivent leur famille. */
export function rigOffset(cube: RigCube, state: UnfoldState): Vec3Tuple {
  const u = state.amount;
  if (cube.role === 'core') return [0, (1.5 - cube.index) * CORE_SPREAD * u, 0];
  // Le cadre au sol reste posé ; les poteaux s'écartent avec la face de leur famille.
  if (cube.role === 'post') {
    const family = STACK_FAMILIES[cube.family];
    const push = u * UNFOLD_RADIAL * 0.5;
    return [
      Math.sign(family.post[0]) * push,
      0,
      Math.sign(family.post[1]) * push,
    ];
  }
  return [0, 0, 0];
}

/** Lacet qui amène la face de la famille choisie vers la caméra (+z), en radians. */
export function faceYaw(family: number): number {
  const [nx, nz] = STACK_FAMILIES[family].normal;
  // Autour de y, Three.js envoie (nx, nz) sur (nx·cos θ + nz·sin θ, −nx·sin θ + nz·cos θ) :
  // θ = −atan2(nx, nz) ramène la normale sur +z.
  return -Math.atan2(nx, nz);
}

/**
 * Familles allumées par la lecture « par produit » : un produit allume les
 * familles dont la page cite ce produit comme preuve. `null` = tout le
 * système (les quatre familles).
 */
export function lensMatches(
  proofs: readonly (readonly string[])[],
  product: string | null
): boolean[] {
  return proofs.map((ids) => !product || ids.includes(product));
}

/**
 * Association stable cubes de l'horloge → cubes d'ossature : de gauche à
 * droite et de bas en haut dans les deux ensembles. Les cubes en surplus
 * (indice retourné −1) se replient dans le puits.
 */
export function assignRig(
  clock: readonly { x: number; y: number }[],
  rig: readonly { x: number; y: number; z: number }[] = RIG_CUBES
): number[] {
  const order = (n: number, key: (i: number) => number): number[] =>
    Array.from({ length: n }, (_, i) => i).sort((a, b) => key(a) - key(b));
  const clockOrder = order(clock.length, (i) => clock[i].x * 100 + clock[i].y);
  // Projection de la caméra de la Stack : la profondeur compte un peu dans la lecture gauche → droite.
  const rigOrder = order(
    rig.length,
    (i) => (rig[i].x + rig[i].z * 0.4) * 100 + rig[i].y
  );
  const out = new Array<number>(clock.length).fill(-1);
  const pairs = Math.min(clock.length, rig.length);
  for (let k = 0; k < pairs; k += 1) out[clockOrder[k]] = rigOrder[k];
  return out;
}
