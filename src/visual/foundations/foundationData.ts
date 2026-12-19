import type { VisualScene } from '@/visual/types';

/**
 * Emprise réelle de chaque création dans le repère du monde, à l'échelle 1
 * (mesurée sur le candidat FINAL, Chromium, 9 chapitres : voir
 * `mesures-objets-bureau.json`). Elle permet de normaliser la taille à l'écran
 * et de poser le sol sous la création, sans reconstruire les objets.
 */
export interface ObjectMeasure {
  top: number;
  bottom: number;
  diameter: number;
}

export const OBJECTS: Readonly<Record<VisualScene, ObjectMeasure>> = {
  identity: { top: 2.02, bottom: -1.98, diameter: 2.8 },
  stack: { top: 1.5, bottom: -1.43, diameter: 2.83 },
  solutions: { top: 1.59, bottom: -1.64, diameter: 1.54 },
  selection: { top: 1.74, bottom: -1.76, diameter: 1.9 },
  galaxy: { top: 2.11, bottom: -2.23, diameter: 4.31 },
  ludora: { top: 1.48, bottom: -1.48, diameter: 3.44 },
  magnotes: { top: 0.91, bottom: -1.3, diameter: 2.3 },
  studies: { top: 1.48, bottom: -1.32, diameter: 1.4 },
  contact: { top: 1.62, bottom: -0.18, diameter: 3.0 },
};

/**
 * Taille cible de la création à l'écran : en unités du monde (hauteur visible
 * 11,5) sur bureau, en fraction de la hauteur de la bande de scène en portrait.
 */
export const TARGET_SIZE_DESKTOP: Readonly<Record<VisualScene, number>> = {
  identity: 7.6,
  stack: 6.6,
  solutions: 6.6,
  selection: 6.6,
  galaxy: 7.8,
  ludora: 7.2,
  magnotes: 6.6,
  studies: 6.8,
  contact: 6.0,
};

/**
 * Largeur maximale de l'emprise à l'écran, en unités du monde : la création
 * reste dans sa colonne et ne recouvre jamais le texte voisin.
 */
export const MAX_WIDTH_DESKTOP: Readonly<Record<VisualScene, number>> = {
  identity: 5.0,
  stack: 5.0,
  solutions: 5.0,
  selection: 5.0,
  galaxy: 7.4,
  ludora: 6.6,
  magnotes: 5.0,
  studies: 5.0,
  contact: 5.4,
};

export const TARGET_SIZE_MOBILE: Readonly<Record<VisualScene, number>> = {
  identity: 0.64,
  stack: 0.6,
  solutions: 0.6,
  selection: 0.6,
  galaxy: 0.68,
  ludora: 0.64,
  magnotes: 0.6,
  studies: 0.6,
  contact: 0.6,
};

/**
 * Profils de signal repris de `SignalField.ts` (intention d'origine du champ
 * de points et de lignes) : chaque chapitre dose courbes, grille, orbites,
 * liens et convergence. Ici ils pilotent un champ 3D au lieu d'un Canvas 2D.
 */
export interface SignalProfile {
  curve: number;
  grid: number;
  orbit: number;
  links: number;
  convergence: number;
  flow: number;
}

export const SIGNAL_PROFILES: Readonly<Record<VisualScene, SignalProfile>> = {
  identity: { curve: 1, grid: 0, orbit: 0, links: 0, convergence: 0, flow: 0 },
  stack: {
    curve: 0.72,
    grid: 0.08,
    orbit: 0,
    links: 0.28,
    convergence: 0,
    flow: 0.16,
  },
  solutions: {
    curve: 0.58,
    grid: 0.12,
    orbit: 0.05,
    links: 0.38,
    convergence: 0.08,
    flow: 0.32,
  },
  selection: {
    curve: 0.32,
    grid: 0,
    orbit: 0.34,
    links: 0.44,
    convergence: 0.18,
    flow: 0.12,
  },
  galaxy: { curve: 0.22, grid: 0, orbit: 1, links: 0, convergence: 0, flow: 0 },
  ludora: {
    curve: 0.08,
    grid: 1,
    orbit: 0.08,
    links: 0.18,
    convergence: 0,
    flow: 0.25,
  },
  magnotes: {
    curve: 0.38,
    grid: 0.2,
    orbit: 0,
    links: 1,
    convergence: 0,
    flow: 0.42,
  },
  studies: {
    curve: 0.45,
    grid: 0.12,
    orbit: 0.2,
    links: 0.35,
    convergence: 0.18,
    flow: 0.12,
  },
  contact: {
    curve: 0.5,
    grid: 0,
    orbit: 0,
    links: 0.22,
    convergence: 1,
    flow: 0.12,
  },
};

/**
 * Rail de caméra de la proposition C : une pose par chapitre, interpolée au
 * rythme des raccords. Les angles sont en degrés ; `sweep` ajoute un balayage
 * lié à la progression du chapitre. Tout dépend du défilement seul : la caméra
 * revient donc exactement sur ses pas.
 */
export interface CameraPose {
  azimuth: number;
  elevation: number;
  dolly: number;
  sweep: number;
}

export const CAMERA_RAIL: Readonly<Record<VisualScene, CameraPose>> = {
  identity: { azimuth: -3, elevation: 3.2, dolly: -0.6, sweep: 0 },
  stack: { azimuth: 7, elevation: 8.5, dolly: 0, sweep: 0 },
  solutions: { azimuth: -6, elevation: 6, dolly: 0, sweep: 0 },
  selection: { azimuth: 0, elevation: 5, dolly: -0.4, sweep: 0 },
  galaxy: { azimuth: -3, elevation: 5.5, dolly: -0.3, sweep: 9 },
  ludora: { azimuth: -4, elevation: 4.5, dolly: 0, sweep: 7 },
  magnotes: { azimuth: 2, elevation: 4.5, dolly: 0.4, sweep: -1.8 },
  studies: { azimuth: 5, elevation: 5, dolly: 0, sweep: -4 },
  contact: { azimuth: 0, elevation: 2.5, dolly: -0.9, sweep: 0 },
};
