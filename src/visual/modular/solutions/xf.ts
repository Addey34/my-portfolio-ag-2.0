/**
 * PORT-3D-SOLUTIONS-001-R1 — types partagés de la matière de Solutions.
 *
 * Repère (cellules) : x à droite, y vers le haut, z vers la caméra, origine au
 * centre de la sculpture. Une pièce est un cube (ou un module) dont la boîte a
 * les dimensions `sx`, `sy`, `sz`.
 */
export type ShapeId = 'web' | 'fullstack' | 'experience' | 'backend';
export const SHAPE_IDS: readonly ShapeId[] = [
  'web',
  'fullstack',
  'experience',
  'backend',
];

/** Position, taille, orientation et teinte d'une pièce. */
export interface Xf {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  /** Teinte des cubes du noyau : 0 sombre, 1 clair, 2 chaud, 3 froid. */
  tone: number;
  /** Éclat émissif de 0 à 1. */
  glow: number;
}

export const newXf = (): Xf => ({
  x: 0,
  y: 0,
  z: 0,
  sx: 0,
  sy: 0,
  sz: 0,
  qx: 0,
  qy: 0,
  qz: 0,
  qw: 1,
  tone: 0,
  glow: 0,
});

/**
 * Place d'une pièce : `t` est l'horloge (secondes), `w` l'avancement de la
 * construction de la configuration, de 0 (matière au repos dans le magasin) à 1
 * (réalisation terminée, bras en position de repos).
 */
export type Place = (t: number, o: Xf, w: number) => void;

/** Diagnostic d'une pose du constructeur (tests et preuves) : précision de saisie de chaque main. */
export interface Probe {
  /** Écart (cellules) entre la position voulue du poignet et celle que le bras atteint. */
  miss: [number, number];
  /** Vrai quand la main porte ou tient une pièce. */
  holding: [boolean, boolean];
  /** Paquet tenu par chaque main (indice dans le scénario), −1 si la main est libre. */
  held: [number, number];
  /** Position voulue du poignet de chaque main (cellules) : points de saisie pour le diagnostic. */
  want: [[number, number, number], [number, number, number]];
}

/** Nature d'une pièce du constructeur, pour la validation mécanique et le diagnostic. */
export type Role =
  | { c: 'ring' }
  | {
      c: 'arm';
      side: 0 | 1;
      part: 'seg' | 'finger' | 'palm' | 'shoulder' | 'elbow' | 'wrist';
      link?: number;
      idx?: number;
    }
  | { c: 'piece'; chunk: number; member: number };

/**
 * Plan précalculé d'une réalisation : angles de pivot du coude et de lacet de la
 * pince par avancement, pour chaque bras. Ces tables sont le résultat des
 * programmations dynamiques (≈ 80 % du coût de compilation) ; elles sont générées
 * hors ligne (`plans.generated.ts`) et rejouées à l'identique. `sig` est la
 * signature géométrique du scénario : si elle ne correspond plus, le plan est
 * ignoré et recalculé, jamais appliqué à tort.
 */
export interface PlanTables {
  sig: number;
  psi: [number[], number[]];
  theta: [number[], number[]];
}

export interface Layout {
  id: ShapeId;
  /** Durée de la construction complète (ms) : chaque prestation a son rythme. */
  duration: number;
  /** Diagnostic de la pose à l'avancement `w`. */
  probe: (w: number) => Probe;
  /** Lacet et tangage de la sculpture entière, pour que la forme se lise. */
  view: { yaw: number; pitch: number };
  /** Emprise de cadrage (cellules). */
  extent: { w: number; h: number };
  /** Cubes par finition : graphite, alu, accent. */
  g: Place[];
  a: Place[];
  o: Place[];
  /** Modules à cavité (jusqu'à 24) et cubes du noyau (jusqu'à 64). */
  pods: Place[];
  core: Place[];
  /** Rôle de chaque pièce, dans le même ordre que les listes ci-dessus. */
  roles: Record<'g' | 'a' | 'o' | 'pod' | 'core', Role[]>;
  /** Plan de coudes et de pinces de cette réalisation (précalculable, voir `PlanTables`). */
  plan: PlanTables;
  /** Fenêtres d'avancement de chaque geste des mains (diagnostic et planification hors ligne). */
  windows: {
    side: 0 | 1;
    chunk: number;
    a0: number;
    pick: number;
    place: number;
    end: number;
  }[];
}
