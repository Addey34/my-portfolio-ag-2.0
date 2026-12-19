import { buildTotem } from './totem';
import type { SelectionScene } from './kit';

export * from './kit';

const cache: Array<SelectionScene | undefined> = [];

/**
 * Composition de Sélection : un totem à trois bras, une miniature par produit.
 * Deux compositions pensées pour leur cadre (large et étroit), construites une
 * seule fois et déterministes : aucune graine ne les modifie.
 */
export function selectionScene(compact: boolean = false): SelectionScene {
  const k = compact ? 1 : 0;
  return (cache[k] ??= buildTotem(compact));
}
