import { MODULE_CELLS, MODULE_GRID } from '../hero/glyphs';
import { ACTIVE_CONCEPT } from './concepts';
import { TECH_SLOTS } from './stackLayout';
import type { ModuleFinish, Orient, ShapeSpec } from './concepts/types';

/**
 * PORT-3D-MODULAR-001 — matière modulaire programmable.
 *
 * Quarante modules, toujours les mêmes, changent de formation au fil du
 * récit : seize blocs issus du monogramme C-R1, plus vingt-quatre composants
 * (six cadres à cavité, quatorze cubes, quatre cubes de verre) qui naissent
 * de leurs voisins. Un module garde ses dimensions d'un chapitre à l'autre :
 * seuls sa position, son orientation et sa présence changent. Rien n'est mis
 * à l'échelle, donc aucun chanfrein n'est déformé.
 *
 * Ce fichier est pur (aucun Three.js) : les formations restent testables.
 * Unités : la « cellule » du monogramme (0,3 unité monde). Repère : x à
 * droite, y vers le haut (sol à 0), z vers la caméra. Chaque formation est
 * recentrée en x et en z, et posée sur y = 0.
 */

/** Taille d'une cellule en unités monde (identique à C-R1). */
export const CELL = 0.3;
/** Jeu visible entre deux modules voisins, en unités monde (identique à C-R1). */
export const MODULE_JOINT = 0.05;
/** Profondeur d'un bloc selon sa couche (reprend l'étagement du monogramme C-R1). */
const depthOf = (layer: number): number => (0.5 + layer * 0.08) / CELL;

/** Un bloc du monogramme, ou une pièce de la Stack (technologie, plateau, étagère…). */
export type ModuleKind = 'block' | 'part';
export type { ModuleFinish, Orient };
export type Quat4 = readonly [number, number, number, number];

/** Chapitres du parcours, dans l'ordre du récit. */
export const FORMATION_COUNT = 3;
export type FormationIndex = 0 | 1 | 2;
export const FORMATION_NAMES = ['hero', 'approche', 'stack'] as const;

export interface ModulePose {
  /** Centre du module, en cellules. */
  x: number;
  y: number;
  z: number;
  orient: Orient;
  /** Lacet supplémentaire autour de y, en radians (secteurs d'anneau de la Stack). */
  yaw: number;
  /** Faux : le module est replié dans son hôte (échelle nulle). */
  present: boolean;
}

export interface JourneyModule {
  id: string;
  kind: ModuleKind;
  finish: ModuleFinish;
  /** Dimensions nominales dans le repère du module, en cellules. */
  size: readonly [number, number, number];
  /** Forme d'une pièce de la Stack (les blocs du monogramme sont des boîtes chanfreinées). */
  shape: ShapeSpec;
  /** Indice (0 à 23) de la technologie portée, −1 pour un bloc ou une pièce de décor. */
  tech: number;
  /** Boîte de clic (centre et dimensions en cellules, repère du module) ; absente = boîte englobante. */
  hit?: {
    center: readonly [number, number, number];
    size: readonly [number, number, number];
  };
  /** Module hôte : là où il naît quand il n'est pas encore présent. */
  host: string;
  poses: readonly [ModulePose, ModulePose, ModulePose];
  /** Rôle lisible (documentation, aria, étiquette de diagnostic). */
  role: string;
}

export interface FormationBounds {
  width: number;
  height: number;
  depth: number;
}

/** Quaternion d'une orientation : « flat » couche le bloc sur le sol (−90° autour de x). */
export const ORIENT_QUAT: Readonly<Record<Orient, Quat4>> = {
  up: [0, 0, 0, 1],
  flat: [-Math.SQRT1_2, 0, 0, Math.SQRT1_2],
  front: [Math.SQRT1_2, 0, 0, Math.SQRT1_2],
  east: [0, Math.SQRT1_2, 0, Math.SQRT1_2],
  back: [0, 1, 0, 0],
  west: [0, -Math.SQRT1_2, 0, Math.SQRT1_2],
};

/** Dimensions d'un module une fois orienté. */
export function orientedSize(
  size: readonly [number, number, number],
  orient: Orient
): readonly [number, number, number] {
  if (orient === 'up' || orient === 'back') return size;
  if (orient === 'flat' || orient === 'front')
    return [size[0], size[2], size[1]];
  return [size[2], size[1], size[0]];
}

// ----------------------------------------------------------------- hero

const HERO_TOTAL_WIDTH = MODULE_GRID.width;

interface Draft {
  id: string;
  kind: ModuleKind;
  finish: ModuleFinish;
  size: readonly [number, number, number];
  shape: ShapeSpec;
  tech: number;
  hit?: JourneyModule['hit'];
  host: string;
  role: string;
  /** Poses par chapitre ; `null` = absent à ce chapitre. */
  at: [DraftPose | null, DraftPose | null, DraftPose | null];
}
/** Le cinquième élément `true` : pose de départ cachée ; le sixième : lacet. */
type DraftPose = [number, number, number, Orient?, boolean?, number?];

const FINISH_OF: Record<string, ModuleFinish> = {
  graphite: 'graphite',
  alu: 'alu',
  accent: 'accent',
};

function heroDraft(cell: (typeof MODULE_CELLS)[number]): Draft {
  const offset =
    cell.letter === 'G' ? MODULE_GRID.aWidth + MODULE_GRID.gapBetween : 0;
  const depth = depthOf(cell.layer);
  return {
    id: cell.id,
    kind: 'block',
    finish: FINISH_OF[cell.finish] ?? 'graphite',
    size: [cell.w, cell.h, depth],
    shape: { k: 'box' },
    tech: -1,
    host: cell.id,
    role: `Bloc ${cell.letter} du monogramme`,
    at: [
      [
        offset + cell.x + cell.w / 2 - HERO_TOTAL_WIDTH / 2,
        cell.y + cell.h / 2,
        (cell.layer - 1) * (0.07 / CELL),
      ],
      null,
      null,
    ],
  };
}

// --------------------------------------------------- approche et stack

/** Cadres et cubes : la famille de composants qui naît de l'horloge. */
function addComponent(
  drafts: Map<string, Draft>,
  draft: Omit<Draft, 'at'> & { approche: DraftPose | null; stack: DraftPose }
): void {
  const { approche, stack, ...rest } = draft;
  drafts.set(draft.id, { ...rest, at: [null, approche, stack] });
}

/**
 * Stack : les pièces du concept actif (voir `concepts/`), les vingt-quatre
 * technologies réelles puis le décor propre au concept. Elles naissent du mur
 * de l'horloge (leur pose de l'Approche est un point de l'afficheur) ; les
 * seize blocs du monogramme se sont repliés à l'Approche et n'y reviennent
 * pas. L'ossature, elle, est faite de cubes de l'horloge (voir `ClockWall`).
 */
function buildStack(drafts: Map<string, Draft>): void {
  const concept = ACTIVE_CONCEPT;
  const all = [
    ...concept.parts.map((spec, index) => ({
      spec,
      id: TECH_SLOTS[index].id,
      tech: index,
    })),
    ...concept.extras.map((spec) => ({ spec, id: spec.id, tech: -1 })),
  ];
  all.forEach(({ spec, id, tech }, rank) => {
    // Point de naissance : une case de l'afficheur, de gauche à droite selon le rang du module.
    const wallX = ((rank + 0.5) / all.length - 0.5) * 15;
    addComponent(drafts, {
      id,
      kind: 'part',
      finish: spec.finish,
      size: spec.size,
      shape: spec.shape,
      tech,
      hit: spec.hit,
      host: 'a-cap',
      role: spec.role,
      approche: [wallX, 3.5, 0, 'up', true],
      stack: [spec.x, spec.y, spec.z, spec.orient, false, spec.yaw],
    });
  });
}

/** Demi-largeur du mur de cubes : 17 colonnes de pas 1. */
const WALL_HALF = 8.5;
/** Hauteur de l'horloge (rail des secondes, rangée vide, cinq rangées de chiffres), en cellules. */
const WALL_HEIGHT = 7;
/** Avancée maximale d'un cube allumé vers la caméra, en cellules (emprise en z). */
const WALL_PUSH = 1.4;

/*
 * Approche (R1) : une horloge faite uniquement de cubes. Aucun bloc du
 * monogramme n'y reste : les seize blocs se replient sur leur emplacement du
 * Hero et libèrent les cubes de l'horloge (voir `ClockWall`), tous
 * fonctionnels : chiffres, séparateur, rail et curseur des secondes. Les
 * blocs renaissent à leur place dans la Stack. L'emprise de la formation est
 * donc celle du mur de cubes (voir `recentre`).
 */

function finalize(drafts: Map<string, Draft>): JourneyModule[] {
  const modules: JourneyModule[] = [];
  for (const draft of drafts.values()) {
    modules.push({
      id: draft.id,
      kind: draft.kind,
      finish: draft.finish,
      size: draft.size,
      shape: draft.shape,
      tech: draft.tech,
      hit: draft.hit,
      host: draft.host,
      role: draft.role,
      poses: [
        toPose(draft.at[0]),
        toPose(draft.at[1]),
        toPose(draft.at[2]),
      ] as const,
    });
  }
  return modules;
}

const HIDDEN: ModulePose = {
  x: 0,
  y: 0,
  z: 0,
  orient: 'up',
  yaw: 0,
  present: false,
};
function toPose(raw: DraftPose | null): ModulePose {
  if (!raw) return HIDDEN;
  return {
    x: raw[0],
    y: raw[1],
    z: raw[2],
    orient: raw[3] ?? 'up',
    yaw: raw[5] ?? 0,
    present: !raw[4],
  };
}

/** Une pose absente et sans position suit son hôte : le module naît à l'endroit où l'hôte vivait. */
function foldHidden(modules: JourneyModule[]): JourneyModule[] {
  const byId = new Map(modules.map((module) => [module.id, module]));
  return modules.map((module) => {
    const poses = module.poses.map((pose, index) => {
      // Une pose cachée mais positionnée (naissance au mur de l'horloge) est conservée.
      if (pose !== HIDDEN) return pose;
      const source = byId.get(module.host)?.poses[index];
      return source?.present
        ? { ...source, present: false }
        : { ...HIDDEN, present: false };
    }) as unknown as JourneyModule['poses'];
    return { ...module, poses };
  });
}

/** Recentre chaque formation en x et z, la pose sur y = 0 et mesure son emprise. */
function recentre(modules: JourneyModule[]): {
  modules: JourneyModule[];
  bounds: FormationBounds[];
  shifts: Array<{ x: number; y: number; z: number }>;
} {
  const bounds: FormationBounds[] = [];
  const shifts: Array<{ x: number; y: number; z: number }> = [];
  for (let index = 0; index < FORMATION_COUNT; index += 1) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    if (index === 1) {
      // Le mur de cubes compte dans l'emprise de l'Approche (cubes avancés comprise).
      minX = Math.min(minX, -WALL_HALF);
      maxX = Math.max(maxX, WALL_HALF);
      minY = Math.min(minY, 0);
      maxY = Math.max(maxY, WALL_HEIGHT);
      minZ = Math.min(minZ, -0.5);
      maxZ = Math.max(maxZ, WALL_PUSH);
    }
    if (index === 2) {
      // La sculpture compte avec son ossature (cubes de l'horloge) : l'emprise est celle du concept.
      const box = ACTIVE_CONCEPT.box;
      minX = Math.min(minX, -box.halfX);
      maxX = Math.max(maxX, box.halfX);
      minY = Math.min(minY, 0);
      maxY = Math.max(maxY, box.height);
      minZ = Math.min(minZ, -box.halfZ);
      maxZ = Math.max(maxZ, box.halfZ);
    }
    for (const module of modules) {
      const pose = module.poses[index];
      if (!pose.present) continue;
      const [w, h, d] = orientedSize(module.size, pose.orient);
      minX = Math.min(minX, pose.x - w / 2);
      maxX = Math.max(maxX, pose.x + w / 2);
      minY = Math.min(minY, pose.y - h / 2);
      maxY = Math.max(maxY, pose.y + h / 2);
      minZ = Math.min(minZ, pose.z - d / 2);
      maxZ = Math.max(maxZ, pose.z + d / 2);
    }
    bounds.push({
      width: maxX - minX,
      height: maxY - minY,
      depth: maxZ - minZ,
    });
    shifts.push({ x: (minX + maxX) / 2, y: minY, z: (minZ + maxZ) / 2 });
  }
  const out = modules.map((module) => {
    const poses = module.poses.map((pose, index) => {
      const shift = shifts[index];
      return {
        ...pose,
        x: pose.x - shift.x,
        y: pose.y - shift.y,
        z: pose.z - shift.z,
      };
    }) as unknown as JourneyModule['poses'];
    return { ...module, poses };
  });
  return { modules: out, bounds, shifts };
}

function build(): ReturnType<typeof recentre> {
  const drafts = new Map<string, Draft>();
  for (const cell of MODULE_CELLS) drafts.set(cell.id, heroDraft(cell));
  buildStack(drafts);
  return recentre(foldHidden(finalize(drafts)));
}

const BUILT = build();

/** Les quarante modules du parcours (seize blocs, six cadres, dix-huit cubes), dans l'ordre de leur création. */
export const JOURNEY_MODULES: readonly JourneyModule[] = BUILT.modules;
/** Emprise de chaque formation, en cellules. */
export const FORMATION_BOUNDS: readonly FormationBounds[] = BUILT.bounds;
/** Décalage de recentrage de l'Approche : le mur de cubes le suit. */
export const APPROCHE_SHIFT: { x: number; y: number; z: number } =
  BUILT.shifts[1];
/** Origine (cellules) du cube de la Stack dans son repère recentré : x et z centrés, sol à 0. */
export const STACK_ORIGIN: { x: number; y: number; z: number } = {
  x: -BUILT.shifts[2].x,
  y: -BUILT.shifts[2].y,
  z: -BUILT.shifts[2].z,
};
/** Base (cellules) du mur de cubes dans le repère recentré de l'Approche. */
export const CLOCK_WALL = {
  baseY: -BUILT.shifts[1].y,
  x: -BUILT.shifts[1].x,
  z: -BUILT.shifts[1].z,
  half: WALL_HALF,
} as const;
