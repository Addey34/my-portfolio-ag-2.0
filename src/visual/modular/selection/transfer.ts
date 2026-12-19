/**
 * PORT-3D-SELECTION-001 — passage de la matière de Solutions à Sélection.
 *
 * Chaque cube de Solutions rejoint une place de la composition de Sélection.
 * L'association est un appariement ordonné : pièces et places sont classées par
 * hauteur, puis par abscisse, et la i-ème rejoint la i-ème. Le bas d'une
 * réalisation devient donc le bas de la composition, ce qui limite les
 * croisements. Pure et déterministe : même entrée, même association.
 */
export const orderKey = (x: number, y: number, z: number): number =>
  Math.round(y * 2) * 1e6 + Math.round(x * 2) * 1e3 + Math.round(z * 2);

/**
 * `pieceKeys[i]` est la clé de la pièce i au repos dans la réalisation (null si
 * elle n'a pas de place dans cette réalisation : elle est alors cachée) ;
 * `slotKeys[s]` celle de la place s de Sélection. Rend, pour chaque pièce, la
 * place qu'elle rejoint ou −1 (elle se replie sur place). Une place n'est
 * donnée qu'à une seule pièce ; les pièces visibles sont servies d'abord, les
 * cachées naissent sur les places restantes.
 */
export function assignSlots(
  pieceKeys: readonly (number | null)[],
  slotKeys: readonly number[]
): Int16Array {
  const out = new Int16Array(pieceKeys.length).fill(-1);
  const visible: number[] = [];
  const hidden: number[] = [];
  pieceKeys.forEach((key, i) => (key === null ? hidden : visible).push(i));
  const byKey = (a: number, b: number): number =>
    (pieceKeys[a] ?? 0) - (pieceKeys[b] ?? 0) || a - b;
  visible.sort(byKey);
  const slots = slotKeys.map((_key, s) => s);
  slots.sort((a, b) => slotKeys[a] - slotKeys[b] || a - b);
  const V = visible.length;
  const N = slots.length;
  const m = Math.min(V, N);
  const taken = new Uint8Array(N);
  for (let r = 0; r < m; r += 1) {
    const piece = visible[Math.floor((r * V) / m)];
    const slot = slots[Math.floor((r * N) / m)];
    out[piece] = slot;
    taken[slot] = 1;
  }
  // Les places restantes naissent des pièces cachées, dans l'ordre.
  let h = 0;
  for (let s = 0; s < N && h < hidden.length; s += 1)
    if (!taken[s]) {
      out[hidden[h]] = s;
      h += 1;
    }
  return out;
}
