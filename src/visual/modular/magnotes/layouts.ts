import { NOTES, type Note, type Snapshot } from './model';

/**
 * MagNotes — les trois projections du même modèle (PORT-3D-MAGNOTES-001).
 *
 * Chaque projection est une fonction pure d'un instantané du modèle : elle ne mémorise rien et ne modifie pas
 * les notes. Unités : cellules du parcours ; repère x à droite, y vers le haut, z vers la caméra.
 * Le canvas range les fiches par strates de profondeur, le Kanban par statut, la chronologie par jour (et par statut).
 */
export interface Params {
  /** Fiche : largeur, hauteur, épaisseur. */
  cw: number;
  ch: number;
  ct: number;
  /** Canvas : pas des colonnes, des rangées et des strates ; décalage latéral et vertical de chaque strate. */
  sx: number;
  sy: number;
  dz: number;
  shiftX: number;
  shiftY: number;
  yo: number;
  /** Kanban : pas des colonnes, hauteur de la première fiche, pas vertical. */
  colDx: number;
  kTop: number;
  kPitch: number;
  /** Chronologie : pas des jours, hauteur de la rangée du haut, pas des rangées. */
  dayDx: number;
  laneY: number;
  laneDy: number;
  /** Registre : pas des repères, hauteur et profondeur. */
  tileDx: number;
  ledgerY: number;
  ledgerZ: number;
  /** Etendue de cadrage (cellules). */
  w: number;
  h: number;
}

export const WIDE: Params = {
  cw: 3.6,
  ch: 2.5,
  ct: 0.9,
  sx: 6.2,
  sy: 4.5,
  dz: 6.4,
  shiftX: 1.9,
  shiftY: 1.15,
  yo: 1.6,
  colDx: 7.6,
  kTop: 6.4,
  kPitch: 2.95,
  dayDx: 3.95,
  laneY: 5.4,
  laneDy: 4.6,
  tileDx: 1.95,
  ledgerY: -8.15,
  ledgerZ: 4.6,
  w: 30,
  h: 21,
};
export const COMPACT: Params = {
  cw: 3.1,
  ch: 2.15,
  ct: 0.8,
  sx: 5.2,
  sy: 3.9,
  dz: 5.2,
  shiftX: 1.6,
  shiftY: 1.0,
  yo: 1.4,
  colDx: 6.6,
  kTop: 5.6,
  kPitch: 2.55,
  dayDx: 3.4,
  laneY: 4.7,
  laneDy: 4.0,
  tileDx: 1.75,
  ledgerY: -7.4,
  ledgerZ: 4.2,
  w: 25,
  h: 19,
};

export interface Layout {
  /** Position du centre de la fiche i dans la projection p : ((p * N + i) * 3). */
  pos: Float64Array;
  /** Quantité de fiches dans chaque colonne du Kanban (hauteur de ses cadres). */
  columns: readonly number[];
  /** Fiches par (jour, rangée) de la chronologie, pour la cascade. */
  buckets: readonly number[];
}

const N = NOTES.length;
const byKanban = (a: Note, b: Note): number =>
  a.day - b.day || (a.id < b.id ? -1 : 1);

function build(snapshot: Snapshot, q: Params): Layout {
  const pos = new Float64Array(3 * N * 3);
  const columns = [0, 0, 0];
  const buckets = new Array<number>(7 * 3).fill(0);
  const notes = snapshot.notes;
  // Canvas : place enregistrée de chaque note, une strate de profondeur par rangée de fond.
  notes.forEach((note, i) => {
    const l = note.layer;
    const o = (0 * N + i) * 3;
    pos[o] = (note.cx - 1.5) * q.sx + (l - 1) * q.shiftX;
    pos[o + 1] = q.yo + (note.cy - 1) * q.sy + (l - 1) * q.shiftY;
    pos[o + 2] = (1 - l) * q.dz;
  });
  // Kanban : une colonne par statut, les fiches rangées par jour puis par identifiant.
  for (let s = 0; s < 3; s += 1) {
    const col = notes
      .map((note, i) => ({ note, i }))
      .filter((e) => e.note.status === s)
      .sort((a, b) => byKanban(a.note, b.note));
    columns[s] = col.length;
    col.forEach((e, rank) => {
      const o = (1 * N + e.i) * 3;
      pos[o] = (s - 1) * q.colDx;
      pos[o + 1] = q.kTop - rank * q.kPitch;
      pos[o + 2] = 0;
    });
  }
  // Chronologie : x = jour, une rangée par statut ; deux fiches du même jour et du même statut se superposent en cascade.
  notes.forEach((note, i) => {
    const lane = note.status;
    const slot = (note.day - 1) * 3 + lane;
    const k = buckets[slot];
    buckets[slot] += 1;
    const o = (2 * N + i) * 3;
    pos[o] = (note.day - 4) * q.dayDx + k * 0.5;
    pos[o + 1] = q.laneY - lane * q.laneDy - k * 0.55;
    pos[o + 2] = k * 0.8;
  });
  return { pos, columns, buckets };
}

const cache = new WeakMap<Snapshot, [Layout?, Layout?]>();
/** Les trois projections d'un instantané ; calculées une fois par instantané et par cadre. */
export function layoutOf(snapshot: Snapshot, compact: boolean): Layout {
  let entry = cache.get(snapshot);
  if (!entry) {
    entry = [];
    cache.set(snapshot, entry);
  }
  const k = compact ? 1 : 0;
  return (entry[k] ??= build(snapshot, compact ? COMPACT : WIDE));
}

export const paramsOf = (compact: boolean): Params =>
  compact ? COMPACT : WIDE;
