import type { PieceId } from './story';

/**
 * Mise en place du parcours : où se pose chaque sculpture selon l'écran.
 * Module pur, en pixels CSS ; aucune lecture du DOM ni de Three.js.
 *
 * - `column` : à partir de 981 px de large, colonne fixe à droite du texte ;
 * - `side` : téléphone tenu en paysage, colonne réduite à droite ;
 * - `band` : tout le reste. La page réserve une bande au-dessus de chaque
 *   chapitre et la toile, ancrée à la page, défile avec elle.
 */
export type Arrangement = 'column' | 'side' | 'band';

export const COLUMN_MIN_WIDTH = 981;
/** Sculpture au-dessus ou à côté d'un texte resserré : les mêmes seuils dans les feuilles de style. */
export const COMPACT = '(max-width: 980px)';
/** Largeur à partir de laquelle le studio (sol, cyclorama) a la place d'exister. */
export const STUDIO_MIN_WIDTH = 1200;

/** Caméra unique du moteur : champ vertical (degrés) et recul. */
export const CAMERA_FOV = 42;
export const CAMERA_DISTANCE = 15;
/** Hauteur du monde visible au plan des sculptures. */
const VISIBLE_HEIGHT =
  2 * CAMERA_DISTANCE * Math.tan((CAMERA_FOV * Math.PI) / 360);

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** Centre et rayon d'une sculpture, en pixels de l'écran de référence. */
export interface Spot {
  x: number;
  y: number;
  radius: number;
}

export interface StageFrame {
  arrangement: Arrangement;
  studio: boolean;
  /** Écran de référence, celui que voit la caméra. */
  width: number;
  height: number;
  /** Partie de cet écran couverte par la toile. */
  left: number;
  top: number;
  canvasWidth: number;
  canvasHeight: number;
}

export function arrangementOf(width: number, height: number): Arrangement {
  if (width >= COLUMN_MIN_WIDTH) return 'column';
  return width >= 640 && height <= 520 ? 'side' : 'band';
}

const clamp = (value: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, value));

/** Hauteur réservée au-dessus d'un chapitre : la valeur de `--journey-band`. */
export const bandHeight = (height: number): number =>
  clamp(0.3 * height, 100, 320);
/** Débord de la toile de part et d'autre de la bande : la valeur de `#world-3d`. */
const BAND_MARGIN = 55;
/** Bandeau fixe au-dessus de la bande, et respiration avant le texte. */
export const BAND_HEADER = 64;
export const BAND_GAP = 24;

/** Toile au plus juste : le studio remplit l'écran, sinon seule la zone de la sculpture est dessinée. */
export function stageFrame(width: number, height: number): StageFrame {
  const arrangement = arrangementOf(width, height);
  const studio = width >= STUDIO_MIN_WIDTH;
  if (arrangement === 'band') {
    const band = bandHeight(height);
    return {
      arrangement,
      studio,
      width,
      height,
      left: 0,
      top: BAND_HEADER - BAND_MARGIN,
      canvasWidth: width,
      canvasHeight: band + 2 * BAND_MARGIN,
    };
  }
  const left = studio ? 0 : Math.round(width / 2);
  return {
    arrangement,
    studio,
    width,
    height,
    left,
    top: 0,
    canvasWidth: width - left,
    canvasHeight: height,
  };
}

interface Proportion {
  /** Rayon maximal, en part de la largeur et de la hauteur de l'écran. */
  w: number;
  h: number;
  /** Décalage au-dessus du centre de l'écran, en part de la hauteur. */
  lift: number;
  /** Centre, en part de la largeur, pour les formes qui débordent vers le texte. */
  x?: number;
}

/** Centre commun des sculptures, en part de la largeur. */
const CENTER = { column: 0.76, side: 0.775 } as const;
/** Bord droit de la colonne de lecture : la valeur de `--lecture` sous 1440 px. */
export const READING_EDGE = 0.57;

const COLUMN: Record<PieceId, Proportion> = {
  top: { w: 0.159, h: 0.28, lift: 0.035 },
  intro: { w: 0.14, h: 0.28, lift: 0.035 },
  stack: { w: 0.168, h: 0.304, lift: 0.057 },
  freelance: { w: 0.138, h: 0.28, lift: 0.035 },
  'projects-intro': { w: 0.172, h: 0.27, lift: 0.045 },
  galaxy: { w: 0.188, h: 0.304, lift: 0.035, x: 0.777 },
  ludora: { w: 0.172, h: 0.27, lift: 0.045 },
  magnotes: { w: 0.172, h: 0.27, lift: 0.045 },
  imagegeneratorlocal: { w: 0.18, h: 0.29, lift: 0.035, x: 0.78 },
  opensource: { w: 0.172, h: 0.29, lift: 0.035, x: 0.795 },
  contact: { w: 0.183, h: 0.33, lift: -0.023 },
};

const SIDE: Record<PieceId, Proportion> = {
  top: { w: 0.15, h: 0.3, lift: 0.02 },
  intro: { w: 0.166, h: 0.317, lift: 0.015 },
  stack: { w: 0.166, h: 0.32, lift: 0.015 },
  freelance: { w: 0.146, h: 0.28, lift: 0.02 },
  'projects-intro': { w: 0.161, h: 0.302, lift: 0.045 },
  galaxy: { w: 0.166, h: 0.32, lift: 0.015 },
  ludora: { w: 0.161, h: 0.302, lift: 0.045 },
  magnotes: { w: 0.161, h: 0.302, lift: 0.045 },
  imagegeneratorlocal: { w: 0.19, h: 0.345, lift: 0.01, x: 0.795 },
  opensource: { w: 0.166, h: 0.33, lift: 0.01, x: 0.793 },
  contact: { w: 0.2, h: 0.36, lift: -0.04 },
};

/** Place réservée par la page à une sculpture, en pixels de la page. */
export interface Slot {
  top: number;
  bottom: number;
}

/**
 * Étendue d'une sculpture de rayon 1 dans ses poses de lecture : vers le texte,
 * en hauteur, puis vers le bord de l'écran quand elle n'est pas symétrique.
 * Les fines pointes mobiles (trotteuse, bras, étoiles) passent dans la marge.
 */
export const REACH: Record<
  PieceId,
  readonly [text: number, height: number, edge?: number]
> = {
  top: [1.13, 0.7],
  intro: [1.02, 1.02],
  stack: [1.02, 0.92],
  freelance: [1.16, 1.18],
  'projects-intro': [1.02, 1],
  galaxy: [1.1, 0.92],
  ludora: [1.03, 0.98],
  magnotes: [1.03, 0.98],
  imagegeneratorlocal: [1.27, 0.89, 0.87],
  opensource: [1.22, 0.79, 1.15],
  contact: [0.96, 0.66],
};

/** Rayon d'une sculpture en bande : la plus grande qui tient entière dans sa place. */
function bandRadius(
  piece: PieceId,
  width: number,
  height: number,
  slot: Slot | undefined
): number {
  const [x, y] = REACH[piece];
  const band = bandHeight(height);
  const free = slot ? slot.bottom - slot.top : band;
  return Math.min(
    (width - 24) / 2 / x,
    Math.min(free, band + 2 * BAND_MARGIN - 8) / 2 / y
  );
}

/** Position de repos d'une sculpture sur l'écran de référence. */
export function restSpot(piece: PieceId, frame: StageFrame, slot?: Slot): Spot {
  const { width, height, arrangement } = frame;
  if (arrangement === 'band') {
    return {
      x: width / 2,
      y: frame.top + frame.canvasHeight / 2,
      radius: bandRadius(piece, width, height, slot),
    };
  }
  const { w, h, lift, x } = (arrangement === 'column' ? COLUMN : SIDE)[piece];
  return {
    x: width * (x ?? CENTER[arrangement]),
    y: height * (0.5 - lift),
    radius: Math.min(width * w, height * h),
  };
}

/** Pixels CSS par unité du monde, au plan des sculptures. */
export const pixelsPerUnit = (frame: StageFrame): number =>
  frame.height / VISIBLE_HEIGHT;

/** Position du monde d'un point de l'écran de référence. */
export function toWorld(
  frame: StageFrame,
  x: number,
  y: number
): { x: number; y: number } {
  const unit = pixelsPerUnit(frame);
  return {
    x: (x - frame.width / 2) / unit,
    y: (frame.height / 2 - y) / unit,
  };
}
