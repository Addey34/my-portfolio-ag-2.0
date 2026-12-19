import { Matrix4, Quaternion, Vector3 } from 'three';
import {
  FD,
  TIP,
  basis,
  emit,
  holdOf,
  solveArm,
  type Arm,
  type V3,
} from '../constructeur';
import type { Role, Xf } from '../xf';

/**
 * PORT-3D-SOLUTIONS-001-R7 — le bras du constructeur, état et émission des pièces.
 *
 * Reprend à l'identique la géométrie du constructeur (deux segments de cinq cubes,
 * trois modules, paume d'alu, deux doigts de deux cubes) mais isole l'état d'un
 * bras dans une structure explicite (`ArmPose`) : un geste n'a besoin que de cette
 * pose, jamais d'un plan global. Fonctions pures, sans allocation dans le chemin d'image.
 */
export interface ArmPose {
  s: Vector3;
  e: Vector3;
  w: Vector3;
  /** Lacet de la pince autour de la verticale (radians). */
  theta: number;
  /** Ouverture de la pince : 1 ouverte, 0 refermée sur la pièce. */
  open: number;
  /** Largeur de la pièce entre les doigts (cellules). */
  grip: number;
  /** Pré-fermeture des doigts pendant l'approche (0 à 1). */
  pre: number;
}

export const newPose = (): ArmPose => ({
  s: new Vector3(),
  e: new Vector3(),
  w: new Vector3(),
  theta: 0,
  open: 1,
  grip: 0.6,
  pre: 0,
});

/** Consigne articulaire d'un bras : tout ce qui détermine sa pose. */
export interface ArmCommand {
  /** Poignet voulu (cellules, repère du scénario). */
  wrist: readonly [number, number, number];
  /** Part du repos (coudes levés) : 1 hors travail, 0 en plein geste. */
  idle: number;
  /** Pivot du coude autour de l'axe épaule → poignet (radians, déjà pondéré par le repos). */
  psi: number;
  theta: number;
  open: number;
  grip: number;
  pre: number;
}

/** Résout la pose du bras pour une consigne. */
export function solvePose(side: 0 | 1, cmd: ArmCommand, out: ArmPose): void {
  const arm: Arm = out;
  solveArm(side, cmd.wrist as V3, arm, cmd.idle, cmd.psi);
  out.theta = cmd.theta;
  out.open = cmd.open;
  out.grip = cmd.grip;
  out.pre = cmd.pre;
}

/** Décalage du poignet par rapport à la pointe de la pince, pince tournée de `theta` (lacet). */
export function holdRotated(
  side: 0 | 1,
  theta: number,
  out: [number, number, number]
): void {
  const h = holdOf(side);
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  out[0] = h[0] * c + h[2] * s;
  out[1] = h[1];
  out[2] = -h[0] * s + h[2] * c;
}

// ------------------------------------------------------------ pièces du bras
export type ArmPart =
  | { part: 'seg'; link: 0 | 1; c: number }
  | { part: 'finger'; f: -1 | 1; j: 0 | 1 }
  | { part: 'palm' }
  | { part: 'shoulder' | 'elbow' | 'wrist' };

/** Rôle de validation d'une pièce du bras (le même que celui du constructeur). */
export function roleOf(side: 0 | 1, p: ArmPart): Role {
  switch (p.part) {
    case 'seg':
      return { c: 'arm', side, part: 'seg', link: p.link, idx: p.c };
    case 'finger':
      return {
        c: 'arm',
        side,
        part: 'finger',
        idx: (p.f < 0 ? 0 : 2) + p.j,
      };
    default:
      return { c: 'arm', side, part: p.part };
  }
}

/** Les dix cubes de segment, puis les quatre doigts : l'ordre des cubes graphite du constructeur. */
export const GRAPHITE_PARTS: readonly ArmPart[] = [
  ...[0, 1].flatMap((link) =>
    [0, 1, 2, 3, 4].map((c): ArmPart => ({
      part: 'seg',
      link: link as 0 | 1,
      c,
    }))
  ),
  ...([-1, 1] as const).flatMap((f) =>
    ([0, 1] as const).map((j): ArmPart => ({ part: 'finger', f, j }))
  ),
];

interface Frame {
  fd: Vector3;
  spread: Vector3;
  lift: Vector3;
  hq: Quaternion;
}
const frames: [Frame, Frame] = [0, 1].map((side): Frame => {
  const sign = side === 0 ? -1 : 1;
  const fd = new Vector3(-sign * FD[0], FD[1], FD[2]).normalize();
  const spread = new Vector3()
    .crossVectors(fd, new Vector3(0, 1, 0))
    .normalize();
  const lift = new Vector3().crossVectors(spread, fd);
  const hq = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(fd, lift, spread)
  );
  return { fd, spread, lift, hq };
}) as [Frame, Frame];

const AXIS_Y = new Vector3(0, 1, 0);
const qy = new Quaternion();
const qa = new Quaternion();
const qb = new Quaternion();
const vFd = new Vector3();
const vSp = new Vector3();
const vLi = new Vector3();
const vE = new Vector3();
const vA = new Vector3();
const qH = new Quaternion();

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Repère de la main (direction des doigts, écartement, base) pour un lacet donné. */
function handFrame(side: 0 | 1, theta: number): void {
  const f = frames[side];
  qy.setFromAxisAngle(AXIS_Y, theta);
  vFd.copy(f.fd).applyQuaternion(qy);
  vSp.copy(f.spread).applyQuaternion(qy);
  vLi.copy(f.lift).applyQuaternion(qy);
  qH.copy(f.hq).premultiply(qy);
}

/** Émet une pièce du bras dans `out` (repère de la scène, `shiftY` inclus). */
export function emitPart(
  side: 0 | 1,
  p: ArmPart,
  pose: ArmPose,
  shiftY: number,
  out: Xf
): void {
  switch (p.part) {
    case 'seg': {
      const from = p.link === 0 ? pose.s : pose.e;
      const to = p.link === 0 ? pose.e : pose.w;
      vE.copy(to).sub(from);
      const len = vE.length();
      basis(vE, qb);
      const f = 0.16 + (0.68 * (p.c + 0.5)) / 5;
      emit(
        out,
        'g',
        from.x + vE.x * f,
        from.y + vE.y * f,
        from.z + vE.z * f,
        [(0.68 * len) / 5, 0.95, 0.95],
        qb,
        shiftY
      );
      return;
    }
    case 'palm': {
      handFrame(side, pose.theta);
      emit(
        out,
        'a',
        pose.w.x + vFd.x * 1.1,
        pose.w.y + vFd.y * 1.1,
        pose.w.z + vFd.z * 1.1,
        [1.1, 1.0, 1.0],
        qH,
        shiftY
      );
      return;
    }
    case 'finger': {
      handFrame(side, pose.theta);
      const closed = 1 - pose.open;
      // Tête de préhension compacte : fermée, les doigts se posent sur la face supérieure de la pièce.
      const gap =
        Math.max(0.62, pose.grip / 2 - 0.1) * closed +
        (pose.grip / 2 + lerp(0.95, 0.55, pose.pre)) * (1 - closed);
      const d = 1.75 + 0.12 * closed + p.j * (0.75 - 0.5 * closed);
      qa.setFromAxisAngle(vA.copy(vLi), -p.f * (0.35 * closed + 0.12) * p.j);
      qa.premultiply(qH);
      emit(
        out,
        'g',
        pose.w.x + vFd.x * d + vSp.x * gap * p.f,
        pose.w.y + vFd.y * d + vSp.y * gap * p.f,
        pose.w.z + vFd.z * d + vSp.z * gap * p.f,
        [0.85, 0.5, 0.5],
        qa,
        shiftY
      );
      return;
    }
    case 'shoulder':
      qa.identity();
      emit(
        out,
        'pod',
        pose.s.x,
        pose.s.y,
        pose.s.z,
        [1.3, 1.3, 1.3],
        qa,
        shiftY
      );
      return;
    case 'elbow':
      basis(vA.copy(pose.w).sub(pose.s), qb);
      emit(
        out,
        'pod',
        pose.e.x,
        pose.e.y,
        pose.e.z,
        [1.25, 1.25, 1.25],
        qb,
        shiftY
      );
      return;
    case 'wrist':
      handFrame(side, pose.theta);
      emit(
        out,
        'pod',
        pose.w.x,
        pose.w.y,
        pose.w.z,
        [1.05, 1.05, 1.05],
        qH,
        shiftY
      );
      return;
  }
}

/** Pointe de la pince (repère du scénario) : le poignet moins le décalage de la main. */
export function tipOf(
  side: 0 | 1,
  wrist: readonly [number, number, number],
  theta: number,
  out: [number, number, number]
): void {
  holdRotated(side, theta, out);
  out[0] = wrist[0] - out[0];
  out[1] = wrist[1] - out[1];
  out[2] = wrist[2] - out[2];
}

export { TIP };
