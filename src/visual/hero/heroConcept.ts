import type { Color, Group, Texture } from 'three';

/**
 * Contrat commun des concepts du Hero (PORT-3D-HERO-001). Un concept est un
 * groupe Three.js centré sur l'origine, à l'échelle du monde, qui sait se
 * construire (`open`), se défaire (`disperse`) et réagir au pointeur. Le
 * directeur le pose, le dimensionne et décide quand il est visible.
 */
export interface HeroConceptFrame {
  /** Avancement de l'ouverture, de 0 (rien) à 1 (monogramme complet). */
  open: number;
  /** Défaite vers le chapitre suivant, de 0 (intact) à 1 (disparu). */
  disperse: number;
  /** Temps en secondes, figé à 0 en mouvement réduit. */
  time: number;
  pointerX: number;
  pointerY: number;
  animated: boolean;
  compact: boolean;
}

export interface HeroConceptContext {
  envMap: Texture | null;
  accent: Color;
  compact: boolean;
}

export interface HeroConcept {
  readonly group: Group;
  /** Emprise locale utile à la mise en page : largeur et hauteur du monogramme. */
  readonly width: number;
  readonly height: number;
  update(frame: HeroConceptFrame): void;
  dispose(): void;
}

export type HeroConceptId = 'sculpture' | 'parametric' | 'modular';

export const clamp01 = (value: number): number =>
  Math.max(0, Math.min(1, value));
export const smooth = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (value: number): number =>
  1 - (1 - clamp01(value)) ** 3;
export const easeOutBack = (value: number): number => {
  const t = clamp01(value) - 1;
  return 1 + 2.4 * t * t * t + 1.4 * t * t;
};
export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;
