import type { ModuleFinish } from '../journeyFormations';

/** Finitions de la matière modulaire : partagées par les modules, les couronnes et les cubes libres de Solutions. */
export interface FinishSpec {
  color: string;
  metalness: number;
  roughness: number;
  env: number;
  opacity?: number;
}

export const FINISHES: Record<ModuleFinish, FinishSpec> = {
  graphite: { color: '#3c4b60', metalness: 0.58, roughness: 0.34, env: 0.98 },
  alu: { color: '#d1d6dd', metalness: 0.84, roughness: 0.35, env: 1.02 },
  accent: { color: '#ed6023', metalness: 0.43, roughness: 0.29, env: 1.2 },
  glass: {
    color: '#a9c7ff',
    metalness: 0,
    roughness: 0.06,
    env: 2.4,
    opacity: 0.3,
  },
};
