/**
 * Avancement du parcours modulaire en fonction du défilement.
 *
 * Aucun écouteur : la fonction est appelée par le ticker unique avec la
 * position courante. Chaque transformation se joue dans une fenêtre de
 * défilement proportionnelle au viewport, qui commence quand le chapitre
 * suivant entre et s'achève avant que son titre ne atteigne le haut : entre
 * deux fenêtres l'ouvrage reste stable, le temps de lire.
 */
export interface JourneySections {
  /** Haut de l'Approche, de la Stack et de Solutions, en coordonnées de la page. */
  introTop: number;
  stackTop: number;
  offersTop: number;
  /** Haut de Sélection (chapitre suivant Solutions) ; absent = pas de repli de Solutions. */
  selectionTop?: number;
  /** Haut de Galaxy (premier projet) : la composition de Sélection s'y replie ; absent = pas de départ. */
  galaxyTop?: number;
  /** Haut de Ludora (chapitre suivant Galaxy) : la composition de Galaxy s'y replie ; absent = pas de départ. */
  ludoraTop?: number;
  /** Haut de MagNotes (chapitre suivant Ludora) : la salle des règles s'y replie ; absent = pas de départ. */
  magnotesTop?: number;
  /** Haut des études (chapitre suivant MagNotes) : le moteur de projections y devient l'atelier de calcul d'AIGen ; absent = pas de départ. */
  studiesTop?: number;
  /** Haut de SiteGuardian (carte suivant AIGen) : l'atelier de calcul y devient le portique de vérification ; absent = pas de départ. */
  siteguardianTop?: number;
  /** Haut de Contact (chapitre suivant les études) : le portique de vérification s'y replie en dossier ; absent = pas de départ. */
  contactTop?: number;
}

/** Fenêtre de transformation, en hauteurs de viewport avant le haut du chapitre cible. */
export const WINDOW_START = 0.88;
export const WINDOW_END = 0.22;

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const smooth = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

function windowOf(
  scrollY: number,
  viewport: number,
  top: number,
  start = WINDOW_START,
  end = WINDOW_END
): number {
  const from = top - start * viewport;
  const to = top - end * viewport;
  return smooth((scrollY - from) / Math.max(1, to - from));
}

export interface JourneyProgress {
  /** 0 = Hero, 1 = Approche, 2 = Stack. */
  journey: number;
  /** Repli vers Solutions : 0 (Stack intacte) à 1 (repliée). */
  exit: number;
}

export function journeyProgress(
  scrollY: number,
  viewport: number,
  sections: JourneySections
): JourneyProgress {
  return {
    journey:
      windowOf(scrollY, viewport, sections.introTop) +
      windowOf(scrollY, viewport, sections.stackTop),
    exit: windowOf(scrollY, viewport, sections.offersTop, 0.8, 0.3),
  };
}

/**
 * Solutions modulaire (PORT-3D-SOLUTIONS-001) : la matière se reconfigure de la
 * Stack vers la forme de Solutions pendant que le chapitre entre, puis se
 * réorganise en composition de Sélection quand ce dernier arrive, puis se replie sur Galaxy. Même fenêtre que les autres
 * chapitres : entre deux fenêtres, la forme reste stable le temps de lire.
 */
export function solutionsProgress(
  scrollY: number,
  viewport: number,
  sections: JourneySections,
  narrow = false
): {
  build: number;
  exit: number;
  leave: number;
  depart: number;
  dep2: number;
  dep3: number;
  dep4: number;
  dep5: number;
} {
  return {
    build: windowOf(scrollY, viewport, sections.offersTop),
    exit: sections.selectionTop
      ? windowOf(
          scrollY,
          viewport,
          sections.selectionTop,
          narrow ? 1.2 : 0.8,
          0.3
        )
      : 0,
    // Même fenêtre que le raccord Sélection → Galaxy du monde (60 % → 18 % du viewport).
    leave: sections.galaxyTop
      ? windowOf(scrollY, viewport, sections.galaxyTop, 0.6, 0.18)
      : 0,
    // Galaxy → Ludora : même fenêtre que le raccord du monde (82 % → 18 % du viewport avant Ludora).
    depart: sections.ludoraTop
      ? windowOf(scrollY, viewport, sections.ludoraTop, 0.82, 0.18)
      : 0,
    // Ludora → MagNotes : même fenêtre que le raccord du monde (82 % → 18 % du viewport avant MagNotes).
    dep2: sections.magnotesTop
      ? windowOf(scrollY, viewport, sections.magnotesTop, 0.82, 0.18)
      : 0,
    // MagNotes → AIGen : même fenêtre que le raccord du monde (82 % → 18 % du viewport avant les études).
    dep3: sections.studiesTop
      ? windowOf(scrollY, viewport, sections.studiesTop, 0.82, 0.18)
      : 0,
    // AIGen → SiteGuardian : la matière de l'atelier devient le portique de vérification (82 % → 18 % avant la carte).
    dep4: sections.siteguardianTop
      ? windowOf(scrollY, viewport, sections.siteguardianTop, 0.82, 0.18)
      : 0,
    // SiteGuardian → Contact : le site s'aplatit en dossier puis se replie (82 % → 18 % avant Contact).
    dep5: sections.contactTop
      ? windowOf(scrollY, viewport, sections.contactTop, 0.82, 0.18)
      : 0,
  };
}
