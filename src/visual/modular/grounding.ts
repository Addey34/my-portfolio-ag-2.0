/**
 * Ancrage au sol de la matière du parcours (PORT-3D-GROUNDING-001, généralisé par 002).
 *
 * Le studio a un vrai sol : le cyclorama de `FoundationRig`, plan horizontal. Les scènes du parcours sont
 * composées sur leur propre socle, puis le groupe entier est incliné (lacet et tangage de la vue, plus le
 * pointeur) autour de son centre : le socle n'est plus parallèle au sol et son arête basse s'enfonce dans le
 * cyclorama de `(profondeur / 2) × sin(tangage)`. Poser la boîte d'emprise non inclinée (`hauteur / 2`) ne
 * suffit donc pas.
 *
 * Ce module mesure l'enveloppe réelle : les sommets de toutes les boîtes d'une scène au repos, le plus bas
 * selon la verticale du monde (exprimée dans le repère du groupe), et l'enfoncement qui en résulte par
 * rapport à l'emprise non inclinée. Le directeur relève la matière de cet enfoncement, dosé comme les
 * emprises le sont d'une scène à l'autre : la correction est une fonction de l'état, sans mémoire.
 *
 * Contrat d'ancrage d'une nouvelle scène posée sur le sol (PORT-3D-GROUNDING-002 ; AIGen, SiteGuardian, Contact) :
 * 1. composer la scène comme une `SelectionScene` : cubes en unités du groupe, `extent.h` = hauteur de l'emprise
 *    dont le bas est le socle de la scène, `view` = lacet et tangage de présentation ;
 * 2. l'enveloppe est construite par `envelopeOf` (blend.ts) en échantillonnant tous les états que la scène peut
 *    prendre (instants, réglages, projection) : un état qui n'est pas échantillonné peut s'enfoncer ;
 * 3. `groundDip` mêle son enfoncement à celui des scènes voisines avec les mêmes dosages que `solutionExtent` ;
 * 4. aucune constante de hauteur par chapitre : le jeu entre l'arête basse et le sol est `FLOOR_GAP` (0,16 monde),
 *    posé une seule fois par le directeur ; une scène volontairement en lévitation le déclare, ne le corrige pas ;
 * 5. en profil éditorial (sans sol) le relèvement est nul : rien à faire, rien à mesurer ;
 * 6. preuve : un test de `grounding.test.ts` (jeu à ±0,003 unité du groupe sous toutes les inclinaisons) et une
 *    mesure E2E indépendante (jeu monde à ± 0,03 près).
 */

/** Pose d'un cube : position, dimensions (boîte unité mise à l'échelle) et quaternion. */
export interface GroundBox {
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
}

/** Vecteur sans classe, pour garder ce module pur (testable sans WebGL). */
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Dimension (unités du groupe) sous laquelle un cube est tenu pour invisible : il ne pose pas la matière. */
export const GROUND_MIN_SIDE = 0.02;

/**
 * Verticale du monde exprimée dans le repère d'un groupe tourné de `pitch` (autour de X) puis de `yaw`
 * (autour de Y), dans l'ordre d'Euler XYZ de Three.js : `(sin p · sin ψ, cos p, −sin p · cos ψ)`.
 */
export function worldUp(yaw: number, pitch: number, out: Vec3): Vec3 {
  const sp = Math.sin(pitch);
  out.x = sp * Math.sin(yaw);
  out.y = Math.cos(pitch);
  out.z = -sp * Math.cos(yaw);
  return out;
}

/** Applique le quaternion de la boîte à `(x, y, z)` (formule de Rodrigues, sans allocation). */
function rotated(
  b: GroundBox,
  x: number,
  y: number,
  z: number,
  out: Vec3
): Vec3 {
  const tx = 2 * (b.qy * z - b.qz * y);
  const ty = 2 * (b.qz * x - b.qx * z);
  const tz = 2 * (b.qx * y - b.qy * x);
  out.x = x + b.qw * tx + (b.qy * tz - b.qz * ty);
  out.y = y + b.qw * ty + (b.qz * tx - b.qx * tz);
  out.z = z + b.qw * tz + (b.qx * ty - b.qy * tx);
  return out;
}

const corner: Vec3 = { x: 0, y: 0, z: 0 };

/**
 * Enveloppe d'une scène : ses sommets, dans le repère du groupe. Les sommets sont dédoublonnés et les plus
 * hauts écartés (voir `seal`), car seul le bas de la matière peut toucher le sol.
 */
export class Envelope {
  private raw: number[] = [];
  /** Sommets retenus (x, y, z à la suite), figés par `seal`. */
  points: Float32Array = new Float32Array(0);

  /** Ajoute les huit sommets d'une boîte ; les cubes minuscules (en naissance ou en repli) ne comptent pas. */
  add(b: GroundBox): void {
    if (
      b.sx < GROUND_MIN_SIDE &&
      b.sy < GROUND_MIN_SIDE &&
      b.sz < GROUND_MIN_SIDE
    )
      return;
    for (let k = 0; k < 8; k += 1) {
      rotated(
        b,
        (k & 1 ? 0.5 : -0.5) * b.sx,
        (k & 2 ? 0.5 : -0.5) * b.sy,
        (k & 4 ? 0.5 : -0.5) * b.sz,
        corner
      );
      this.raw.push(b.x + corner.x, b.y + corner.y, b.z + corner.z);
    }
  }

  /**
   * Fige l'enveloppe. Un sommet à `reach` au-dessus du plus bas ne peut passer sous aucun autre que si
   * l'inclinaison dépasse `atan(reach / étendue horizontale)` ; au-delà de `maxTilt` (rad), on l'écarte.
   */
  seal(maxTilt = 0.7): void {
    const raw = this.raw;
    let low = Infinity;
    let x0 = Infinity;
    let x1 = -Infinity;
    let z0 = Infinity;
    let z1 = -Infinity;
    for (let i = 0; i < raw.length; i += 3) {
      if (raw[i + 1] < low) low = raw[i + 1];
      if (raw[i] < x0) x0 = raw[i];
      if (raw[i] > x1) x1 = raw[i];
      if (raw[i + 2] < z0) z0 = raw[i + 2];
      if (raw[i + 2] > z1) z1 = raw[i + 2];
    }
    // Étendue horizontale maximale du plan de projection de la verticale (x et z se mêlent par le lacet).
    const span = Math.hypot(x1 - x0, z1 - z0);
    const limit = low + span * Math.tan(maxTilt);
    const seen = new Set<string>();
    const keep: number[] = [];
    for (let i = 0; i < raw.length; i += 3) {
      if (raw[i + 1] > limit) continue;
      const key = `${Math.round(raw[i] * 1e3)}|${Math.round(raw[i + 1] * 1e3)}|${Math.round(raw[i + 2] * 1e3)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      keep.push(raw[i], raw[i + 1], raw[i + 2]);
    }
    this.points = Float32Array.from(keep);
    this.raw = [];
  }

  /** Hauteur (selon `up`, unité du groupe) du sommet le plus bas ; `Infinity` si l'enveloppe est vide. */
  lowest(up: Vec3): number {
    const p = this.points;
    let low = Infinity;
    for (let i = 0; i < p.length; i += 3) {
      const h = p[i] * up.x + p[i + 1] * up.y + p[i + 2] * up.z;
      if (h < low) low = h;
    }
    return low;
  }
}

/**
 * Enfoncement (unités du groupe, jamais négatif) de l'enveloppe sous le bas de son emprise non inclinée,
 * `halfHeight` étant la demi-hauteur de cette emprise : ce dont il faut relever le groupe pour que son
 * arête la plus basse pose sur le plan que posait l'emprise.
 *
 * `signed` autorise un relèvement négatif (la matière descend) : pour une sculpture dont l'appui est étroit et haut
 * (les pieds d'une pièce dressée comme la lettre de Contact), l'inclinaison autour du centre lève le pied au-dessus du plan et un
 * enfoncement borné à zéro la laisserait flotter. Le contact reste exact dans les deux sens.
 */
export function envelopeDip(
  env: Envelope,
  up: Vec3,
  halfHeight: number,
  signed = false
): number {
  const low = env.lowest(up);
  if (!Number.isFinite(low)) return 0;
  const dip = -(low + halfHeight);
  return signed ? dip : Math.max(0, dip);
}

/** La pièce et son ombre se replient ensemble. Limiter le temps passé en miniature. */
export function sculpturePresence(phase: number): number {
  const t = Math.max(0, Math.min(1, phase));
  return 0.001 + 0.999 * (1 - (1 - t) ** 3);
}

/** Hauteur du pivot, relevée de `dip` unités du groupe à l'échelle `scale`, selon le dosage `weight` (0 à 1). */
export function groundedY(
  base: number,
  dip: number,
  scale: number,
  weight: number
): number {
  return base + scale * dip * Math.min(1, Math.max(0, weight));
}
