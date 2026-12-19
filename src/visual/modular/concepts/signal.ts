import { TECH_PER_FAMILY } from '../stackLayout';
import type { ConceptState, PartStyle } from './types';

/**
 * Signal d'une technologie, commun aux concepts : la famille choisie s'allume
 * en accent (plus fort sur la technologie choisie), « Lire par produit »
 * éteint les technologies que la fiche du produit ne déclare pas. Tout
 * revient à la matière au repos quand les signaux s'éteignent.
 */
export function techSignal(i: number, s: ConceptState): PartStyle {
  const family = Math.floor(i / TECH_PER_FAMILY);
  const rank = i % TECH_PER_FAMILY;
  const matches = s.techOn ? s.techOn[i] : true;
  const out: PartStyle = {
    dx: 0,
    dy: 0,
    dz: 0,
    yaw: 0,
    dim: matches ? 0 : 0.62 * s.signal,
    glow: 0,
    accent: 0,
  };
  if (s.on > 0.001 && family === s.selected) {
    out.accent = 1;
    out.glow = (rank === s.component ? 0.75 : 0.26) * s.on;
  } else if (s.techOn && matches) out.glow = 0.2 * s.signal;
  return out;
}

/** Les techs d'une famille sont-elles allumées par le produit lu ? */
export function familyLit(family: number, s: ConceptState): boolean {
  if (!s.techOn) return true;
  for (let t = 0; t < TECH_PER_FAMILY; t += 1)
    if (s.techOn[family * TECH_PER_FAMILY + t]) return true;
  return false;
}

/** Plus court écart angulaire de `from` vers `to`, dans ]−π, π]. */
export function angleDelta(from: number, to: number): number {
  const full = Math.PI * 2;
  let d = (to - from) % full;
  if (d > Math.PI) d -= full;
  if (d <= -Math.PI) d += full;
  return d;
}

/**
 * Impulsion qui parcourt une chaîne de cubes (position normalisée 0 à 1) :
 * intensité de 0.45 à 1, nulle hors mouvement (temps = 0).
 */
export function pulse(position: number, time: number, speed = 0.45): number {
  if (time <= 0) return 0.7;
  const wave = (time * speed) % 1;
  const gap = Math.min(
    Math.abs(position - wave),
    1 - Math.abs(position - wave)
  );
  return 0.45 + 0.55 * Math.max(0, 1 - gap / 0.16);
}
