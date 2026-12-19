import { Euler, Quaternion, Vector3 } from 'three';
import type { Kind, V3 } from '../constructeur';
import type { GestureState, PartSpec, PieceSpec } from './geste';

/**
 * PORT-3D-SOLUTIONS-001-R8 — pièces composites.
 *
 * Un geste porte UNE pièce ; cette pièce peut être faite de plusieurs volumes rigidement liés
 * (une mosaïque de cubes, un menu de barres…). Leur enveloppe (`size`, `seat`) fixe la prise, la
 * croissance et la portée ; chaque volume garde sa propre boîte pour les contrôles de collision.
 * Une pièce simple est le cas particulier d'un seul volume centré, de la taille de l'enveloppe :
 * le chemin de calcul est le même, donc les gestes R7 sont inchangés.
 */
export const partsOf = (spec: PieceSpec): readonly PartSpec[] =>
  spec.parts ?? [
    {
      kind: spec.kind,
      size: spec.size,
      at: [0, 0, 0],
      tone: spec.tone,
      tone2: spec.tone2,
      glow: spec.glow,
      pulse: spec.pulse,
      flow: spec.flow,
    },
  ];

export interface MemberPose {
  kind: Kind;
  pos: V3;
  size: V3;
  q: Quaternion;
}

const local = new Vector3();
const qPart = new Quaternion();
const euler = new Euler();

/** Pose du volume `index` de la pièce à l'état `p` (centre, dimensions, orientation). */
export function memberPose(
  spec: PieceSpec,
  index: number,
  p: GestureState['piece'],
  out: MemberPose
): void {
  const part = partsOf(spec)[index];
  const rx = spec.size[0] > 1e-9 ? p.sx / spec.size[0] : 0;
  const ry = spec.size[1] > 1e-9 ? p.sy / spec.size[1] : 0;
  const rz = spec.size[2] > 1e-9 ? p.sz / spec.size[2] : 0;
  local
    .set(part.at[0] * rx, part.at[1] * ry, part.at[2] * rz)
    .applyQuaternion(p.q);
  out.kind = part.kind;
  out.pos = [p.x + local.x, p.y + local.y, p.z + local.z];
  out.size = [part.size[0] * rx, part.size[1] * ry, part.size[2] * rz];
  if (part.rot) {
    qPart.setFromEuler(euler.set(part.rot[0], part.rot[1], part.rot[2]));
    out.q.copy(p.q).multiply(qPart);
  } else out.q.copy(p.q);
}

export const newMember = (): MemberPose => ({
  kind: 'g',
  pos: [0, 0, 0],
  size: [0, 0, 0],
  q: new Quaternion(),
});
