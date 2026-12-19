import type { V3 } from '../constructeur';
import type { PieceSpec } from './geste';
import { cellCenter, type MagazineSpec } from './ring';

/**
 * PORT-3D-SOLUTIONS-001-R8 — chaînes de gestes sur une même pièce.
 *
 * Un geste qui porte `again` reprend la pièce laissée par un geste antérieur (relais d'une main à
 * l'autre par un plateau-relais, rotation d'une couche déjà posée). Son état initial est l'état final
 * du geste repris : même emplacement, même taille, même orientation. La pièce, elle, reste une seule
 * entité (mêmes volumes, mêmes rôles) ; seul le geste le plus récent la pilote.
 */
export const pickCentre = (mag: MagazineSpec, spec: PieceSpec): V3 =>
  spec.from ?? cellCenter(mag, spec.slot);

/** Indice du geste qui a créé la pièce (premier maillon de la chaîne). */
export function rootOf(pieces: readonly PieceSpec[], index: number): number {
  let i = index;
  while (pieces[i].again !== undefined) i = pieces[i].again as number;
  return i;
}

/**
 * Gestes dont l'état final est encore celui de la scène juste avant `index` : le dernier maillon de
 * chaque pièce parmi les gestes antérieurs, sauf la pièce de `index` elle-même (elle est en mouvement).
 */
export function liveBefore(
  pieces: readonly PieceSpec[],
  index: number
): number[] {
  const own = rootOf(pieces, index);
  const last = new Map<number, number>();
  for (let j = 0; j < index; j += 1) last.set(rootOf(pieces, j), j);
  return [...last.entries()].filter(([root]) => root !== own).map(([, j]) => j);
}
