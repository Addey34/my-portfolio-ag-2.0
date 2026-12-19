import { Path, Shape, Vector2 } from 'three';

/**
 * Géométrie 2D du monogramme AG, partagée par les concepts du Hero.
 * Tout est construit à partir de paramètres : aucune police, aucun fichier.
 * Repère : x vers la droite, y vers le haut, origine au centre du monogramme.
 */

export const GLYPH_HEIGHT = 3.4;
/** Largeur du A et du G, puis écart entre les deux lettres. */
export const A_HALF_FOOT = 1.2;
export const G_RX = 1.3;
export const G_RY = GLYPH_HEIGHT / 2;
export const LETTER_GAP = 0.14;
/** Abscisse du centre de chaque lettre dans le monogramme centré. */
const TOTAL_WIDTH = 2 * A_HALF_FOOT + LETTER_GAP + 2 * G_RX;
export const A_CENTER_X = -TOTAL_WIDTH / 2 + A_HALF_FOOT;
export const G_CENTER_X = TOTAL_WIDTH / 2 - G_RX;
export const MONOGRAM_WIDTH = TOTAL_WIDTH;

const DEG = Math.PI / 180;

export interface AOutline {
  outer: Vector2[];
  counter: Vector2[];
}

/** Contour du A : jambes inclinées, traverse, contreforme triangulaire. */
export function outlineA(
  height = GLYPH_HEIGHT,
  halfFoot = A_HALF_FOOT,
  halfApex = 0.22,
  stroke = 0.56
): AOutline {
  const top = height / 2;
  const bottom = -height / 2;
  const slope = (halfFoot - halfApex) / height;
  // Bord intérieur de la jambe gauche : x = -halfFoot + stroke + (y - bottom) * slope.
  const innerLeft = (y: number): number =>
    -halfFoot + stroke + (y - bottom) * slope;
  const barBottom = bottom + 0.2 * height;
  const barTop = barBottom + 0.14 * height;
  // Sommet de la contreforme : là où les deux bords intérieurs se rejoignent.
  const counterApex = bottom + (halfFoot - stroke) / slope;
  const outer = [
    new Vector2(-halfFoot, bottom),
    new Vector2(-halfApex, top),
    new Vector2(halfApex, top),
    new Vector2(halfFoot, bottom),
    new Vector2(halfFoot - stroke, bottom),
    new Vector2(-innerLeft(barBottom), barBottom),
    new Vector2(innerLeft(barBottom), barBottom),
    new Vector2(innerLeft(bottom), bottom),
  ];
  const counter = [
    new Vector2(0, counterApex),
    new Vector2(innerLeft(barTop), barTop),
    new Vector2(-innerLeft(barTop), barTop),
  ];
  return { outer, counter };
}

/** Forme extrudable du A (contour plein avec sa contreforme). */
export function shapeA(): Shape {
  const { outer, counter } = outlineA();
  const shape = new Shape(outer);
  shape.holes.push(new Path(counter));
  return shape;
}

/**
 * Forme extrudable du G : anneau elliptique ouvert en haut à droite, barre
 * rentrante et empattement droit. L'ouverture est coupée radialement.
 */
export function shapeG(
  rx = G_RX,
  ry = G_RY,
  stroke = 0.58,
  gapAngle = 38
): Shape {
  const rxi = rx - stroke;
  const ryi = ry - stroke * 1.05;
  const barTop = 0.5;
  const shape = new Shape();
  const start = gapAngle * DEG;
  shape.moveTo(Math.cos(start) * rx, Math.sin(start) * ry);
  shape.absellipse(0, 0, rx, ry, start, Math.PI * 2, false, 0);
  shape.lineTo(rx, barTop);
  shape.lineTo(0.12, barTop);
  shape.lineTo(0.12, 0);
  shape.lineTo(rxi, 0);
  shape.absellipse(0, 0, rxi, ryi, 0, start - Math.PI * 2, true, 0);
  shape.closePath();
  return shape;
}

export interface StrokeSample {
  x: number;
  y: number;
  /** Tangente unitaire dans le plan. */
  tx: number;
  ty: number;
  /** Position normalisée le long du trait, de 0 à 1. */
  u: number;
}

export interface Stroke {
  name: 'a-left' | 'a-right' | 'a-bar' | 'g-arc' | 'g-bar';
  /** Largeur du trait, perpendiculaire à sa trajectoire. */
  width: number;
  length: number;
  sample(u: number): StrokeSample;
}

function lineStroke(
  name: Stroke['name'],
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): Stroke {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const tx = (x1 - x0) / length;
  const ty = (y1 - y0) / length;
  return {
    name,
    width,
    length,
    sample: (u) => ({
      x: x0 + (x1 - x0) * u,
      y: y0 + (y1 - y0) * u,
      tx,
      ty,
      u,
    }),
  };
}

/**
 * Trajectoires médianes du monogramme paramétrique : deux jambes, une
 * traverse, la spirale elliptique du G et sa barre. Chaque trait est une
 * courbe paramétrée sur laquelle le concept B pose ses éléments.
 */
export function monogramStrokes(): Stroke[] {
  const halfFoot = A_HALF_FOOT - 0.23;
  const halfApex = 0.2;
  const top = GLYPH_HEIGHT / 2 - 0.03;
  const bottom = -GLYPH_HEIGHT / 2 + 0.03;
  const ax = A_CENTER_X;
  const barY = bottom + 0.3 * GLYPH_HEIGHT;
  const legSlope = (halfFoot - halfApex) / (top - bottom);
  const legAt = (y: number): number => halfApex + (top - y) * legSlope;
  const strokes: Stroke[] = [
    lineStroke('a-left', 0.44, ax - halfFoot, bottom, ax - halfApex, top),
    lineStroke('a-right', 0.44, ax + halfFoot, bottom, ax + halfApex, top),
    lineStroke(
      'a-bar',
      0.46,
      ax - legAt(barY) + 0.1,
      barY,
      ax + legAt(barY) - 0.1,
      barY
    ),
  ];
  const rx = G_RX - 0.29;
  const ry = G_RY - 0.3;
  const a0 = 38 * DEG;
  const a1 = 2 * Math.PI;
  const sweep = a1 - a0;
  const gx = G_CENTER_X;
  const arcLength = Math.PI * (rx + ry) * (sweep / (2 * Math.PI)) * 1.0;
  strokes.push({
    name: 'g-arc',
    width: 0.5,
    length: arcLength,
    sample: (u) => {
      const angle = a0 + sweep * u;
      const dx = -Math.sin(angle) * rx;
      const dy = Math.cos(angle) * ry;
      const norm = Math.hypot(dx, dy);
      return {
        x: gx + Math.cos(angle) * rx,
        y: Math.sin(angle) * ry,
        tx: dx / norm,
        ty: dy / norm,
        u,
      };
    },
  });
  strokes.push(lineStroke('g-bar', 0.5, gx + rx + 0.02, 0.25, gx + 0.02, 0.25));
  return strokes;
}

/** Cellule d'un module du monogramme modulaire, en unités de grille. */
export interface ModuleCell {
  id: string;
  letter: 'A' | 'G';
  x: number;
  y: number;
  w: number;
  h: number;
  /** Décalage de profondeur en unités de grille : relief du monogramme. */
  layer: number;
  finish: 'graphite' | 'alu' | 'accent';
}

/**
 * Découpe rectiligne du A et du G en pièces indépendantes (grille de 10 de
 * haut ; 8 de large pour le A, 7 pour le G). Les jambes du A montent en
 * escalier, un pas de 0,6 par étage : la diagonale est lue sans être dessinée.
 * Les pièces ne se touchent pas : un jeu les sépare, chacune garde sa matière.
 */
export const MODULE_CELLS: readonly ModuleCell[] = [
  {
    id: 'a-left-0',
    letter: 'A',
    x: 0,
    y: 0,
    w: 2,
    h: 2.5,
    layer: 1,
    finish: 'graphite',
  },
  {
    id: 'a-left-1',
    letter: 'A',
    x: 0.6,
    y: 2.5,
    w: 2,
    h: 2.5,
    layer: 0,
    finish: 'alu',
  },
  {
    id: 'a-left-2',
    letter: 'A',
    x: 1.2,
    y: 5,
    w: 2,
    h: 2.5,
    layer: 1,
    finish: 'graphite',
  },
  {
    id: 'a-right-0',
    letter: 'A',
    x: 6,
    y: 0,
    w: 2,
    h: 2.5,
    layer: 0,
    finish: 'graphite',
  },
  {
    id: 'a-right-1',
    letter: 'A',
    x: 5.4,
    y: 2.5,
    w: 2,
    h: 2.5,
    layer: 1,
    finish: 'graphite',
  },
  {
    id: 'a-right-2',
    letter: 'A',
    x: 4.8,
    y: 5,
    w: 2,
    h: 2.5,
    layer: 0,
    finish: 'alu',
  },
  {
    id: 'a-cap',
    letter: 'A',
    x: 1.8,
    y: 7.5,
    w: 4.4,
    h: 2.5,
    layer: 1,
    finish: 'graphite',
  },
  {
    id: 'a-bar',
    letter: 'A',
    x: 2.8,
    y: 3,
    w: 2.4,
    h: 1.8,
    layer: 2,
    finish: 'accent',
  },
  {
    id: 'g-top-a',
    letter: 'G',
    x: 0,
    y: 8,
    w: 4,
    h: 2,
    layer: 1,
    finish: 'alu',
  },
  {
    id: 'g-top-b',
    letter: 'G',
    x: 4.2,
    y: 8,
    w: 2.8,
    h: 2,
    layer: 1,
    finish: 'graphite',
  },
  {
    id: 'g-left-high',
    letter: 'G',
    x: 0,
    y: 5.2,
    w: 2,
    h: 2.6,
    layer: 1,
    finish: 'graphite',
  },
  {
    id: 'g-left-low',
    letter: 'G',
    x: 0,
    y: 2.2,
    w: 2,
    h: 2.8,
    layer: 1,
    finish: 'graphite',
  },
  {
    id: 'g-bottom-a',
    letter: 'G',
    x: 0,
    y: 0,
    w: 4,
    h: 2,
    layer: 1,
    finish: 'graphite',
  },
  {
    id: 'g-bottom-b',
    letter: 'G',
    x: 4.2,
    y: 0,
    w: 2.8,
    h: 2,
    layer: 1,
    finish: 'alu',
  },
  {
    id: 'g-stem',
    letter: 'G',
    x: 5,
    y: 2.2,
    w: 2,
    h: 1.8,
    layer: 1,
    finish: 'graphite',
  },
  {
    id: 'g-bar',
    letter: 'G',
    x: 2.8,
    y: 4.2,
    w: 4.2,
    h: 1.8,
    layer: 2,
    finish: 'accent',
  },
];

/** Dimensions de la grille complète, en unités de grille. */
export const MODULE_GRID = {
  aWidth: 8,
  gWidth: 7,
  gapBetween: 1.6,
  width: 8 + 1.6 + 7,
  height: 10,
};
