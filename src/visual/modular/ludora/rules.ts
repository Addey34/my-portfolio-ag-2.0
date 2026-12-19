/**
 * Ludora — règles pures de trois jeux du catalogue, pour la sculpture du chapitre (PORT-3D-LUDORA-001).
 *
 * Comme dans Ludora, une règle est une fonction pure : ni DOM, ni temps, ni hasard. Ces trois jeux
 * figurent au catalogue public (Puissance 4, Nim, Lights Out) ; on n'en réimplémente ici que ce qu'il faut pour
 * qu'une partie jouée à l'écran soit toujours valide (coups légaux, fin de partie correcte). Aucun moteur de jeu
 * universel, aucun réseau : la sculpture rejoue des parties scriptées et vérifiées par les tests.
 */

export type Seat = 0 | 1;

/* ------------------------------------------------------------------ */
/* Puissance 4 : grille de 7 colonnes sur 6 rangées, quatre à la suite  */
/* ------------------------------------------------------------------ */
export const C4_COLS = 7;
export const C4_ROWS = 6;
export const C4_CONNECT = 4;

export interface C4State {
  /** `columns[c]` : les joueurs des jetons de la colonne c, du bas vers le haut. */
  columns: Seat[][];
  current: Seat;
  winner: Seat | null;
  /** Cases (colonne, rangée) de l'alignement gagnant, sinon vide. */
  line: Array<[number, number]>;
}

export const c4New = (): C4State => ({
  columns: Array.from({ length: C4_COLS }, () => []),
  current: 0,
  winner: null,
  line: [],
});

export const c4Legal = (s: C4State): number[] =>
  s.winner !== null
    ? []
    : s.columns.flatMap((c, i) => (c.length < C4_ROWS ? [i] : []));

const seatAt = (s: C4State, c: number, r: number): Seat | null =>
  c < 0 || c >= C4_COLS || r < 0 ? null : (s.columns[c][r] ?? null);

/** Alignement de quatre passant par la case (c, r) pour le joueur qui vient de la remplir. */
function c4Line(s: C4State, c: number, r: number): Array<[number, number]> {
  const who = seatAt(s, c, r);
  if (who === null) return [];
  for (const [dc, dr] of [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
  ] as const) {
    const cells: Array<[number, number]> = [[c, r]];
    for (const sign of [1, -1]) {
      for (let k = 1; k < C4_CONNECT; k += 1) {
        const cc = c + dc * k * sign;
        const rr = r + dr * k * sign;
        if (seatAt(s, cc, rr) !== who) break;
        cells.push([cc, rr]);
      }
    }
    if (cells.length >= C4_CONNECT) return cells;
  }
  return [];
}

export function c4Play(s: C4State, col: number): C4State {
  if (s.winner !== null || col < 0 || col >= C4_COLS)
    throw new Error('coup illégal');
  if (s.columns[col].length >= C4_ROWS) throw new Error('colonne pleine');
  const columns = s.columns.map((c) => c.slice());
  columns[col].push(s.current);
  const next: C4State = {
    columns,
    current: s.current === 0 ? 1 : 0,
    winner: null,
    line: [],
  };
  const line = c4Line(next, col, columns[col].length - 1);
  if (line.length) {
    next.winner = s.current;
    next.line = line;
  }
  return next;
}

/** Partie scriptée : colonnes jouées en alternance par les joueurs 0 et 1 ; le joueur 0 l'emporte au dernier coup (diagonale). */
export const C4_GAME: readonly number[] = [
  2, 4, 2, 5, 4, 3, 6, 3, 2, 2, 1, 5, 1, 2, 3, 3, 4, 1, 4,
];

/* ------------------------------------------------------------------ */
/* Nim : tas 1, 3, 5, 7 ; retirer au moins un objet d'un seul tas      */
/* ------------------------------------------------------------------ */
export const NIM_HEAPS: readonly number[] = [1, 3, 5, 7];

export interface NimMove {
  heap: number;
  count: number;
}
export interface NimState {
  heaps: number[];
  current: Seat;
  /** Joueur qui a retiré le dernier objet : il gagne (convention « normale » du catalogue). */
  winner: Seat | null;
}

export const nimNew = (): NimState => ({
  heaps: NIM_HEAPS.slice(),
  current: 0,
  winner: null,
});

export function nimLegal(s: NimState): NimMove[] {
  if (s.winner !== null) return [];
  return s.heaps.flatMap((n, heap) =>
    Array.from({ length: n }, (_, k) => ({ heap, count: k + 1 }))
  );
}

export function nimPlay(s: NimState, m: NimMove): NimState {
  if (
    s.winner !== null ||
    m.heap < 0 ||
    m.heap >= s.heaps.length ||
    m.count < 1 ||
    m.count > s.heaps[m.heap]
  )
    throw new Error('coup illégal');
  const heaps = s.heaps.slice();
  heaps[m.heap] -= m.count;
  const empty = heaps.every((n) => n === 0);
  return {
    heaps,
    current: s.current === 0 ? 1 : 0,
    winner: empty ? s.current : null,
  };
}

/** Partie scriptée : le joueur 0 prend le dernier objet. */
export const NIM_GAME: readonly NimMove[] = [
  { heap: 1, count: 3 },
  { heap: 3, count: 5 },
  { heap: 2, count: 2 },
  { heap: 3, count: 2 },
  { heap: 2, count: 2 },
  { heap: 2, count: 1 },
  { heap: 0, count: 1 },
];

/* ------------------------------------------------------------------ */
/* Lights Out : 5 × 5, un appui inverse la case et ses quatre voisines  */
/* ------------------------------------------------------------------ */
export const LO_SIZE = 5;

export const loPress = (
  lights: readonly boolean[],
  x: number,
  y: number
): boolean[] => {
  const out = lights.slice();
  for (const [dx, dy] of [
    [0, 0],
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < LO_SIZE && ny < LO_SIZE)
      out[ny * LO_SIZE + nx] = !out[ny * LO_SIZE + nx];
  }
  return out;
};

/** Appuis qui brouillent la grille résolue ; les rejouer dans un ordre quelconque la résout (les appuis commutent). */
export const LO_PRESSES: ReadonlyArray<readonly [number, number]> = [
  [1, 1],
  [3, 0],
  [2, 2],
  [0, 3],
  [4, 3],
  [1, 4],
  [3, 3],
];

/** Grille de départ : la grille éteinte après les appuis ci-dessus (toujours résoluble par construction). */
export const loStart = (): boolean[] =>
  LO_PRESSES.reduce(
    (l, [x, y]) => loPress(l, x, y),
    new Array<boolean>(LO_SIZE * LO_SIZE).fill(false)
  );

/** Ordre de résolution : appuis rejoués du dernier au premier. */
export const LO_SOLVE: ReadonlyArray<readonly [number, number]> = [
  ...LO_PRESSES,
].reverse();

export const loSolved = (lights: readonly boolean[]): boolean =>
  lights.every((l) => !l);
