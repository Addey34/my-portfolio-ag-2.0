import {
  Module,
  SceneBuilder,
  quatId,
  quatZ,
  ramp,
  setBox,
  type Placement,
  type SelFrame,
  type SelectionScene,
} from '../selection/kit';
import {
  LAG,
  NOTES,
  POSTER,
  RELATIONS,
  modelReader,
  type ModelState,
  type NoteStatus,
} from './model';
import { layoutOf, paramsOf, type Params } from './layouts';

/**
 * MagNotes — « Moteur de projections » (PORT-3D-MAGNOTES-001).
 *
 * Un registre au sol porte le modèle (une fiche d'identité par note, une rangée de relations) ; au-dessus, les
 * mêmes douze documents se réorganisent en trois lectures : un canvas en profondeur relié par des barres
 * orthogonales, un Kanban par statut, une chronologie par jour. Chaque fiche garde sa forme (longueur du contenu) et
 * son identité ; seuls changent sa place et la teinte de son statut. Une modification du modèle s'inscrit d'abord
 * dans le registre, puis les fiches la suivent. Tout est une fonction pure du temps et de la projection.
 *
 * Sortie (`depart`, vers les études) : les fiches s'alignent en file d'attente en profondeur, puis la file se replie.
 */

/** Teintes de la matière : statuts fictifs (4 à 6), liens au rose de MagNotes (3), papier des fiches (7), acier (8). */
export const TONE_STATUS: readonly number[] = [4, 5, 6];
const TONE_LINK = 3;
const TONE_PAPER = 7;
const TONE_STEEL = 8;

export const NOTE_COUNT = NOTES.length;

const views = modelReader();
const viewsFrom = modelReader();
const registry = modelReader();
const tOf = (f: SelFrame): number => f.time + POSTER;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Poids de chaque projection (0 à 1) selon la projection `u` : l'ancienne s'efface d'abord, la nouvelle se monte ensuite. */
export function weights(u: number, out: number[] = [0, 0, 0]): number[] {
  const v = ((u % 3) + 3) % 3;
  const seg = Math.floor(v);
  const fr = v - seg;
  out[0] = out[1] = out[2] = 0;
  out[seg % 3] = 1 - ramp(fr, 0.02, 0.4);
  out[(seg + 1) % 3] = ramp(fr, 0.6, 0.98);
  return out;
}

interface Pt {
  x: number;
  y: number;
  z: number;
}

/** Place de la fiche `i` dans la projection `p`, selon l'état du modèle vu par les lectures (en retard sur le registre). */
function slot(
  st: ModelState,
  p: number,
  i: number,
  compact: boolean,
  out: Pt
): Pt {
  const a = layoutOf(st.prev, compact).pos;
  const b = layoutOf(st.cur, compact).pos;
  const o = (p * NOTE_COUNT + i) * 3;
  out.x = mix(a[o], b[o], st.k);
  out.y = mix(a[o + 1], b[o + 1], st.k);
  out.z = mix(a[o + 2], b[o + 2], st.k);
  return out;
}

const pc: Pt = { x: 0, y: 0, z: 0 };
/**
 * Place de la fiche `i` dans la projection `p` pour le cadre `f` : les réglages de l'atelier (N01 à N03) sont relus,
 * et un changement de réglage glisse de l'ancienne place à la nouvelle (`liveK`).
 */
function slotAt(
  f: SelFrame,
  p: number,
  i: number,
  compact: boolean,
  out: Pt
): Pt {
  const t = tOf(f) - LAG;
  slot(views(t, f.live), p, i, compact, out);
  const k = f.liveK ?? 1;
  if (f.liveFrom && k < 1) {
    slot(viewsFrom(t, f.liveFrom), p, i, compact, pc);
    out.x = mix(pc.x, out.x, k);
    out.y = mix(pc.y, out.y, k);
    out.z = mix(pc.z, out.z, k);
  }
  return out;
}

const pa: Pt = { x: 0, y: 0, z: 0 };
const pb: Pt = { x: 0, y: 0, z: 0 };

/** Fiche `i` : position, roulis en vol et sortie en file d'attente. */
function notePlace(
  i: number,
  f: SelFrame,
  compact: boolean,
  q: Params,
  out: Placement
): void {
  const v = (((f.proj ?? 0) % 3) + 3) % 3;
  const seg = Math.floor(v);
  const fr = v - seg;
  const from = seg % 3;
  const to = (seg + 1) % 3;
  slotAt(f, from, i, compact, pa);
  let x = pa.x;
  let y = pa.y;
  let z = pa.z;
  let roll = 0;
  if (fr > 0) {
    slotAt(f, to, i, compact, pb);
    // Départ en vague (de la première fiche à la dernière), arc vers la caméra et léger roulis.
    const d = (i / Math.max(1, NOTE_COUNT - 1)) * 0.4;
    const e = ramp(fr, d, d + 0.6);
    const lift = Math.sin(Math.PI * e);
    x = mix(pa.x, pb.x, e);
    y = mix(pa.y, pb.y, e) + lift * 1.1;
    z = mix(pa.z, pb.z, e) + lift * 3.2;
    roll = lift * 0.3 * (i % 2 === 0 ? 1 : -1);
  }
  const ex = f.depart ?? 0;
  if (ex > 0) {
    // File d'attente en profondeur : la première fiche devant, les autres en retrait.
    const m = ramp(ex, (i / NOTE_COUNT) * 0.18, 0.5 + (i / NOTE_COUNT) * 0.18);
    const qz = (NOTE_COUNT / 2 - i) * q.cw * 0.45;
    x = mix(x, 0, m);
    y = mix(y, 0.2, m);
    z = mix(z, qz, m);
    roll *= 1 - m;
  }
  out.px = x;
  out.py = y;
  out.pz = z;
  out.s = 1;
  if (roll !== 0) quatZ(out, roll);
  else quatId(out);
}

/** Repli final : la file converge vers le centre de la composition et disparaît. */
function root(): Module {
  return new Module(0, (f, out) => {
    const s = Math.max(0, 1 - ramp(f.depart ?? 0, 0.55, 1));
    out.s = s;
    out.px = 0;
    out.py = 0;
    out.pz = 0;
  });
}

interface Ctx {
  b: SceneBuilder;
  m: Module;
  q: Params;
  compact: boolean;
  floor: number;
}

/** Part de la structure conservée pendant la sortie (elle se replie avant les fiches). */
const keep = (f: SelFrame): number => 1 - ramp(f.depart ?? 0, 0, 0.35);

/* ------------------------------------------------------------------ */
/* Registre : le modèle, au sol                                          */
/* ------------------------------------------------------------------ */
function addRegistry({ b, m, q, floor }: Ctx): void {
  const wPlat = q.w - 5;
  b.fixed(
    'g',
    m,
    [0, floor + 0.45, (q.ledgerZ - q.dz) / 2],
    [wPlat, 0.9, q.ledgerZ + q.dz + 4.8],
    {}
  );
  const plateW = NOTE_COUNT * q.tileDx + 1.2;
  b.fixed('a', m, [0, floor + 1.08, q.ledgerZ - 0.5], [plateW, 0.36, 4.4], {
    tone: TONE_LINK,
  });
  const top = floor + 1.26;
  NOTES.forEach((note, i) => {
    const x = (i - (NOTE_COUNT - 1) / 2) * q.tileDx;
    const z = q.ledgerZ + 0.7;
    // Repère d'identité : plot, bloc de statut, barre du jour.
    b.fixed('g', m, [x, top + 0.17, z], [1.35, 0.34, 1.35], {});
    b.cube(
      'o',
      m,
      (p, f) => {
        const st = registry(tOf(f), f.live);
        const status = st.cur.notes[i].status;
        const flash = changed(st, i) ? 1 - ramp(st.since, 0, 1.5) : 0;
        setBox(p, x - 0.12, top + 0.34 + 0.3, z, 0.8, 0.6, 0.8);
        p.tone = TONE_STATUS[status];
        p.glow = 0.1 + 0.9 * flash;
      },
      { tone: TONE_STATUS[note.status], glow: 0.1 }
    );
    b.cube(
      'a',
      m,
      (p, f) => {
        const st = registry(tOf(f), f.live);
        const day = st.cur.notes[i].day;
        const h = 0.22 + day * 0.2;
        setBox(p, x + 0.5, top + 0.34 + h / 2, z + 0.1, 0.22, h, 0.5);
      },
      { tone: 0 }
    );
  });
  // Rangée des relations : un repère rose par relation présente.
  RELATIONS.forEach((_r, r) => {
    const x = (r - (RELATIONS.length - 1) / 2) * q.tileDx * 1.15;
    const z = q.ledgerZ - 1.4;
    b.cube(
      'o',
      m,
      (p, f) => {
        const st = registry(tOf(f), f.live);
        const present = st.cur.links[r];
        const born = changed(st, r, true) ? ramp(st.since, 0, 0.9) : 1;
        const s = present * born;
        const k = present > 0 ? Math.max(0.0001, s) : 0.0001;
        setBox(p, x, top + 0.3, z, 0.7 * k, 0.5 * k, 0.7 * k);
        p.glow = 0.2 + (present > 0 && born < 1 ? 0.8 : 0);
      },
      { tone: TONE_LINK, glow: 0.2 }
    );
  });
}

/** Vrai si la dernière modification touche la note (ou la relation) `index`. */
function changed(st: ModelState, index: number, link = false): boolean {
  if (st.last < 0) return false;
  if (link) return st.prev.links[index] !== st.cur.links[index];
  const a = st.prev.notes[index];
  const c = st.cur.notes[index];
  return a.status !== c.status || a.day !== c.day;
}

/* ------------------------------------------------------------------ */
/* Fiches                                                                */
/* ------------------------------------------------------------------ */
function addCards({ b, q, compact }: Ctx, root: Module): Module[] {
  const mods: Module[] = [];
  NOTES.forEach((note, i) => {
    const mod = new Module(
      i + 1,
      (f, out) => notePlace(i, f, compact, q, out),
      root
    );
    mods.push(mod);
    b.fixed('o', mod, [0, 0, 0], [q.cw, q.ch, q.ct], { tone: TONE_PAPER });
    // Bandeau de statut : suit le modèle (en retard sur le registre) ; l'éclat signale le changement.
    b.cube(
      'o',
      mod,
      (p, f) => {
        const st = views(tOf(f) - LAG, f.live);
        const status: NoteStatus =
          st.k > 0.5 ? st.cur.notes[i].status : st.prev.notes[i].status;
        const flash = changed(st, i) ? 1 - ramp(st.since, 0.2, 1.6) : 0;
        setBox(p, 0, q.ch / 2 - 0.3, 0.06, q.cw, 0.6, q.ct + 0.12);
        p.tone = TONE_STATUS[status];
        p.glow = 0.08 + 0.7 * flash;
      },
      { tone: TONE_STATUS[note.status], glow: 0.08 }
    );
    // Lignes de contenu : leur nombre est une propriété de la note, jamais modifiée par une projection.
    for (let j = 0; j < note.lines; j += 1) {
      const w = q.cw * (j % 2 === 0 ? 0.68 : 0.46);
      b.fixed(
        'g',
        mod,
        [-q.cw / 2 + 0.3 + w / 2, q.ch / 2 - 0.95 - j * 0.38, q.ct / 2 + 0.08],
        [w, 0.2, 0.16],
        {}
      );
    }
  });
  return mods;
}

/* ------------------------------------------------------------------ */
/* Structures propres à chaque projection                                */
/* ------------------------------------------------------------------ */
const wv = [0, 0, 0];
/** Poids de la projection `p` à l'instant du cadre, avec le repli de sortie. */
const weightOf = (f: SelFrame, p: number): number => {
  weights(f.proj ?? 0, wv);
  return wv[p] * keep(f);
};

/** Canvas : cage de profondeur (rails le long de z, repères de strates) et liens orthogonaux entre notes. */
function addCanvas({ b, m, q, compact }: Ctx): void {
  const xr = 1.5 * q.sx + q.shiftX + q.cw / 2 + 1.0;
  const y = q.yo - 1.5 * q.sy - q.shiftY - q.ch / 2 - 0.9;
  for (const side of [-1, 1]) {
    b.cube(
      'o',
      m,
      (p, f) => {
        const w = weightOf(f, 0);
        setBox(p, side * xr, y, 0, 0.36 * w, 0.36 * w, (2 * q.dz + 3) * w);
      },
      { tone: TONE_STEEL }
    );
    for (const layer of [0, 1, 2]) {
      b.cube(
        'o',
        m,
        (p, f) => {
          const w = weightOf(f, 0);
          setBox(
            p,
            side * xr,
            y + 0.3,
            (1 - layer) * q.dz,
            0.7 * w,
            0.7 * w,
            0.7 * w
          );
        },
        { tone: TONE_PAPER }
      );
    }
  }
  // Liens : trois tronçons par relation (x, y puis z), tracés depuis la fiche de départ.
  const A: Pt = { x: 0, y: 0, z: 0 };
  const B: Pt = { x: 0, y: 0, z: 0 };
  const index = new Map(NOTES.map((note, i) => [note.id, i]));
  RELATIONS.forEach((rel, r) => {
    const ia = index.get(rel.from) ?? 0;
    const ib = index.get(rel.to) ?? 0;
    for (let j = 0; j < 3; j += 1) {
      b.cube(
        'o',
        m,
        (p, f) => {
          const st = views(tOf(f) - LAG, f.live);
          slotAt(f, 0, ia, compact, A);
          slotAt(f, 0, ib, compact, B);
          const present = mix(st.prev.links[r], st.cur.links[r], st.k);
          const g = present * weightOf(f, 0);
          const px = [A.x, B.x, B.x, B.x];
          const py = [A.y, A.y, B.y, B.y];
          const pz = [A.z, A.z, A.z, B.z];
          const grow = ramp(g, j * 0.28, j * 0.28 + 0.44);
          const dx = (px[j + 1] - px[j]) * grow;
          const dy = (py[j + 1] - py[j]) * grow;
          const dz = (pz[j + 1] - pz[j]) * grow;
          const t = 0.34 * Math.min(1, grow * 8);
          setBox(
            p,
            px[j] + dx / 2,
            py[j] + dy / 2,
            pz[j] + dz / 2,
            Math.abs(dx) + t,
            Math.abs(dy) + t,
            Math.abs(dz) + t
          );
        },
        { tone: TONE_LINK, glow: 0.12 }
      );
    }
  });
}

/** Kanban : montants, titres de colonnes teintés par statut, rail de pied. */
function addKanban({ b, m, q }: Ctx): void {
  const top = q.kTop + q.ch / 2 + 0.9;
  const bottom = q.kTop - 4 * q.kPitch - q.ch / 2 - 0.55;
  const h = top - bottom;
  for (let k = 0; k < 4; k += 1) {
    const x = (k - 1.5) * q.colDx;
    b.cube(
      'o',
      m,
      (p, f) => {
        const w = weightOf(f, 1);
        setBox(p, x, bottom + h / 2, 0, 0.42 * w, h * w, 0.42 * w);
      },
      { tone: TONE_STEEL }
    );
  }
  for (let s = 0; s < 3; s += 1) {
    const x = (s - 1) * q.colDx;
    b.cube(
      'o',
      m,
      (p, f) => {
        const w = weightOf(f, 1);
        setBox(p, x, top, 0, (q.colDx - 0.9) * w, 0.7 * w, 1.3 * w);
      },
      { tone: TONE_STATUS[s], glow: 0.1 }
    );
    b.cube(
      'o',
      m,
      (p, f) => {
        const w = weightOf(f, 1);
        setBox(p, x, bottom, 0, (q.colDx - 0.9) * w, 0.45 * w, 1.5 * w);
      },
      { tone: TONE_STEEL }
    );
  }
}

/** Chronologie : rails de rangées par statut et échelle des sept jours (marches de hauteur croissante). */
function addTimeline({ b, m, q }: Ctx): void {
  const span = 6 * q.dayDx + q.cw + 0.8;
  for (let lane = 0; lane < 3; lane += 1) {
    const y = q.laneY - lane * q.laneDy - q.ch / 2 - 0.4;
    b.cube(
      'o',
      m,
      (p, f) => {
        const w = weightOf(f, 2);
        setBox(p, 0, y, 0, span * w, 0.34 * w, 0.5 * w);
      },
      { tone: TONE_STEEL }
    );
    b.cube(
      'o',
      m,
      (p, f) => {
        const w = weightOf(f, 2);
        setBox(p, -span / 2 - 0.9, y + 0.5, 0, 0.7 * w, 0.7 * w, 0.7 * w);
      },
      { tone: TONE_STATUS[lane], glow: 0.1 }
    );
  }
  const yTop = q.laneY + q.ch / 2 + 1.0;
  for (let d = 1; d <= 7; d += 1) {
    const x = (d - 4) * q.dayDx;
    const h = 0.5 + d * 0.28;
    b.cube(
      'o',
      m,
      (p, f) => {
        const w = weightOf(f, 2);
        setBox(p, x, yTop + (h * w) / 2, 0, 0.55 * w, h * w, 0.55 * w);
      },
      { tone: TONE_PAPER }
    );
  }
}

/* ------------------------------------------------------------------ */
/* Composition                                                           */
/* ------------------------------------------------------------------ */
function build(compact: boolean): SelectionScene {
  const q = paramsOf(compact);
  const b = new SceneBuilder();
  const m = root();
  const ctx: Ctx = { b, m, q, compact, floor: -q.h / 2 };
  addRegistry(ctx);
  addCanvas(ctx);
  addKanban(ctx);
  addTimeline(ctx);
  addCards(ctx, m);
  return {
    id: 'magnotes',
    extent: { w: q.w, h: q.h },
    view: { yaw: 0.34, pitch: 0.36 },
    g: b.g,
    a: b.a,
    o: b.o,
    anchors: [[0, 0, 0]],
    order: b.order,
  };
}

const cache: Array<SelectionScene | undefined> = [];
/** Composition de MagNotes (large ou étroite), construite une fois : aucune graine ne la modifie. */
export function magnotesScene(compact: boolean = false): SelectionScene {
  const k = compact ? 1 : 0;
  return (cache[k] ??= build(compact));
}
