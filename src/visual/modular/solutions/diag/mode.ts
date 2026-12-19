import { COMPACT_LAYOUTS, LAYOUTS } from '../layouts';
import { sweep, summarise, type FloorFrame } from './mecanique';

/**
 * Mode diagnostic local du constructeur (développement uniquement).
 *
 * Chargé par import dynamique sous `import.meta.env.DEV` : il n'existe pas dans
 * le bundle de production. Dans la console du navigateur :
 *   __mecanique.audit(2)        // audit de la réalisation 2 (0 web … 3 backend)
 *   __mecanique.audit(2, true)  // variante étroite (portrait)
 * et rend le total des conflits par type, le plus grand pas d'une pièce, le
 * dégagement minimal au sol et les couples de pièces les plus profonds.
 */
export interface MecaniqueDiagnostics {
  audit(
    index: number,
    compact?: boolean
  ): {
    layout: string;
    samples: number;
    conflicts: number;
    byKind: Record<string, number>;
    maxStep: { step: number; w: number; piece: string };
    minFloorCells: number;
    worst: ReturnType<typeof summarise>;
  };
}

declare global {
  interface Window {
    __mecanique?: MecaniqueDiagnostics;
  }
}

export function installMecaniqueDiagnostics(): void {
  window.__mecanique = {
    audit(index, compact = false) {
      const layout = (compact ? COMPACT_LAYOUTS : LAYOUTS)[index];
      const floor: FloorFrame | undefined = compact
        ? undefined
        : {
            centreY: 0,
            extentH: layout.extent.h,
            scale: 1.22,
            pitch: layout.view.pitch + 0.06,
          };
      const result = sweep(layout, { floor, dwMax: 0.01 });
      const byKind: Record<string, number> = {};
      for (const v of result.violations)
        byKind[v.kind] = (byKind[v.kind] ?? 0) + 1;
      return {
        layout: layout.id,
        samples: result.samples,
        conflicts: result.violations.length,
        byKind,
        maxStep: result.maxStep,
        minFloorCells: result.minFloor,
        worst: summarise(result.violations)
          .sort((a, b) => b.worst - a.worst)
          .slice(0, 12),
      };
    },
  };
}
