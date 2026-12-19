/**
 * MagNotes — modèle de données de la sculpture (PORT-3D-MAGNOTES-001).
 *
 * Un seul ensemble de notes, des relations, un petit scénario de modifications : les trois projections
 * (canvas spatial, Kanban, chronologie) ne stockent rien, elles lisent ce modèle. Données entièrement
 * fictives : aucun contenu du produit réel. Le scénario n'est pas une capacité revendiquée du produit : c'est la
 * démonstration, rejouée en boucle, qu'un changement du modèle se retrouve dans toutes les lectures.
 *
 * Tout est une fonction pure du temps : même instant, même état, donc rejouable à l'envers avec le défilement.
 */
export type NoteStatus = 0 | 1 | 2;
/** Statuts fictifs : à explorer, en cours, clarifié (mêmes noms que l'atelier pédagogique du chapitre). */
export const STATUS_KEYS = ['explore', 'working', 'clear'] as const;

export interface Note {
  /** Identifiant stable : il ne change dans aucune projection. */
  id: string;
  status: NoteStatus;
  /** Jour fictif de la semaine, 1 à 7. */
  day: number;
  /** Longueur du contenu (1 à 4 lignes) : propriété du document, portée par sa fiche. */
  lines: number;
  /** Place sur le canvas : colonne 0–3, rangée 0–2, strate de profondeur 0–2. */
  cx: number;
  cy: number;
  layer: number;
}

export interface Relation {
  id: string;
  from: string;
  to: string;
}

const n = (
  id: number,
  status: NoteStatus,
  day: number,
  lines: number,
  cx: number,
  cy: number,
  layer: number
): Note => ({
  id: `N${String(id).padStart(2, '0')}`,
  status,
  day,
  lines,
  cx,
  cy,
  layer,
});

/** Les trois premières notes reprennent celles de l'atelier du chapitre (Observer, Relier, Transmettre). */
export const NOTES: readonly Note[] = [
  n(1, 0, 1, 3, 0, 2, 0),
  n(2, 1, 3, 2, 1, 1, 0),
  n(3, 2, 6, 4, 2, 0, 0),
  n(4, 0, 2, 2, 3, 2, 0),
  n(5, 1, 1, 3, 0, 0, 1),
  n(6, 0, 4, 2, 1, 2, 1),
  n(7, 1, 5, 4, 2, 1, 1),
  n(8, 2, 7, 1, 3, 0, 1),
  n(9, 0, 2, 3, 0, 1, 2),
  n(10, 1, 4, 2, 1, 0, 2),
  n(11, 2, 3, 3, 2, 2, 2),
  n(12, 0, 6, 1, 3, 1, 2),
];

export const RELATIONS: readonly Relation[] = [
  { id: 'R01', from: 'N01', to: 'N02' },
  { id: 'R02', from: 'N02', to: 'N03' },
  { id: 'R03', from: 'N02', to: 'N06' },
  { id: 'R04', from: 'N03', to: 'N07' },
  { id: 'R05', from: 'N04', to: 'N08' },
  { id: 'R06', from: 'N06', to: 'N10' },
  { id: 'R07', from: 'N07', to: 'N11' },
  { id: 'R08', from: 'N05', to: 'N09' },
  { id: 'R09', from: 'N10', to: 'N12' },
  /** Relation ajoutée par le scénario (index 9 : absente du modèle initial). */
  { id: 'R10', from: 'N04', to: 'N12' },
];
export const RELATION_ADDED = 9;

/* ------------------------------------------------------------------ */
/* Scénario de modifications                                            */
/* ------------------------------------------------------------------ */
/** Instant de référence à t = 0 (mouvement réduit) : le canvas, relation ajoutée posée. */
export const POSTER = 6;
/** Durée du cycle (s) : trois lectures de 8 s. */
export const PERIOD = 24;
/** Décalage entre le registre (le modèle) et les lectures qui le suivent (s) : cause, puis effet. */
export const LAG = 0.45;
/** Durée du glissement d'une fiche vers sa nouvelle place (s). */
export const TWEEN = 1.1;

export type Edit =
  | { at: number; kind: 'link'; note: number }
  | { at: number; kind: 'status'; note: number; status: NoteStatus }
  | { at: number; kind: 'day'; note: number; day: number }
  | { at: number; kind: 'reset' };

/**
 * Chaque modification arrive dans la lecture où elle se voit le mieux (le canvas pendant les 8 premières
 * secondes, le Kanban entre 8 et 16, la chronologie après), puis le modèle revient à son état initial.
 */
export const SCRIPT: readonly Edit[] = [
  { at: 3.6, kind: 'link', note: RELATION_ADDED },
  { at: 11.2, kind: 'status', note: 5, status: 1 },
  { at: 18.6, kind: 'day', note: 8, day: 6 },
  { at: 22.6, kind: 'reset' },
];

/** Etat du modèle après les `count` premières modifications (0 = initial). */
export interface Snapshot {
  /** Index de révision. */
  rev: number;
  notes: readonly Note[];
  /** Part de chaque relation présente (0 ou 1). */
  links: readonly number[];
}

function apply(source: Snapshot, edit: Edit, rev: number): Snapshot {
  if (edit.kind === 'reset') return SNAPSHOTS[0];
  const notes = source.notes.map((note) => ({ ...note }));
  const links = source.links.slice();
  if (edit.kind === 'status') notes[edit.note].status = edit.status;
  else if (edit.kind === 'day') notes[edit.note].day = edit.day;
  else links[edit.note] = 1;
  return { rev, notes, links };
}

export const SNAPSHOTS: Snapshot[] = [
  {
    rev: 0,
    notes: NOTES,
    links: RELATIONS.map((_r, i) => (i === RELATION_ADDED ? 0 : 1)),
  },
];
SCRIPT.forEach((edit, i) => {
  SNAPSHOTS.push(apply(SNAPSHOTS[i], edit, i + 1));
});
// L'instantané qui suit la remise à zéro est l'état initial lui-même (même référence).

/** Etat du modèle à l'instant `time` : révision courante, précédente et avancement du glissement de l'une vers l'autre. */
export interface ModelState {
  cur: Snapshot;
  prev: Snapshot;
  /** 0 (modification à peine arrivée) à 1 (posée) ; 1 en régime établi. */
  k: number;
  /** Temps écoulé depuis la dernière modification (s), pour l'éclat du registre. */
  since: number;
  /** Index de la modification qui vient d'avoir lieu, ou -1. */
  last: number;
}

const wrap = (time: number): number => ((time % PERIOD) + PERIOD) % PERIOD;
const easeK = (v: number): number => {
  const k = Math.min(1, Math.max(0, v));
  return k * k * (3 - 2 * k);
};

/**
 * Réglages de l'atelier du chapitre pour les trois premières notes (N01 à N03) : statut, jour et case de la grille
 * 3 × 3. Quand l'atelier est ouvert, la sculpture les relit ; sinon elle montre le modèle initial.
 */
export interface LiveNote {
  status: NoteStatus;
  day: number;
  /** Case de la grille de l'atelier (0 à 2) ; la rangée 0 est en haut. */
  gx: number;
  gy: number;
}
export interface Live {
  /** Empreinte des réglages : deux réglages identiques ont la même clé. */
  key: string;
  notes: readonly LiveNote[];
}

/** Réglages de l'atelier (statuts nommés) vers l'état de la sculpture ; une entrée inconnue est ignorée. */
export function liveOf(
  notes: ReadonlyArray<{
    status: string;
    day: number;
    gx: number;
    gy: number;
  }>
): Live {
  const list: LiveNote[] = notes.slice(0, 3).map((note, i) => {
    const status = STATUS_KEYS.indexOf(
      note.status as (typeof STATUS_KEYS)[number]
    );
    return {
      status: (status < 0 ? NOTES[i].status : status) as NoteStatus,
      day: Math.min(7, Math.max(1, Math.round(note.day))),
      gx: Math.min(2, Math.max(0, Math.round(note.gx))),
      gy: Math.min(2, Math.max(0, Math.round(note.gy))),
    };
  });
  return {
    key: list.map((n) => `${n.status}${n.day}${n.gx}${n.gy}`).join('-'),
    notes: list,
  };
}

const overlays = new Map<string, Snapshot>();
/**
 * Instantané avec les réglages de l'atelier appliqués aux notes N01 à N03. Les modifications du scénario ne
 * touchent que les autres notes : la superposition est la même à chaque révision. Mémorisée (taille bornée).
 */
function overlay(snapshot: Snapshot, live: Live | undefined): Snapshot {
  if (!live || live.notes.length === 0) return snapshot;
  const key = `${SNAPSHOTS.indexOf(snapshot)}|${live.key}`;
  let out = overlays.get(key);
  if (!out) {
    if (overlays.size > 96) overlays.clear();
    out = {
      rev: snapshot.rev,
      links: snapshot.links,
      notes: snapshot.notes.map((note, i) => {
        const l = live.notes[i];
        return l
          ? {
              ...note,
              status: l.status,
              day: l.day,
              cx: l.gx,
              cy: 2 - l.gy,
              layer: 0,
            }
          : note;
      }),
    };
    overlays.set(key, out);
  }
  return out;
}

/** Lecteur du modèle : chaque lecteur garde son propre état, réutilisé d'un appel à l'autre. */
export function modelReader(): (time: number, live?: Live) => ModelState {
  const shared: ModelState = {
    cur: SNAPSHOTS[0],
    prev: SNAPSHOTS[0],
    k: 1,
    since: 99,
    last: -1,
  };
  let memoTime = NaN;
  let memoLive: Live | undefined;
  return (time: number, live?: Live): ModelState => {
    if (time === memoTime && live === memoLive) return shared;
    memoTime = time;
    memoLive = live;
    const p = wrap(time);
    let last = -1;
    for (let i = 0; i < SCRIPT.length; i += 1) if (SCRIPT[i].at <= p) last = i;
    if (last < 0) {
      // Avant la première modification : on sort de la remise à zéro du cycle précédent.
      const reset = SCRIPT.length - 1;
      const since = p + PERIOD - SCRIPT[reset].at;
      shared.cur = overlay(SNAPSHOTS[0], live);
      shared.prev = overlay(SNAPSHOTS[reset], live);
      shared.k = easeK(since / TWEEN);
      shared.since = since;
      shared.last = reset;
      return shared;
    }
    const since = p - SCRIPT[last].at;
    shared.cur = overlay(
      last === SCRIPT.length - 1 ? SNAPSHOTS[0] : SNAPSHOTS[last + 1],
      live
    );
    shared.prev = overlay(SNAPSHOTS[last], live);
    shared.k = easeK(since / TWEEN);
    shared.since = since;
    shared.last = last;
    return shared;
  };
}

/** Etat du modèle à l'instant `time`, sans mémoire partagée (tests, usages ponctuels). */
export const modelAt = (time: number, live?: Live): ModelState => ({
  ...modelReader()(time, live),
});

/** Index de projection : 0 canvas, 1 Kanban, 2 chronologie. */
export type Projection = 0 | 1 | 2;
export const PROJECTIONS = ['canvas', 'kanban', 'timeline'] as const;

/** Projection montrée automatiquement à l'instant `time` (lectures de 8 s, vol de 0,6 s avant l'échéance). */
export function autoProjection(time: number): Projection {
  const p = wrap(time + 0.6);
  return Math.min(2, Math.floor(p / 8)) as Projection;
}
