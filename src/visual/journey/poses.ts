import type { PieceId } from './story';

export interface PoseInput {
  /** Secondes ; 0 en mouvement réduit. */
  time: number;
  /** Inclinaison donnée par le pointeur (radians). */
  yaw: number;
  pitch: number;
  /** Part de l'exploration, de 0 (lecture) à 1 (vue 3D). */
  weight: number;
  /** Rotation choisie dans la vue 3D (radians). */
  turn: number;
  /** Colonne à droite du texte : la sculpture se tourne vers lui. */
  column: boolean;
}

export type Pose = readonly [x: number, y: number, z: number];

/** Orientation d'une sculpture : pose d'auteur, respiration lente et regard vers le pointeur. */
export function poseOf(piece: PieceId, input: PoseInput): Pose {
  const { time, yaw, pitch, weight, turn, column } = input;
  const rest = 1 - weight;
  switch (piece) {
    case 'top':
      return [
        0.12 + 0.36 * pitch,
        -0.32 + 0.46 * yaw + 0.13 * Math.sin(0.63 * time),
        0.04,
      ];
    case 'intro':
      return [
        0.065 + 0.36 * pitch,
        -0.19 + 0.46 * yaw + 0.036 * Math.sin(0.63 * time),
        0,
      ];
    case 'freelance':
      return [
        0.285 + 0.36 * pitch,
        -0.39 + 0.46 * yaw + 0.13 * Math.sin(0.63 * time),
        0,
      ];
    case 'stack':
      return [
        (column ? 0.115 : 0.045) + 0.55 * pitch * rest,
        (column ? -0.11 : 0) +
          0.65 * yaw * rest +
          0.067 * Math.sin(0.48 * time) +
          0.28 * weight * turn,
        0,
      ];
    case 'galaxy':
      return [pitch * rest, (yaw - (column ? 0.29 : 0)) * rest, 0];
    case 'projects-intro':
    case 'magnotes':
      return [
        pitch * rest,
        ((column ? -0.26 : 0) + yaw) * rest + turn * weight,
        0,
      ];
    case 'ludora':
      return [
        0.245 + pitch * rest,
        ((column ? -0.26 : 0) + yaw) * rest + turn * weight - 0.32,
        0,
      ];
    case 'imagegeneratorlocal':
      return [0.055 + pitch, -0.36 + yaw + 0.041 * Math.sin(0.53 * time), 0];
    case 'opensource':
    case 'contact':
      return [
        0.055 + pitch,
        -0.18 + yaw + 0.041 * Math.sin(0.53 * time),
        piece === 'contact' ? -0.068 : 0,
      ];
  }
}
