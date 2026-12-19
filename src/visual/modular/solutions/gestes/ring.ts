import { Quaternion, Vector3 } from 'three';
import { HUB_Y, RING_R, TILT, emit, ringPoint, type V3 } from '../constructeur';
import type { Place, Role } from '../xf';

/**
 * PORT-3D-SOLUTIONS-001-R7 — la couronne et le magasin du constructeur.
 *
 * La couronne est inchangée (douze cubes graphite, huit dents d'alu, deux rayons, quatre
 * articulations orange, inclinée vers le visiteur). Le magasin devient un réseau régulier
 * d'alvéoles déclaré une fois pour toutes (`MagazineSpec`) : chaque pièce y a une alvéole
 * explicite, indépendante des autres gestes.
 */
const qT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), TILT);
const qa = new Quaternion();
const vA = new Vector3();
const vC = new Vector3();

const ringAt = (k: number): number => (k * Math.PI * 2) / 16;
function ringQ(ang: number, out: Quaternion): void {
  out.setFromAxisAngle(vA.set(0, 0, 1), ang);
  out.premultiply(qT);
}

export interface RingParts {
  g: Place[];
  a: Place[];
  o: Place[];
  roles: { g: Role[]; a: Role[]; o: Role[] };
}

/** Les pièces de la couronne, dans l'ordre du constructeur : graphite (12), alu (8 dents, 2 rayons), orange (4). */
export function ringParts(shiftY: number): RingParts {
  const g: Place[] = [];
  const a: Place[] = [];
  const o: Place[] = [];
  const roles: RingParts['roles'] = { g: [], a: [], o: [] };
  for (let k = 0; k < 16; k += 1) {
    if (k % 4 === 0) continue;
    const ang = ringAt(k);
    roles.g.push({ c: 'ring' });
    g.push((_t, out) => {
      ringQ(ang + Math.PI / 2, qa);
      ringPoint(Math.cos(ang) * RING_R, Math.sin(ang) * RING_R, 0, vC);
      emit(out, 'g', vC.x, vC.y, vC.z, [1.25, 1.0, 1.0], qa, shiftY);
    });
  }
  for (let k = 0; k < 8; k += 1) {
    const ang = ((k + 0.5) * Math.PI * 2) / 8;
    roles.a.push({ c: 'ring' });
    a.push((_t, out) => {
      ringQ(ang, qa);
      ringPoint(
        Math.cos(ang) * (RING_R + 1.0),
        Math.sin(ang) * (RING_R + 1.0),
        0,
        vC
      );
      emit(out, 'a', vC.x, vC.y, vC.z, [0.95, 0.95, 1.0], qa, shiftY);
    });
  }
  for (const along of [0, 1]) {
    roles.a.push({ c: 'ring' });
    a.push((_t, out) => {
      ringQ(along === 0 ? 0 : Math.PI / 2, qa);
      ringPoint(0, 0, -0.95, vC);
      emit(
        out,
        'a',
        vC.x,
        vC.y,
        vC.z,
        [2 * RING_R - 0.5, 0.28, 0.28],
        qa,
        shiftY
      );
    });
  }
  for (let k = 0; k < 16; k += 4) {
    const ang = ringAt(k);
    roles.o.push({ c: 'ring' });
    o.push((_t, out) => {
      ringQ(ang + Math.PI / 2, qa);
      ringPoint(Math.cos(ang) * RING_R, Math.sin(ang) * RING_R, 0, vC);
      emit(out, 'o', vC.x, vC.y, vC.z, [1.25, 1.15, 1.15], qa, shiftY);
    });
  }
  return { g, a, o, roles };
}

/** Réseau d'alvéoles du magasin, dans le repère incliné de la couronne. */
export interface MagazineSpec {
  /** Pas entre alvéoles (cellules). */
  pitch: number;
  /** Nombre de colonnes (x), de rangées (y) et de couches (z, vers la caméra). */
  nx: number;
  ny: number;
  nz: number;
  /** Alvéole centrale de la première couche (repère de la couronne), pour décaler le réseau. */
  origin?: V3;
}

/** Centre d'une alvéole (repère du scénario). Les indices vont de 0 à n−1 ; l'alvéole `slot` se lit couche par couche. */
export function cellCenter(spec: MagazineSpec, slot: number): V3 {
  const layer = spec.nx * spec.ny;
  const iz = Math.floor(slot / layer);
  const rest = slot - iz * layer;
  const iy = Math.floor(rest / spec.nx);
  const ix = rest - iy * spec.nx;
  const o = spec.origin ?? [0, 0, 0];
  const lx = (ix - (spec.nx - 1) / 2) * spec.pitch + o[0];
  const ly = (iy - (spec.ny - 1) / 2) * spec.pitch + o[1];
  const lz = iz * spec.pitch + o[2];
  ringPoint(lx, ly, lz, vC);
  return [vC.x, vC.y, vC.z];
}

export const cellCount = (spec: MagazineSpec): number =>
  spec.nx * spec.ny * spec.nz;

export { HUB_Y };
