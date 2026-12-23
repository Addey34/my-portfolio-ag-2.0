/**
 * Récit du parcours : onze pièces, dix passages. Fonctions pures, appelées par
 * le ticker unique avec la position courante.
 *
 * Chaque passage se joue dans une fenêtre de défilement proportionnelle à la
 * hauteur de l'écran, avant que le chapitre visé n'atteigne le haut : entre
 * deux fenêtres la sculpture reste stable, le temps de lire.
 *
 * Deux silhouettes ne s'interpénètrent jamais. La pièce quittée se réduit
 * jusqu'à la coupe (`cut`), la suivante grandit ensuite depuis la même taille
 * minimale : le raccord est réversible image par image.
 */
export const PIECE_IDS = [
  'top',
  'intro',
  'stack',
  'freelance',
  'projects-intro',
  'galaxy',
  'ludora',
  'magnotes',
  'imagegeneratorlocal',
  'opensource',
  'contact',
] as const;

export type PieceId = (typeof PIECE_IDS)[number];

/** Haut de chaque chapitre dans la page (px) ; une pièce sans chapitre est absente. */
export type StoryTops = Partial<Record<PieceId, number>>;

interface Passage {
  /** Fenêtre, en hauteurs d'écran avant le haut du chapitre visé. */
  start: number;
  end: number;
  /** Avancement où la pièce quittée commence à se réduire. */
  leave: number;
  /** Avancement où l'on change de pièce. */
  cut: number;
  /** Avancement où la pièce suivante est entière. */
  full: number;
}

const PASSAGES: Record<Exclude<PieceId, 'top'>, Passage> = {
  intro: { start: 0.88, end: 0.22, leave: 0, cut: 0.5, full: 1 },
  stack: { start: 0.88, end: 0.22, leave: 0, cut: 0.378, full: 0.9 },
  freelance: { start: 0.88, end: 0.22, leave: 0.1, cut: 0.622, full: 1 },
  'projects-intro': { start: 0.8, end: 0.3, leave: 0, cut: 0.58, full: 1 },
  galaxy: { start: 0.6, end: 0.18, leave: 0, cut: 0.353, full: 0.84 },
  ludora: { start: 0.82, end: 0.18, leave: 0.16, cut: 0.647, full: 1 },
  magnotes: { start: 0.82, end: 0.18, leave: 0, cut: 0.5, full: 1 },
  imagegeneratorlocal: { start: 0.82, end: 0.18, leave: 0, cut: 0.5, full: 1 },
  opensource: { start: 0.82, end: 0.18, leave: 0, cut: 0.5, full: 1 },
  contact: { start: 0.82, end: 0.18, leave: 0, cut: 0.5, full: 0.75 },
};

export const clamp01 = (value: number): number =>
  Math.max(0, Math.min(1, value));
export const smooth = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
export const lerp = (a: number, b: number, t: number): number =>
  a + (b - a) * t;

export interface Story {
  /** Pièce montrée. */
  piece: PieceId;
  /** Présence de la pièce, de 0 (taille minimale) à 1 (entière). */
  phase: number;
  /** Ses deux raisons d'être incomplète, chacune de 0 (à la coupe) à 1 : arriver, partir. */
  arrival: number;
  departure: number;
  /** Pièce qui prendra sa place. */
  next: PieceId;
  /** Dernier passage entamé : pièce quittée, pièce visée, avancement lissé. */
  from: PieceId;
  to: PieceId;
  progress: number;
}

/** Avancement lissé du passage vers un chapitre, de 0 (pas commencé) à 1 (arrivé). */
function passageProgress(
  id: Exclude<PieceId, 'top'>,
  top: number,
  scrollY: number,
  viewport: number,
  animated: boolean
): number {
  const { start, end } = PASSAGES[id];
  const from = top - start * viewport;
  const to = top - end * viewport;
  const progress = smooth((scrollY - from) / Math.max(1, to - from));
  if (animated) return progress;
  return progress > 0.5 ? 1 : 0;
}

/** Haut de page : le monogramme, entier. */
export const opening = (): Story => ({
  piece: 'top',
  phase: 1,
  arrival: 1,
  departure: 1,
  next: 'top',
  from: 'top',
  to: 'top',
  progress: 1,
});

function show(story: Story, piece: PieceId, arrival: number): void {
  story.piece = story.next = piece;
  story.phase = story.arrival = arrival;
  story.departure = 1;
}

/** La pièce montrée se retire devant `next` ; elle a pu ne pas finir d'arriver. */
function dismiss(story: Story, next: PieceId, departure: number): void {
  story.next = next;
  story.departure = departure;
  story.phase = Math.min(story.arrival, departure);
}

export interface StoryInput {
  scrollY: number;
  /** Hauteur de l'écran (px). */
  viewport: number;
  tops: StoryTops;
  /** Faux en mouvement réduit : le chapitre change net, sans transformation vue. */
  animated: boolean;
}

/** Colonne fixe : la sculpture change sur place, dans la fenêtre du passage. */
export function storyAt(input: StoryInput): Story {
  const { scrollY, viewport, tops, animated } = input;
  const story = opening();
  let previous: PieceId = 'top';
  for (const id of PIECE_IDS) {
    if (id === 'top') continue;
    const top = tops[id];
    if (top === undefined) continue;
    const progress = passageProgress(id, top, scrollY, viewport, animated);
    if (progress <= 0) break;
    story.from = previous;
    story.to = id;
    story.progress = progress;
    const { leave, cut, full } = PASSAGES[id];
    if (progress >= cut)
      show(story, id, clamp01((progress - cut) / (full - cut)));
    else dismiss(story, id, 1 - clamp01((progress - leave) / (cut - leave)));
    previous = id;
  }
  return story;
}

/** Hauteur d'écran où une sculpture de bande commence à se former, course pour y parvenir. */
const BAND_ENTRY = 0.98;
const BAND_GROW = 0.22;
const BAND_LEAVE = 0.2;

/**
 * Bandes ancrées à la page : une seule sculpture à la fois, celle dont la place
 * est entrée dans l'écran. Elle grandit en entrant par le bas ; la précédente
 * s'est retirée juste avant, alors qu'elle quittait l'écran par le haut.
 *
 * `homes` donne le centre de chaque place dans la page (px).
 */
export function bandStoryAt(
  input: StoryInput & { homes: Partial<Record<PieceId, number>> }
): Story {
  const { scrollY, viewport, tops, homes, animated } = input;
  const story = storyAt(input);
  const entry = scrollY + BAND_ENTRY * viewport;
  show(story, 'top', 1);
  for (const id of PIECE_IDS) {
    const home = homes[id];
    if (id === 'top' || home === undefined || tops[id] === undefined) continue;
    if (home < entry) {
      const inside = clamp01((entry - home) / (BAND_GROW * viewport));
      show(story, id, animated ? inside : 1);
      continue;
    }
    if (animated)
      dismiss(story, id, clamp01((home - entry) / (BAND_LEAVE * viewport)));
    break;
  }
  return story;
}

/** Échelle d'une pièce selon sa présence : jamais nulle, départ vif et arrivée posée. */
export function presenceScale(phase: number): number {
  return 0.001 + 0.999 * (1 - (1 - clamp01(phase)) ** 3);
}

/** Pièces voisines dans l'ordre de lecture, la suivante d'abord : l'ordre de préparation. */
export function readingOrder(from: PieceId, available: StoryTops): PieceId[] {
  const present = PIECE_IDS.filter(
    (id) => id === 'top' || available[id] !== undefined
  );
  const start = Math.max(0, present.indexOf(from));
  const order: PieceId[] = [];
  for (let step = 1; step < present.length; step++) {
    if (present[start + step]) order.push(present[start + step]);
    if (present[start - step]) order.push(present[start - step]);
  }
  return order;
}
