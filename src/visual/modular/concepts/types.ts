/**
 * PORT-3D-STACK-002 — un concept de Stack est une donnée pure : où vivent les
 * vingt-quatre technologies, ce que deviennent les cubes de l'horloge, comment
 * tout cela se déplie et se lit selon la sélection. La matière (ModularJourney,
 * ClockWall) et le directeur ne connaissent que cette interface, si bien que
 * trois créations très différentes partagent un seul moteur, un seul renderer.
 *
 * Unités : la « cellule » du monogramme (0,3 unité monde). Repère : x à droite,
 * y vers le haut (sol à 0), z vers la caméra.
 */

export type ModuleFinish = 'graphite' | 'alu' | 'accent' | 'glass';
/** `up` ; `flat` couche le bloc au sol ; `front` tourne sa face supérieure vers la caméra ; `east`, `back` et `west` tournent autour de y. */
export type Orient = 'up' | 'flat' | 'front' | 'east' | 'back' | 'west';

/** Forme d'un module (les dimensions sont dans `size`, en cellules). */
export type ShapeSpec =
  | { k: 'box'; cavity?: readonly [number, number] }
  /** Boîtier à broches : `pins` broches de chaque côté long. */
  | { k: 'chip'; pins: number }
  /** Cylindre d'axe y, `rings` gorges. */
  | { k: 'drum'; rings?: number; seg?: number }
  | { k: 'dome'; seg?: number }
  /** Roue dentée d'axe y (PORT-3D-STACK-003) : `teeth` dents de module `module` (cellules), alésage de rayon `bore`. */
  | { k: 'gear'; teeth: number; module: number; bore: number }
  /**
   * Couronne de cubes (PORT-3D-STACK-003-R1), dans le plan xy (axe z) : chaîne
   * de `n` cubes de côté `cube` (cellules) sur le rayon `r`. `body` porte la
   * chaîne et les axes vers l'anneau intérieur, `teeth` les dents, `joint`
   * les articulations (les cubes de la chaîne y manquent aux angles des modules).
   * Angles en degrés ; `pods` : emplacements des modules technologiques.
   */
  | {
      k: 'ring';
      layer: 'body' | 'teeth' | 'joint';
      r: number;
      n: number;
      cube: number;
      pods: readonly number[];
      knuckles: readonly number[];
      /** Axes portés vers l'intérieur (angles, rayon de départ, rayon d'arrivée). */
      pins: readonly number[];
      pinFrom: number;
      pinTo: number;
    }
  /** Secteur d'anneau centré sur +x : rayons r0 à r1, demi-angle `half`, centré sur son centre de masse. */
  | {
      k: 'arc';
      r0: number;
      r1: number;
      half: number;
      form: 'solid' | 'split' | 'rings' | 'ribbed';
    };

export interface PartSpec {
  shape: ShapeSpec;
  /**
   * Boîte de clic invisible (centre et dimensions en cellules, dans le repère
   * du module). Par défaut : la boîte englobante, centrée.
   */
  hit?: {
    center: readonly [number, number, number];
    size: readonly [number, number, number];
  };
  /** Emprise nominale en cellules (largeur, hauteur, profondeur) avant orientation. */
  size: readonly [number, number, number];
  finish: ModuleFinish;
  x: number;
  y: number;
  z: number;
  orient: Orient;
  /** Lacet supplémentaire autour de y, en radians (secteurs d'anneau). */
  yaw: number;
  role: string;
}

/** Module sans technologie (plateau, socle) : il naît lui aussi de l'horloge. */
export interface ExtraSpec extends PartSpec {
  id: string;
}

/** Valeurs de l'exploration déjà lissées par le directeur. */
export interface ConceptState {
  /** Présence du cabinet (0 à 1) et des signaux (cabinet ou lecture par produit). */
  on: number;
  signal: number;
  /** Déploiement de 0 à 1, déjà multiplié par `on`. */
  amount: number;
  /** Famille choisie (0 à 3) et technologie choisie dans la famille (0 à 5, −1 = aucune). */
  selected: number;
  component: number;
  /** Produit lu (indice dans PRODUCT_IDS) ou −1 = tout le système. */
  product: number;
  /** Familles allumées par la lecture par produit (page) ; `null` = toutes. */
  family: readonly boolean[] | null;
  /** Technologies déclarées par le produit lu ; `null` = toutes. */
  techOn: readonly boolean[] | null;
  /** Valeurs auxiliaires lissées propres au concept (voir `auxTargets`). */
  aux: readonly number[];
  /** Largeur et hauteur de la page de lecture, pour les concepts qui s'adaptent au format. */
  compact: boolean;
  /** Temps en secondes, 0 en mouvement réduit (aucune impulsion). */
  time: number;
}

export interface PartStyle {
  /**
   * Orientation complète de la pièce dans le monde (quaternion x, y, z, w),
   * posée avant l'orientation propre : absente = inchangée. Elle naît de
   * l'identité avec l'arrivée de la pièce.
   */
  turn?: readonly [number, number, number, number];
  /** Décalage de position et lacet par rapport au repos. */
  dx: number;
  dy: number;
  dz: number;
  yaw: number;
  /** Atténuation (0 à 1), éclat de l'émissif et part d'accent (0 ou 1). */
  dim: number;
  glow: number;
  accent: number;
}

export interface RigStyle {
  /** Orientation du cube dans le monde (quaternion x, y, z, w) ; absente = alignée sur la grille. */
  turn?: readonly [number, number, number, number];
  x: number;
  y: number;
  z: number;
  /** Échelle du cube de l'horloge (0 = replié). */
  scale: number;
  /** Teinte au repos : 0 ossature sombre, 1 clair (noyau), 2 chaud, 3 froid. */
  tone: number;
  /** Allumage blanc et allumage accent, de 0 à 1. */
  light: number;
  accent: number;
}

export type ConceptId =
  'cube' | 'carte' | 'couches' | 'moteur' | 'mecanisme' | 'modulaire';

export interface SelectionTarget {
  selected: number;
  component: number;
  product: number;
}

export interface StackConcept {
  id: ConceptId;
  /** Vingt-quatre technologies, dans l'ordre de TECH_SLOTS. */
  parts: readonly PartSpec[];
  extras: readonly ExtraSpec[];
  /** Nombre de cubes de l'horloge utilisés (au plus 103 ; le reste se replie). */
  rigCount: number;
  /** Emprise du concept compact, en cellules : demi-largeur, demi-profondeur, hauteur. */
  box: { halfX: number; halfZ: number; height: number };
  /** Emprise supplémentaire quand tout est déplié, en cellules. */
  unfold: { w: number; h: number };
  /** Caméra : pose du chapitre et pose du cabinet. */
  view: {
    yaw: number;
    pitch: number;
    stageYaw: number;
    stagePitch: number;
    /** Part de la scène d'exploration occupée par la matière (0 à 1). */
    fit: number;
    /** Largeur apparente en plus, due à la rotation de la sculpture (multiplie sa largeur de cadrage). */
    widen: number;
  };
  /** Vrai : `part` est appelé à chaque image (pièces qui bougent hors cabinet). */
  live?: boolean;
  part(i: number, s: ConceptState): PartStyle;
  /**
   * Pièces de décor animées (roues qui tournent, couches qui s'écartent) :
   * même style que `part`, appelé à chaque image pour chaque pièce sans
   * technologie. Absent = décor immobile.
   */
  extra?(id: string, s: ConceptState): PartStyle;
  rig(i: number, s: ConceptState): RigStyle;
  /** Cibles lissées de `aux` ; les indices listés dans `auxAngle` suivent le plus court chemin. */
  auxTargets(target: SelectionTarget): number[];
  auxAngle: readonly number[];
  /** Constante de temps du lissage de `aux`, en millisecondes (110 par défaut). */
  auxSmooth?: number;
  /** Lacet supplémentaire de la sculpture entière, déduit de `aux` (0 si elle ne tourne pas d'elle-même). */
  spin(aux: readonly number[]): number;
}
