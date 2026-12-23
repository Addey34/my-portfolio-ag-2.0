import type { ExplorationState } from './explorationState';

export type VisualScene =
  | 'identity'
  | 'stack'
  | 'solutions'
  | 'selection'
  | 'galaxy'
  | 'ludora'
  | 'magnotes'
  | 'studies'
  | 'opensource'
  | 'contact';

/** État visuel partagé : écrit par `VisualDirector`, lu par la scène 3D et l'interface. */
export interface VisualState {
  /** Univers du chapitre au centre de l'écran. */
  scene: VisualScene;
  /** Accent de l'univers actif. */
  accent: string;
  /** Réglages de la vue 3D ouverte par le visiteur. */
  exploration: Readonly<ExplorationState>;
}
