/**
 * Composition responsive du Hero contemporain (PORT-3D-HERO-001-R1).
 *
 * Le monogramme ne dépend plus d'une bande fixée au viewport : il prend la
 * place que la mise en page éditoriale lui laisse réellement, mesurée sur le
 * bloc de texte du Hero. Ce module est pur (aucun accès au DOM ni à Three.js)
 * pour que la règle de placement reste testable.
 */

/** Largeur à partir de laquelle le studio (sol, cyclorama) a la place d'exister. */
export const STUDIO_MIN_WIDTH = 1200;

export type HeroProfile = 'studio' | 'editorial';

/** Studio sur grand écran ; en dessous, le monogramme se pose sans décor visible. */
export function pickProfile(width: number): HeroProfile {
  return width >= STUDIO_MIN_WIDTH ? 'studio' : 'editorial';
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface LayoutInput {
  /** Taille du viewport en pixels CSS. */
  width: number;
  height: number;
  /** Bloc de texte du Hero, en coordonnées de la page au repos (défilement 0). */
  content: Box;
  /** Bas de la barre de contrôles fixe (HUD), en pixels. */
  header: number;
}

export type PlacementMode = 'column' | 'above';

/** Zone libre allouée au monogramme, en pixels du viewport. */
export interface Placement {
  mode: PlacementMode;
  box: Box;
}

/** Marge de sécurité autour du monogramme : proportionnelle, bornée. */
function margin(width: number, height: number): number {
  return Math.max(12, Math.min(28, 0.04 * Math.min(width, height)));
}

/**
 * Choisit où poser le monogramme :
 * - `column` : le texte laisse une vraie colonne libre à droite (tablette
 *   paysage) ; le monogramme y est centré verticalement ;
 * - `above` : sinon (mobile, tablette portrait) il occupe l'espace entre les
 *   contrôles et le haut du texte, comme le médaillon d'origine.
 */
export function placeMonogram(input: LayoutInput): Placement {
  const { width, height, content, header } = input;
  const m = margin(width, height);
  const rightFree = width - content.right;
  const landscape = width / Math.max(1, height) >= 1.15;
  if (landscape && rightFree >= Math.max(260, 0.28 * width)) {
    return {
      mode: 'column',
      box: {
        left: content.right + m,
        right: width - m,
        top: Math.max(header + m, 0.14 * height),
        bottom: 0.86 * height,
      },
    };
  }
  const top = header + m;
  // Pas de place : une zone minimale reste réservée plutôt qu'un monogramme invisible.
  const bottom = Math.max(top + 64, content.top - m);
  return {
    mode: 'above',
    box: { left: m, right: width - m, top, bottom },
  };
}

/** Pose du monogramme dans le monde, pour la caméra fixe du moteur. */
export interface WorldFit {
  x: number;
  y: number;
  scale: number;
}

/**
 * Convertit une zone en pixels en position et échelle monde.
 * `visibleHeight` est la hauteur du monde visible au plan de l'objet.
 */
export function fitToWorld(
  box: Box,
  object: { width: number; height: number },
  viewport: { width: number; height: number },
  visibleHeight: number,
  maxScale = Number.POSITIVE_INFINITY
): WorldFit {
  const unit = viewport.height / visibleHeight;
  const boxWidth = Math.max(1, box.right - box.left);
  const boxHeight = Math.max(1, box.bottom - box.top);
  const scale = Math.min(
    boxWidth / (object.width * unit),
    boxHeight / (object.height * unit),
    maxScale
  );
  const cx = (box.left + box.right) / 2;
  const cy = (box.top + box.bottom) / 2;
  return {
    x: (cx - viewport.width / 2) / unit,
    y: -(cy - viewport.height / 2) / unit,
    scale,
  };
}
