import { hash, ramp } from '../selection/kit';

/**
 * AIGen — « Atelier de calcul » (PORT-3D-AIGEN-001) : modèle pur de la chaîne.
 *
 * Représentation artistique d'un flux de calcul, jamais une exécution de modèle : cinq étages qui reprennent
 * le flux publié du projet (navigateur → API et tâches persistantes → agent local associé → runtime et modèles
 * tiers → résultat). Une tâche part du navigateur, attend son tour dans une file de quatre places (FIFO, comme
 * l'ordonnanceur pédagogique du chapitre), passe l'agent, puis le runtime, qui compose le résultat, matière
 * dispersée qui se range en relief. Tout est une fonction pure du temps : le même instant donne la même image.
 * Aucune mesure de calcul n'est représentée ; l'image produite est un relief procédural original.
 */

/** Durée d'un cycle (secondes) : une tâche traverse la chaîne, le résultat se compose, se tient, se disperse. */
export const CYCLE = 18;
/** Instant montré au repos (mouvement réduit) : résultat composé, file pleine, sceau allumé. */
export const POSTER = 15.5;
/** Places de la file, comme la capacité de l'ordonnanceur du chapitre. */
export const QUEUE = 4;
/** Jetons de tâche en circulation (la file, plus celui qui est en cours de traitement ou consommé). */
export const TOKENS = 5;
/** Compositions de résultat (reliefs procéduraux originaux), une par cycle, en boucle. */
export const COMPOSITIONS = 3;

/** Fenêtres du cycle (fraction de CYCLE). */
export const WIN = {
  enter: [0.02, 0.17],
  shift: [0.26, 0.36],
  toAgent: [0.22, 0.36],
  agent: [0.36, 0.44],
  toRuntime: [0.44, 0.52],
  consume: [0.52, 0.6],
  seal: [0.46, 0.6],
  compute: [0.56, 0.8],
  assemble: [0.5, 0.82],
  dissolve: [0.94, 1],
} as const;

export interface Phase {
  /** Numéro du cycle (entier, ≥ 0). */
  c: number;
  /** Avancement dans le cycle, de 0 à 1 exclu. */
  u: number;
}

export function phaseOf(t: number): Phase {
  const x = Math.max(0, t) / CYCLE;
  const c = Math.floor(x);
  return { c, u: x - c };
}

const win = (u: number, w: readonly [number, number]): number =>
  ramp(u, w[0], w[1]);

/**
 * Jeton de tâche de rang `d` dans le cycle (0 : traitée ce cycle, 1 à 3 : en attente, 3 : arrive du navigateur,
 * −1 : déjà consommée). `slot` est la place de file (réelle, 0 à 3), `stage` le trajet restant hors file.
 */
export interface Token {
  /** Position le long de la file (0 : tête) tant que le jeton est dans la file, sinon NaN. */
  slot: number;
  /** Avancement hors file : 0 au navigateur/en file, 1 à l'agent (0 → 1 : file → agent), 2 : runtime. */
  stage: number;
  /** Échelle (0 : absent). */
  scale: number;
  /** Éclat (0 à 1) : actif, ou arrivant. */
  glow: number;
  /** Progression d'entrée depuis le navigateur (0 : au navigateur, 1 : à la place de queue). */
  entry: number;
}

export function tokenAt(d: number, u: number, out: Token): Token {
  out.slot = NaN;
  out.stage = 0;
  out.scale = 1;
  out.glow = 0.12;
  out.entry = 1;
  if (d < 0 || d > 3) {
    out.scale = 0;
    return out;
  }
  if (d === 3) {
    out.entry = win(u, WIN.enter);
    const pop = ramp(u, WIN.enter[0], WIN.enter[0] + 0.05);
    out.scale = pop;
    out.glow = 0.12 + 0.8 * (1 - out.entry);
  }
  if (d >= 1) {
    out.slot = d - win(u, WIN.shift);
    return out;
  }
  // d === 0 : la tâche de ce cycle.
  const leave = win(u, WIN.toAgent);
  if (leave <= 0) {
    out.slot = 0;
    out.glow = 0.12 + 0.5 * ramp(u, 0.14, 0.22);
    return out;
  }
  out.glow = 0.9;
  const atRuntime = win(u, WIN.toRuntime);
  out.stage = leave + atRuntime;
  out.scale = 1 - win(u, WIN.consume);
  return out;
}

/** Relief du résultat de la composition `comp` au point (i, j) d'une grille `n` × `n` : hauteur relative et bande de teinte. */
export function reliefAt(
  comp: number,
  i: number,
  j: number,
  n: number
): { h: number; band: number } {
  const x = (i / (n - 1)) * 2 - 1;
  const y = (j / (n - 1)) * 2 - 1;
  if (comp % COMPOSITIONS === 0) {
    // Paysage : collines étagées et soleil.
    const hill = 2.1 + 1.5 * Math.sin(x * 3.1 + 0.8) + 0.9 * Math.cos(y * 3.6);
    const sun = Math.max(0, 1 - Math.hypot(x - 0.4, y + 0.4) * 2.7);
    const h = Math.max(0.7, hill + sun * 2.8);
    return { h, band: sun > 0.25 ? 2 : h > 3.6 ? 1 : 0 };
  }
  if (comp % COMPOSITIONS === 1) {
    // Horizon de tours : une hauteur par colonne, des teintes par palier.
    const h = 0.9 + 4.2 * hash(i * 7.31 + 3.7) * (1 - 0.35 * Math.abs(y));
    return { h, band: h > 3.6 ? 2 : h > 2.2 ? 1 : 0 };
  }
  // Ondes : cercles concentriques depuis un point.
  const r = Math.hypot(x - 0.1, y + 0.1);
  const wave = Math.cos(r * 7.2);
  return {
    h: 2.4 + 1.9 * wave * (1 - 0.3 * r),
    band: wave > 0.45 ? 2 : wave > -0.2 ? 1 : 0,
  };
}

/** Finition (0 graphite, 1 alu, 2 accent) du pixel (i, j) : des lignes de balayage, qui gardent leurs places d'un cycle à l'autre. */
export function finishAt(_i: number, j: number): 0 | 1 | 2 {
  return (j % 3) as 0 | 1 | 2;
}

/** Avancement d'assemblage du pixel (i, j) quand le résultat est composé à `a` (0 à 1) : vague de gauche à droite, désordre léger. */
export function assembleOf(a: number, i: number, j: number, n: number): number {
  const delay = (i / Math.max(1, n - 1)) * 0.5 + hash(i * 3.1 + j * 5.7) * 0.2;
  return ramp(a, delay * 0.45, delay * 0.45 + 0.55);
}

/** Avancement d'assemblage du résultat à l'instant `u` d'un cycle, avec dispersion finale. */
export function resultAt(u: number): { a: number; fade: number } {
  return { a: win(u, WIN.assemble), fade: 1 - win(u, WIN.dissolve) };
}

/** État d'une tâche du laboratoire d'exécution, tel que la scène le lit (indice d'état, progression 0 à 1). */
export interface RunSlot {
  /** 0 attente, 1 en cours, 2 réussie, 3 échouée, 4 annulée, −1 place vide. */
  s: number;
  p: number;
}

export const RUN_STATES: Record<string, number> = {
  queued: 0,
  running: 1,
  succeeded: 2,
  failed: 3,
  cancelled: 4,
};

/**
 * Avancement du résultat piloté par les tâches du laboratoire : la progression de la tâche en cours, sinon complet
 * si la dernière tâche terminée a réussi, sinon rien.
 */
export function runResult(run: readonly RunSlot[]): number {
  const active = run.find((slot) => slot.s === 1);
  if (active) return Math.max(0, Math.min(1, active.p));
  for (let i = run.length - 1; i >= 0; i -= 1) {
    const slot = run[i];
    if (slot.s === 2) return 1;
    if (slot.s === 3 || slot.s === 4) return 0;
  }
  return 0;
}
