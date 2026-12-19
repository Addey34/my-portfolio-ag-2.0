/**
 * PORT-3D-APPROACH-001 — horloge modulaire numérique (fonctions pures).
 *
 * L'Approche devient une horloge : un mur de cubes (17 colonnes × 5 rangées,
 * plus une rangée arrière qui donne la masse) affiche l'heure locale au
 * format HH:MM. Un cube « allumé » avance, bascule et passe de l'ombre à
 * l'aluminium ; les deux points du séparateur sont d'accent. Rien ici ne
 * dépend de Three.js, donc tout est testable : motifs, calendrier des
 * bascules, course du curseur des secondes.
 *
 * Unités : la cellule du monogramme (0,3 unité monde), comme les modules.
 */

export const CLOCK_COLS = 17;
export const CLOCK_ROWS = 5;
export const CLOCK_CELLS = CLOCK_COLS * CLOCK_ROWS;
/** Rangée de grille du rail des secondes (0 = bas de l'horloge). */
export const RAIL_ROW = 0;
/** Rangée de grille de la base des chiffres (une rangée vide sépare le rail). */
export const DIGIT_ROW_OFFSET = 2;
/** Rangées de grille de l'horloge : rail, rangée vide, cinq rangées de chiffres. */
export const CLOCK_GRID_ROWS = DIGIT_ROW_OFFSET + CLOCK_ROWS;
/** Course du curseur des secondes, en colonnes (de la première à la dernière). */
export const CURSOR_SPAN = CLOCK_COLS - 1;
/** Cubes de l'horloge : chiffres, séparateur (dans la grille), rail et curseur. */
export const CLOCK_CUBES = CLOCK_CELLS + CLOCK_COLS + 1;

/** Colonne de départ de chaque chiffre ; le séparateur occupe la colonne 8. */
export const DIGIT_COLUMNS = [0, 4, 10, 14] as const;
export const COLON_COLUMN = 8;
/** Rangées (0 = bas) des deux points du séparateur. */
export const COLON_ROWS = [1, 3] as const;

/** Police 3 × 5, rangées de haut en bas. */
const FONT: Record<string, readonly string[]> = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '010', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
};

export const cellIndex = (col: number, row: number): number =>
  row * CLOCK_COLS + col;

/** Vrai si la cellule appartient à l'un des deux points du séparateur. */
export function isColonCell(col: number, row: number): boolean {
  return (
    col === COLON_COLUMN && (COLON_ROWS as readonly number[]).includes(row)
  );
}

/**
 * Motif des chiffres pour HH:MM, sans le séparateur (qui clignote).
 * Tableau indexé par `cellIndex`, rangée 0 en bas.
 */
export function digitPattern(hours: number, minutes: number): boolean[] {
  const h = ((Math.floor(hours) % 24) + 24) % 24;
  const m = ((Math.floor(minutes) % 60) + 60) % 60;
  const text = `${String(h).padStart(2, '0')}${String(m).padStart(2, '0')}`;
  const cells = new Array<boolean>(CLOCK_CELLS).fill(false);
  for (let d = 0; d < 4; d += 1) {
    const glyph = FONT[text[d]];
    for (let line = 0; line < CLOCK_ROWS; line += 1) {
      const row = CLOCK_ROWS - 1 - line;
      for (let c = 0; c < 3; c += 1) {
        if (glyph[line][c] === '1')
          cells[cellIndex(DIGIT_COLUMNS[d] + c, row)] = true;
      }
    }
  }
  return cells;
}

/** Minute précédente (la bascule part d'elle), avec retenue sur l'heure. */
export function previousMinute(
  hours: number,
  minutes: number
): { hours: number; minutes: number } {
  const total = (hours * 60 + minutes + 24 * 60 - 1) % (24 * 60);
  return { hours: Math.floor(total / 60), minutes: total % 60 };
}

export interface ClockReading {
  hours: number;
  minutes: number;
  /** Secondes écoulées dans la minute, fraction comprise (0 à 60). */
  seconds: number;
  /** Minute affichée juste avant (la bascule part d'elle) : réelle, donc juste au changement d'heure. */
  previous: { hours: number; minutes: number };
}

export interface ClockOverride {
  hours: number;
  minutes: number;
  /** Secondes imposées (affichage figé) ; null = secondes réelles. */
  seconds: number | null;
}

/** Heure et minute locales d'un instant. */
function localMinute(date: Date): { hours: number; minutes: number } {
  return { hours: date.getHours(), minutes: date.getMinutes() };
}

/** Heure locale ; `fixed` impose HH:MM (et éventuellement les secondes). */
export function readClock(
  now: Date,
  fixed: ClockOverride | null
): ClockReading {
  const hours = fixed ? fixed.hours : now.getHours();
  const minutes = fixed ? fixed.minutes : now.getMinutes();
  // Une minute réelle plus tôt : « 03:00 » suit « 01:59 » au passage à l'heure d'été,
  // « 02:00 » suit « 02:59 » au retour à l'heure d'hiver, et minuit suit 23:59.
  const previous = fixed
    ? previousMinute(hours, minutes)
    : localMinute(new Date(now.getTime() - 60000));
  return {
    hours,
    minutes,
    previous,
    // Secondes imposées : à mi-seconde, le séparateur est allumé sur la capture.
    seconds:
      fixed && fixed.seconds !== null
        ? fixed.seconds + 0.3
        : now.getSeconds() + now.getMilliseconds() / 1000,
  };
}

/**
 * Lit « HH:MM » ou « HH:MM:SS » dans l'URL (`?heure=10:09`) pour une capture
 * reproductible ; null si absent ou invalide.
 */
export function parseClockOverride(search: string): ClockOverride | null {
  const raw = new URLSearchParams(search).get('heure');
  const match = raw ? /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(raw) : null;
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = match[3] === undefined ? null : Number(match[3]);
  const valid =
    hours < 24 && minutes < 60 && (seconds === null || seconds < 60);
  return valid ? { hours, minutes, seconds } : null;
}

const smooth01 = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Durée d'une bascule de cube, en secondes. */
export const FLIP_SECONDS = 0.55;
/** Décalage de la vague de bascule d'une colonne à la suivante, en secondes. */
export const FLIP_COLUMN_DELAY = 0.045;

/**
 * Avancement de la bascule d'une colonne au début d'une minute : 0 = encore
 * l'ancien motif, 1 = le nouveau. La vague part de la gauche : tous les
 * cubes se resynchronisent d'un même geste.
 */
export function flipProgress(seconds: number, col: number): number {
  return smooth01((seconds - col * FLIP_COLUMN_DELAY) / FLIP_SECONDS);
}

/** Allumage des deux points du séparateur : battement d'une seconde. */
export function colonLevel(seconds: number): number {
  const frac = seconds - Math.floor(seconds);
  return smooth01(frac / 0.08) * (1 - smooth01((frac - 0.5) / 0.1));
}

/**
 * Position du curseur des secondes sur son rail, de 0 à 1. Il avance d'un
 * cran à chaque seconde (un tic net) et revient en 0,6 s à la minute.
 */
export function cursorProgress(seconds: number): number {
  const whole = Math.min(59, Math.floor(seconds));
  const frac = seconds - whole;
  if (seconds >= 60) return 0;
  const step = 1 / 59;
  if (whole === 0) {
    // Retour du rail en début de minute, puis premier cran.
    const back = 1 - smooth01(frac / 0.6);
    return back;
  }
  const tick = smooth01(frac / 0.16);
  return Math.min(1, (whole - 1 + tick) * step);
}

/**
 * Allumage d'un cube du rail des secondes : il s'allume quand le curseur
 * l'atteint (`cursorColumn` en colonnes, fraction comprise) et reste allumé
 * jusqu'à la fin de la minute, puis le rail se vide avec le retour du curseur.
 */
export function railLevel(cursorColumn: number, col: number): number {
  return smooth01(cursorColumn - col + 0.5);
}

/** Part de chaque transition occupée par le déplacement d'un cube (comme les modules). */
export const CELL_SPAN = 0.56;

export interface CellTransit {
  /** Avancement brut du déplacement, 0 à 1. */
  raw: number;
  /** Retard de départ, en part de la transition. */
  delay: number;
  /** Allumage dû au défilement : 0 (cube sombre) à 1 (cube de l'afficheur). */
  scrollLit: number;
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/**
 * Calendrier d'un cube pendant une transition du parcours.
 * `segment` 0 : le Hero se divise en cubes (du bord gauche au bord droit,
 * comme un balayage de synchronisation), puis l'afficheur s'allume de
 * gauche à droite. `segment` 1 : l'afficheur s'éteint, puis les cubes se
 * replient vers les terrasses de la Stack.
 * `colFrac` et `rowFrac` valent 0 à 1 ; `jitter` (0 à 1) brise l'alignement.
 */
export function cellTransit(
  segment: 0 | 1,
  t: number,
  colFrac: number,
  rowFrac: number,
  jitter: number
): CellTransit {
  const room = 1 - CELL_SPAN - 0.14;
  if (segment === 0) {
    const delay =
      clamp01(colFrac * 0.5 + rowFrac * 0.15 + jitter * 0.05) * room;
    return {
      raw: clamp01((t - delay) / CELL_SPAN),
      delay,
      scrollLit: smooth01((t - (0.62 + colFrac * 0.2)) / 0.18),
    };
  }
  const delay = (0.2 + colFrac * 0.6 + rowFrac * 0.2 + jitter * 0.02) * 0.3;
  return {
    raw: clamp01((t - delay) / CELL_SPAN),
    delay,
    scrollLit: 1 - smooth01((t - colFrac * 0.1) / 0.12),
  };
}
