import { Quaternion, Vector3 } from 'three';
import { CELL, FORMATION_BOUNDS, MODULE_JOINT } from '../journeyFormations';
import { selectionScene, type SelFrame, type SelPlace } from '../selection';
import { Envelope, envelopeDip, type Vec3 } from '../grounding';
import { galaxyScene } from '../galaxy';
import { ludoraScene, type LudoraVariant } from '../ludora/scene';
import { magnotesScene } from '../magnotes/scene';
import { aigenScene, siteguardianScene, contactScene } from '../review007';
import type { RunSlot } from '../aigen/model';
import type { DiagFrame } from '../siteguardian/model';
import type { Live } from '../magnotes/model';
import { assignSlots, orderKey } from '../selection/transfer';
import {
  COMPACT_LAYOUTS,
  LAYOUTS,
  newXf,
  type Layout,
  type Place,
  type Xf,
} from './layouts';

/**
 * Passage de la Stack aux configurations de Solutions, et d'une configuration
 * à l'autre. Tout est une fonction pure de l'état (`SolState`) et du temps :
 * le même état donne la même image, donc chaque transformation se rejoue à
 * l'envers avec le défilement. Les pièces partent en retard les unes des autres,
 * décrivent un arc vers l'extérieur et se retournent un peu en vol.
 */
export interface SolState {
  inspection?: {
    kind: 'galaxy' | 'ludora' | 'magnotes';
    selected: number;
    amount: number;
    weight: number;
    width: number;
    height: number;
  };
  /** Construction de Solutions depuis la Stack : 0 (gyroscope) à 1 (forme prête). */
  build: number;
  /** Configuration quittée, configuration visée et avancement de l'une vers l'autre. */
  a: number;
  b: number;
  k: number;
  /** Formation de Sélection : 0 (réalisation de Solutions) à 1 (composition de Sélection). */
  exit: number;
  /** Départ de Sélection vers Galaxy (PORT-3D-SELECTION-001) : 0 (composition entière) à 1 (repliée sur Galaxy). */
  leave?: number;
  /** Mise en avant de chaque projet de Sélection, de 0 à 1 (déjà lissée). */
  focus?: readonly number[];
  /** Galaxy : rayons affichés des orbites Terre, Jupiter, Neptune (échelle du chapitre) et départ vers le suivant. */
  radii?: readonly number[];
  /** Galaxy → Ludora : 0 (table d'échelle entière) à 1 (salle des règles formée). */
  depart?: number;
  /** Ludora → MagNotes : 0 (salle des règles entière) à 1 (moteur de projections formé). */
  dep2?: number;
  /** MagNotes → AIGen (PORT-3D-AIGEN-001) : 0 (moteur de projections entier) à 1 (atelier de calcul formé). */
  dep3?: number;
  /** AIGen → SiteGuardian (PORT-3D-SITEGUARDIAN-001) : 0 (atelier de calcul entier) à 1 (portique de vérification formé). */
  dep4?: number;
  /** SiteGuardian → Contact (PORT-3D-CONTACT-003) : 0 (portique entier) à 1 (lettre assemblée, cachet posé). */
  dep5?: number;
  /** SiteGuardian : état du laboratoire de résilience (absent : cycle de démonstration). */
  diag?: DiagFrame;
  /** AIGen : états des tâches du laboratoire d'exécution (absent : cycle de démonstration). */
  run?: readonly RunSlot[];
  /** MagNotes : projection montrée, de 0 (canvas) à 3 (cyclique : 1 Kanban, 2 chronologie). */
  proj?: number;
  /** MagNotes : réglages de l'atelier du chapitre (N01 à N03), leur état précédent et l'avancement de l'un vers l'autre. */
  live?: Live;
  liveFrom?: Live;
  liveK?: number;
  /** Jeu de la visite pour Ludora (graine) : 0 Puissance 4, 1 Nim, 2 Lights Out. */
  variant?: number;
  /** Avancement de la construction des configurations a et b : 0 (repos) à 1 (terminée). */
  wa: number;
  wb: number;
  /** 1 dans un cadre étroit (portrait) : la réalisation est resserrée ; 0 sinon. */
  compact?: number;
}

export type PieceKind = 'g' | 'a' | 'o' | 'pod' | 'core';

/** Nombre de cellules que représente une dimension de cube une fois le joint retiré (identique aux cubes de la Stack). */
const cubeSide = (cells: number): number =>
  Math.max(0.002, cells * CELL - MODULE_JOINT);

const SPAN = 0.55;
const smooth = (v: number): number => {
  const k = Math.min(1, Math.max(0, v));
  return k * k * (3 - 2 * k);
};
const hash = (value: number): number => {
  const x = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

const KIND_SEED: Record<PieceKind, number> = {
  g: 1,
  a: 2,
  o: 3,
  pod: 4,
  core: 5,
};

/** Retard d'une pièce (0 à 1) : propre à la pièce, indépendant de l'état. */
export function pieceDelay(kind: PieceKind, id: number): number {
  return hash(id * 7.31 + KIND_SEED[kind] * 91.7);
}

const qa = new Quaternion();
const qb = new Quaternion();
const qt = new Quaternion();
const axis = new Vector3();
const dir = new Vector3();

/** Une configuration (a ou b) : la place `id` de la finition `kind`, en unités monde du groupe. */
const slotA = newXf();
const slotB = newXf();
const mid = newXf();

/** Position de repli : au centre de la sculpture, de taille nulle. */
function hide(o: Xf, from?: Xf): void {
  if (from) {
    o.x = from.x;
    o.y = from.y;
    o.z = from.z;
    o.qx = from.qx;
    o.qy = from.qy;
    o.qz = from.qz;
    o.qw = from.qw;
    o.tone = from.tone;
    o.glow = from.glow;
  }
  o.sx = 0;
  o.sy = 0;
  o.sz = 0;
}

/**
 * Place de la pièce dans la configuration `config`, à l'instant `time`, en
 * unités monde du groupe : `centreY` est la hauteur (cellules) du centre de la
 * sculpture par rapport au pivot du groupe. Rend faux si la pièce n'a pas de
 * place dans cette configuration.
 */
export function placeIn(
  config: number,
  kind: PieceKind,
  slot: number,
  time: number,
  centreY: number,
  out: Xf,
  work: number,
  compact = false
): boolean {
  const layout = (compact ? COMPACT_LAYOUTS : LAYOUTS)[config];
  const list = listOf(layout, kind);
  const place: Place | undefined = list[slot];
  if (!place) return false;
  place(time, out, work);
  out.x *= CELL;
  out.y = (out.y + centreY) * CELL;
  out.z *= CELL;
  if (kind === 'core') {
    // Le cube de l'horloge est déjà à l'échelle de la cellule : sa taille est un facteur.
  } else if (kind === 'pod') {
    // Le module garde sa géométrie : sa taille est un facteur d'échelle.
  } else {
    out.sx = cubeSide(out.sx);
    out.sy = cubeSide(out.sy);
    out.sz = cubeSide(out.sz);
  }
  return true;
}

function listOf(layout: Layout, kind: PieceKind): Place[] {
  switch (kind) {
    case 'g':
      return layout.g;
    case 'a':
      return layout.a;
    case 'o':
      return layout.o;
    case 'pod':
      return layout.pods;
    default:
      return layout.core;
  }
}

/** Mélange de deux poses : position avec arc, orientation avec culbute, taille et teinte. */
function mix(
  from: Xf,
  to: Xf,
  m: number,
  id: number,
  swing: number,
  out: Xf
): void {
  const arc = Math.sin(Math.PI * m);
  // Une pièce qui bouge peu garde un arc court : le constructeur ne se disloque pas.
  swing *= Math.min(
    1,
    Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) / (CELL * 5)
  );
  const mx = from.x + (to.x - from.x) * m;
  const my = from.y + (to.y - from.y) * m;
  const mz = from.z + (to.z - from.z) * m;
  // L'arc part du centre vers l'extérieur : la matière s'ouvre puis se referme. R11 : la direction est lisse
  // en tout point (poussée radiale adoucie près du centre + une direction propre à la pièce, jamais nulle) ;
  // normaliser le seul rayon la faisait basculer d'un coup quand le trajet passait près du centre.
  const len = Math.hypot(mx, my, mz);
  const soft = 1 / (len + CELL * 3);
  dir.set(
    mx * soft + (hash(id * 1.3) - 0.5) * 0.7,
    my * soft + (hash(id * 2.9) - 0.5) * 0.7,
    mz * soft + (hash(id * 6.1) - 0.5) * 0.7
  );
  dir.normalize();
  const bulge = arc * swing * (0.6 + hash(id * 3.1) * 0.8);
  out.x = mx + dir.x * bulge;
  out.y = my + dir.y * bulge;
  out.z = mz + dir.z * bulge;
  qa.set(from.qx, from.qy, from.qz, from.qw);
  qb.set(to.qx, to.qy, to.qz, to.qw);
  qa.slerp(qb, m);
  if (arc > 0.001) {
    axis.set(hash(id * 1.7) - 0.5, hash(id * 2.3) - 0.5, hash(id * 4.1) - 0.5);
    if (axis.lengthSq() > 1e-6) {
      axis.normalize();
      qt.setFromAxisAngle(axis, arc * (hash(id * 5.9) - 0.5) * 2.6);
      qa.premultiply(qt);
    }
  }
  out.qx = qa.x;
  out.qy = qa.y;
  out.qz = qa.z;
  out.qw = qa.w;
  out.sx = from.sx + (to.sx - from.sx) * m;
  out.sy = from.sy + (to.sy - from.sy) * m;
  out.sz = from.sz + (to.sz - from.sz) * m;
  out.tone = m > 0.5 ? to.tone : from.tone;
  out.glow = from.glow + (to.glow - from.glow) * m;
}

/**
 * Échange sur place (R8) : la matière du magasin de la forme quittée rétrécit dans son alvéole, celle de
 * la forme visée grandit dans la sienne. Aucune pièce ne se déplace : elles restent dans leurs alvéoles,
 * donc aucune ne peut traverser le constructeur ni une autre pièce.
 */
/** Part de l'échange (de chaque côté) où la pièce rétrécit ou grandit ; le reste est à taille nulle. */
const DISSOLVE_SPLIT = 0.45;
function dissolve(from: Xf, to: Xf, m: number, out: Xf): void {
  const first = m < 0.5;
  const src = first ? from : to;
  // R11 : un court temps à taille nulle entre les deux moitiés : le changement de place se fait toujours
  // sur une pièce invisible, jamais sur une pièce encore perceptible.
  const keep = first
    ? 1 - smooth(m / DISSOLVE_SPLIT)
    : smooth((m - (1 - DISSOLVE_SPLIT)) / DISSOLVE_SPLIT);
  out.x = src.x;
  out.y = src.y;
  out.z = src.z;
  out.qx = src.qx;
  out.qy = src.qy;
  out.qz = src.qz;
  out.qw = src.qw;
  out.sx = src.sx * keep;
  out.sy = src.sy * keep;
  out.sz = src.sz * keep;
  out.tone = src.tone;
  out.glow = src.glow;
}

const copy = (from: Xf, to: Xf): void => {
  to.x = from.x;
  to.y = from.y;
  to.z = from.z;
  to.sx = from.sx;
  to.sy = from.sy;
  to.sz = from.sz;
  to.qx = from.qx;
  to.qy = from.qy;
  to.qz = from.qz;
  to.qw = from.qw;
  to.tone = from.tone;
  to.glow = from.glow;
};

/** Avancement d'une pièce dans une transition globale `k`, avec son retard. */
const progress = (k: number, delay: number): number =>
  smooth((k - delay * (1 - SPAN)) / SPAN);

/**
 * Pose finale d'une pièce de Solutions : de la pose `stack` (celle du
 * gyroscope, déjà en unités monde du groupe) vers la configuration choisie,
 * puis le repli vers Sélection. `stack` n'est pas modifié.
 */
export function solvePiece(
  kind: PieceKind,
  id: number,
  slot: number,
  stack: Xf,
  sol: SolState,
  time: number,
  centreY: number,
  out: Xf
): void {
  // Une place déjà atteinte écrase toutes les poses précédentes. En remontant
  // depuis le vol actif, conserver les replis des places absentes.
  let last = flights.length - 1;
  while (last >= 0 && !(sol[flights[last].key] ?? 0)) last--;
  if (last < 0)
    return solveOrigin(kind, id, slot, stack, sol, time, centreY, out, true);
  const target = flights[last];
  if (sol[target.key] === 1) {
    const index = target.slot(kind, sol, slot);
    if (index >= 0) return target.place(kind, index, sol, time, out);
    out.x = out.y = out.z = 0;
    out.sx = out.sy = out.sz = 0;
    out.qx = out.qy = out.qz = 0;
    out.qw = 1;
    out.tone = 0;
    out.glow = 0;
    return;
  }
  let source = last - 1;
  for (; source >= 0; source--) {
    const pose = flights[source];
    if (sol[pose.key] !== 1) continue;
    const index = pose.slot(kind, sol, slot);
    if (index < 0) continue;
    pose.place(kind, index, sol, time, out);
    break;
  }
  if (source < 0)
    solveOrigin(kind, id, slot, stack, sol, time, centreY, out, false);
  for (let i = source + 1; i <= last; i++) {
    const pose = flights[i];
    const amount = sol[pose.key] ?? 0;
    const index = pose.slot(kind, sol, slot);
    if (index < 0) {
      fold(out, amount, 0, 0, 0);
      continue;
    }
    pose.place(kind, index, sol, time, flightTarget);
    const rank = pose.rank(kind, sol, index);
    const m = progress(
      amount,
      0.04 + 0.56 * rank + 0.2 * pieceDelay(kind, id + pose.delay)
    );
    copy(out, selFrom);
    flyToSelection(selFrom, flightTarget, m, out, i);
  }
}

const flightTarget = newXf();
const flights = [
  {
    key: 'leave',
    slot: galaxySlotOf,
    place: placeGalaxy,
    rank: galaxyRank,
    delay: 1300,
  },
  {
    key: 'depart',
    slot: ludoraSlotOf,
    place: placeLudora,
    rank: ludoraRank,
    delay: 1700,
  },
  {
    key: 'dep2',
    slot: magnotesSlotOf,
    place: placeMagnotes,
    rank: magnotesRank,
    delay: 2100,
  },
  {
    key: 'dep3',
    slot: aigenSlotOf,
    place: placeAigen,
    rank: aigenRank,
    delay: 2500,
  },
  {
    key: 'dep4',
    slot: siteguardianSlotOf,
    place: placeSiteguardian,
    rank: siteguardianRank,
    delay: 2900,
  },
  {
    key: 'dep5',
    slot: contactSlotOf,
    place: placeContact,
    rank: contactRank,
    delay: 3300,
  },
] as const;

function solveOrigin(
  kind: PieceKind,
  id: number,
  slot: number,
  stack: Xf,
  sol: SolState,
  time: number,
  centreY: number,
  out: Xf,
  ground: boolean
): void {
  // Une fois le totem posé, sa place ne dépend plus de la forme précédente.
  if (sol.exit === 1) {
    const index = selectionSlotOf(kind, sol, slot, time);
    if (index >= 0) return placeSelection(kind, index, sol, time, out);
  }
  const compact = (sol.compact ?? 0) > 0.5;
  const hasA = placeIn(
    sol.a,
    kind,
    slot,
    time,
    centreY,
    slotA,
    sol.wa,
    compact
  );
  const hasB =
    sol.k > 0
      ? placeIn(sol.b, kind, slot, time, centreY, slotB, sol.wb, compact)
      : (copy(slotA, slotB), hasA);
  // Une pièce sans place dans une configuration y naît ou s'y résorbe sur place.
  if (!hasA && hasB) {
    copy(slotB, slotA);
    hide(slotA);
  } else if (hasA && !hasB) {
    copy(slotA, slotB);
    hide(slotB);
  } else if (!hasA && !hasB) {
    copy(stack, slotA);
    hide(slotA);
    copy(slotA, slotB);
  }
  if (sol.k > 0 && sol.k < 1) {
    const m = progress(sol.k, pieceDelay(kind, id + 500));
    // L'échange a lieu constructeur au repos : la matière se remplace sur place, sans vol.
    if (sol.wa <= 0 && sol.wb <= 0) dissolve(slotA, slotB, m, mid);
    else mix(slotA, slotB, m, id + 31, CELL * 4, mid);
  } else copy(sol.k >= 1 ? slotB : slotA, mid);
  // Pièce cachée dans la configuration : elle se résorbe là où elle était dans la Stack.
  if (mid.sx === 0 && mid.sy === 0 && mid.sz === 0) {
    mid.x = stack.x;
    mid.y = stack.y;
    mid.z = stack.z;
    mid.qx = stack.qx;
    mid.qy = stack.qy;
    mid.qz = stack.qz;
    mid.qw = stack.qw;
  }
  const build = buildWeight(kind, id, sol);
  // R11 : le relèvement suit le vol de chaque pièce (nul au repos, plein en vol), pas l'état global.
  // Échange au repos : la matière se remplace sur place, elle ne voyage pas, donc aucun relèvement (les poses de repos sont validées).
  const swapping = sol.k > 0 && sol.k < 1 && (sol.wa > 0 || sol.wb > 0);
  let flight = swapping ? swapWeight(sol.k) : 0;
  if (build > 0 && build < 1) flight = Math.max(flight, edge(build));
  if (build <= 0) copy(stack, out);
  else if (build >= 1) copy(mid, out);
  else {
    mix(stack, mid, build, id + 7, CELL * 2, out);
    const arc = 4 * build * (1 - build);
    out.y += arc * CELL * (kind === 'a' ? 4 : kind === 'o' ? 2 : 0.6);
    const keep = 1 - arc * 0.42;
    out.sx *= keep;
    out.sy *= keep;
    out.sz *= keep;
  }
  // PORT-3D-SELECTION-001 : la matière de Solutions se réorganise en composition de Sélection ; une pièce
  // sans place s'y résorbe sur place (repli de R11), une pièce cachée y naît.
  let exitFlight = 0;
  if (sol.exit > 0) {
    const slotS = selectionSlotOf(kind, sol, slot, time);
    // Libérer les longues traverses ensemble avant que la première pièce
    // quitte son logement, y compris les éléments qui ne rejoignent pas le totem.
    const side = CELL * 0.68;
    const release = smooth(sol.exit / 0.16);
    out.sx -= Math.max(0, out.sx - side) * release;
    out.sy -= Math.max(0, out.sy - side) * release;
    out.sz -= Math.max(0, out.sz - side) * release;
    if (slotS >= 0) {
      placeSelection(kind, slotS, sol, time, selTarget);
      // La sculpture se monte de bas en haut : le socle d'abord, les miniatures ensuite ; un léger désordre par pièce.
      const rank = selectionRank(kind, sol, slotS);
      // Le socle arrive avant la fin du changement de hauteur. Exprimer les
      // destinations dans le repère vertical courant jusqu'à la pose du totem.
      if (sol.exit < 1) {
        const layouts = compact ? COMPACT_LAYOUTS : LAYOUTS;
        const start = layouts[sol.a].extent.h;
        const height =
          start + (layouts[sol.b].extent.h - start) * smooth(sol.k);
        const rise = selectionScene(compact).extent.h - height;
        selTarget.y += (rise * CELL * (1 - smooth(sol.exit))) / 2;
      }
      const m = progress(
        sol.exit,
        0.06 + 0.86 * rank + 0.08 * pieceDelay(kind, id + 900)
      );
      copy(out, selFrom);
      // Replier à quai, voyager à gabarit réduit, déployer après la rotation.
      // Le décalage se mesure dans la progression de la pièce et reste réversible.
      const travel = Math.min(1, Math.max(0, (m - 0.18) / 0.64));
      // Adoucir la levée de l'arc aux deux jonctions avec la phase immobile.
      const ramp = travel < 0.5 ? travel : 1 - travel;
      const shoulder = 0.12;
      const eased =
        (ramp < shoulder
          ? (ramp * ramp) / (2 * shoulder)
          : ramp - shoulder / 2) /
        (1 - shoulder);
      flyToSelection(selFrom, selTarget, travel < 0.5 ? eased : 1 - eased, out);
      const fan = 4 * eased * (1 - eased);
      out.x += fan * selTarget.x * 0.34;
      // Une dalle conserve son épaisseur mais se replie avant de traverser
      // les bras. Les grandes faces ne se déploient qu'à leur place finale.
      const packed = smooth(m / 0.18) * smooth((1 - m) / 0.18);
      const gauge = side * (1 - fan * 0.34);
      out.sx -= Math.max(0, out.sx - gauge) * packed;
      out.sy -= Math.max(0, out.sy - gauge) * packed;
      out.sz -= Math.max(0, out.sz - gauge) * packed;
      exitFlight = edge(travel);
    } else
      fold(out, Math.max(0, (sol.exit - 0.16) / 0.54), 0, centreY * CELL, 0);
  }
  if (!ground) return;
  if (sol.exit <= 0) {
    if (flight > 0) keepAboveFloor(kind, sol, out, flight);
  } else if (exitFlight > 0) keepAboveFloor(kind, sol, out, exitFlight);
}

const galFrame: SelFrame = {
  time: 0,
  focus: [0, 0, 0],
  compact: false,
  leave: 0,
  radii: [0.43, 0.65, 1],
  depart: 0,
};

/** Place de Galaxy (cellules → unités monde du groupe) d'une pièce de finition g, a ou o. */
function placeGalaxy(
  kind: PieceKind,
  index: number,
  sol: SolState,
  time: number,
  out: Xf
): void {
  const compact = (sol.compact ?? 0) > 0.5;
  const list = galaxyScene(compact)[kind as 'g' | 'a' | 'o'];
  galFrame.time = time;
  galFrame.compact = compact;
  galFrame.radii = sol.radii ?? GALAXY_COMPRESSED;
  // Le repli de Galaxy n'est plus utilisé par le parcours : sa composition reste entière jusqu'au vol vers Ludora.
  galFrame.depart = 0;
  list[index](galFrame, out);
  out.x *= CELL;
  out.y *= CELL;
  out.z *= CELL;
  out.sx = cubeSide(out.sx);
  out.sy = cubeSide(out.sy);
  out.sz = cubeSide(out.sz);
}
const GALAXY_COMPRESSED: readonly number[] = [0.43, 0.65, 1];

/** Rang de montage d'une place de Galaxy (0 : bas, 1 : haut), calculé au repos. */
const galaxyRanks = new Map<string, Float32Array>();
function galaxyRank(kind: PieceKind, sol: SolState, slot: number): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return 0;
  const compact = (sol.compact ?? 0) > 0.5;
  const key = `${compact ? 1 : 0}:${kind}`;
  let ranks = galaxyRanks.get(key);
  if (!ranks) {
    const scene = galaxyScene(compact);
    galFrame.time = 0;
    galFrame.compact = compact;
    galFrame.radii = GALAXY_COMPRESSED;
    galFrame.depart = 0;
    const list = scene[kind];
    const table = new Float32Array(list.length);
    list.forEach((place, i) => {
      place(galFrame, probe);
      table[i] = clamp01((probe.y + scene.extent.h / 2) / scene.extent.h);
    });
    galaxyRanks.set(key, table);
    ranks = table;
  }
  return ranks[slot] ?? 0;
}

/**
 * Association pièce → place de Galaxy : chaque pièce du totem (au repos, sans mise en avant) rejoint une place
 * de la composition de Galaxy ; −1 = pas de place (elle se replie sur place). Calculée une fois par
 * réalisation et par cadre. Les clés d'appariement des scènes (`order`) priment sur la hauteur au repos.
 */
const galaxySlotMaps = new Map<string, Int16Array>();
function galaxySlotOf(kind: PieceKind, sol: SolState, piece: number): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return -1;
  const compact = (sol.compact ?? 0) > 0.5;
  const key = `${sol.b}:${compact ? 1 : 0}:${kind}`;
  let map = galaxySlotMaps.get(key);
  if (!map) {
    const totem = selectionScene(compact);
    const count = selectionPieceCount(kind);
    selFrame.time = 0;
    selFrame.focus = NO_FOCUS;
    selFrame.compact = compact;
    selFrame.leave = 0;
    const totemKeys = totem[kind].map((place, i) => {
      place(selFrame, probe);
      return totem.order?.[kind][i] ?? orderKey(probe.x, probe.y, probe.z);
    });
    galFrame.time = 0;
    galFrame.compact = compact;
    galFrame.radii = GALAXY_COMPRESSED;
    galFrame.depart = 0;
    const slotKeys = galaxyKeys(kind, compact);
    const pieceKeys: (number | null)[] = [];
    for (let i = 0; i < count; i += 1) {
      const slotT = selectionSlotOf(kind, sol, i, 0);
      pieceKeys.push(slotT >= 0 ? (totemKeys[slotT] ?? null) : null);
    }
    map = assignSlots(pieceKeys, slotKeys);
    galaxySlotMaps.set(key, map);
  }
  return piece < map.length ? map[piece] : -1;
}

/** Clés d'appariement des places de Galaxy d'une finition, au repos (échelle comprimée). */
const galaxyKeyTables = new Map<string, number[]>();
function galaxyKeys(kind: 'g' | 'a' | 'o', compact: boolean): number[] {
  const key = `${compact ? 1 : 0}:${kind}`;
  let keys = galaxyKeyTables.get(key);
  if (!keys) {
    const galaxy = galaxyScene(compact);
    galFrame.time = 0;
    galFrame.compact = compact;
    galFrame.radii = GALAXY_COMPRESSED;
    galFrame.depart = 0;
    keys = galaxy[kind].map((place, i) => {
      place(galFrame, probe);
      const k = galaxy.order?.[kind][i];
      return k !== undefined && !Number.isNaN(k)
        ? k
        : orderKey(probe.x, probe.y, probe.z);
    });
    galaxyKeyTables.set(key, keys);
  }
  return keys;
}

const ludFrame: SelFrame = {
  time: 0,
  focus: [0, 0, 0],
  compact: false,
  leave: 0,
  depart: 0,
};
const variantOf = (sol: SolState): LudoraVariant =>
  Math.min(2, Math.max(0, Math.round(sol.variant ?? 0))) as LudoraVariant;

/** Place de Ludora (cellules → unités monde du groupe). */
function placeLudora(
  kind: PieceKind,
  index: number,
  sol: SolState,
  time: number,
  out: Xf
): void {
  const compact = (sol.compact ?? 0) > 0.5;
  const list = ludoraScene(compact, variantOf(sol))[kind as 'g' | 'a' | 'o'];
  ludFrame.time = time;
  ludFrame.compact = compact;
  // La salle reste entière : son départ est un vol vers MagNotes (voir `solvePiece`), non un repli.
  ludFrame.depart = 0;
  list[index](ludFrame, out);
  out.x *= CELL;
  out.y *= CELL;
  out.z *= CELL;
  out.sx = cubeSide(out.sx);
  out.sy = cubeSide(out.sy);
  out.sz = cubeSide(out.sz);
}

/** Rang de montage d'une place de Ludora (0 : bas, 1 : haut), calculé au repos. */
const ludoraRanks = new Map<string, Float32Array>();
function ludoraRank(kind: PieceKind, sol: SolState, slot: number): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return 0;
  const compact = (sol.compact ?? 0) > 0.5;
  const variant = variantOf(sol);
  const key = `${variant}:${compact ? 1 : 0}:${kind}`;
  let ranks = ludoraRanks.get(key);
  if (!ranks) {
    const scene = ludoraScene(compact, variant);
    ludFrame.time = 0;
    ludFrame.compact = compact;
    ludFrame.depart = 0;
    const list = scene[kind];
    const table = new Float32Array(list.length);
    list.forEach((place, i) => {
      place(ludFrame, probe);
      table[i] = clamp01((probe.y + scene.extent.h / 2) / scene.extent.h);
    });
    ludoraRanks.set(key, table);
    ranks = table;
  }
  return ranks[slot] ?? 0;
}

/**
 * Association pièce → place de Ludora : chaque pièce qui tient une place de Galaxy rejoint la place de Ludora de
 * même rang (hauteur, abscisse) ; celles qui n'en tiennent pas naissent sur les places restantes.
 */
const ludoraSlotMaps = new Map<string, Int16Array>();
function ludoraSlotOf(kind: PieceKind, sol: SolState, piece: number): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return -1;
  const compact = (sol.compact ?? 0) > 0.5;
  const variant = variantOf(sol);
  const key = `${sol.b}:${variant}:${compact ? 1 : 0}:${kind}`;
  let map = ludoraSlotMaps.get(key);
  if (!map) {
    const scene = ludoraScene(compact, variant);
    const gKeys = galaxyKeys(kind, compact);
    const count = selectionPieceCount(kind);
    ludFrame.time = 0;
    ludFrame.compact = compact;
    ludFrame.depart = 0;
    const slotKeys = scene[kind].map((place) => {
      place(ludFrame, probe);
      return orderKey(probe.x, probe.y, probe.z);
    });
    const pieceKeys: (number | null)[] = [];
    for (let i = 0; i < count; i += 1) {
      const slotG = galaxySlotOf(kind, sol, i);
      pieceKeys.push(slotG >= 0 ? (gKeys[slotG] ?? null) : null);
    }
    map = assignSlots(pieceKeys, slotKeys);
    ludoraSlotMaps.set(key, map);
  }
  return piece < map.length ? map[piece] : -1;
}

const magFrame: SelFrame = {
  time: 0,
  focus: [0, 0, 0],
  compact: false,
  leave: 0,
  depart: 0,
  proj: 0,
};

/** Place de MagNotes (cellules → unités monde du groupe). */
function placeMagnotes(
  kind: PieceKind,
  index: number,
  sol: SolState,
  time: number,
  out: Xf
): void {
  const compact = (sol.compact ?? 0) > 0.5;
  const list = magnotesScene(compact)[kind as 'g' | 'a' | 'o'];
  magFrame.time = time;
  magFrame.compact = compact;
  // Le repli de MagNotes n'est plus utilisé par le parcours : sa composition reste entière jusqu'au vol vers AIGen.
  magFrame.depart = 0;
  magFrame.proj = sol.proj ?? 0;
  magFrame.live = sol.live;
  magFrame.liveFrom = sol.liveFrom;
  magFrame.liveK = sol.liveK ?? 1;
  list[index](magFrame, out);
  out.x *= CELL;
  out.y *= CELL;
  out.z *= CELL;
  out.sx = cubeSide(out.sx);
  out.sy = cubeSide(out.sy);
  out.sz = cubeSide(out.sz);
}

/** Rang de montage d'une place de MagNotes (0 : bas, 1 : haut), calculé au repos. */
const magnotesRanks = new Map<string, Float32Array>();
function magnotesRank(kind: PieceKind, sol: SolState, slot: number): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return 0;
  const compact = (sol.compact ?? 0) > 0.5;
  const key = `${compact ? 1 : 0}:${kind}`;
  let ranks = magnotesRanks.get(key);
  if (!ranks) {
    const scene = magnotesScene(compact);
    magFrame.time = 0;
    magFrame.compact = compact;
    magFrame.depart = 0;
    magFrame.proj = 0;
    magFrame.live = undefined;
    magFrame.liveFrom = undefined;
    magFrame.liveK = 1;
    const list = scene[kind];
    const table = new Float32Array(list.length);
    list.forEach((place, i) => {
      place(magFrame, probe);
      table[i] = clamp01((probe.y + scene.extent.h / 2) / scene.extent.h);
    });
    magnotesRanks.set(key, table);
    ranks = table;
  }
  return ranks[slot] ?? 0;
}

/**
 * Association pièce → place de MagNotes : chaque pièce qui tient une place de Ludora rejoint la place de MagNotes
 * de même rang (hauteur, abscisse) ; celles qui n'en tiennent pas naissent sur les places restantes.
 */
const magnotesSlotMaps = new Map<string, Int16Array>();
function magnotesSlotOf(kind: PieceKind, sol: SolState, piece: number): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return -1;
  const compact = (sol.compact ?? 0) > 0.5;
  const variant = variantOf(sol);
  const key = `${sol.b}:${variant}:${compact ? 1 : 0}:${kind}`;
  let map = magnotesSlotMaps.get(key);
  if (!map) {
    const scene = magnotesScene(compact);
    const lud = ludoraScene(compact, variant);
    const count = selectionPieceCount(kind);
    ludFrame.time = 0;
    ludFrame.compact = compact;
    ludFrame.depart = 0;
    const ludKeys = lud[kind].map((place) => {
      place(ludFrame, probe);
      return orderKey(probe.x, probe.y, probe.z);
    });
    magFrame.time = 0;
    magFrame.compact = compact;
    magFrame.depart = 0;
    magFrame.proj = 0;
    magFrame.live = undefined;
    magFrame.liveFrom = undefined;
    magFrame.liveK = 1;
    const slotKeys = scene[kind].map((place) => {
      place(magFrame, probe);
      return orderKey(probe.x, probe.y, probe.z);
    });
    const pieceKeys: (number | null)[] = [];
    for (let i = 0; i < count; i += 1) {
      const slotL = ludoraSlotOf(kind, sol, i);
      pieceKeys.push(slotL >= 0 ? (ludKeys[slotL] ?? null) : null);
    }
    map = assignSlots(pieceKeys, slotKeys);
    magnotesSlotMaps.set(key, map);
  }
  return piece < map.length ? map[piece] : -1;
}

const aigFrame: SelFrame = {
  time: 0,
  focus: [0, 0, 0],
  compact: false,
  leave: 0,
  depart: 0,
};

/** Place d'AIGen (cellules → unités monde du groupe) ; son repli (`depart`) n'est plus utilisé : la matière vole vers SiteGuardian. */
function placeAigen(
  kind: PieceKind,
  index: number,
  sol: SolState,
  time: number,
  out: Xf
): void {
  const compact = (sol.compact ?? 0) > 0.5;
  const list = aigenScene(compact)[kind as 'g' | 'a' | 'o'];
  aigFrame.time = time;
  aigFrame.compact = compact;
  aigFrame.depart = 0;
  aigFrame.run = sol.run;
  list[index](aigFrame, out);
  out.x *= CELL;
  out.y *= CELL;
  out.z *= CELL;
  out.sx = cubeSide(out.sx);
  out.sy = cubeSide(out.sy);
  out.sz = cubeSide(out.sz);
}

/** Rang de montage d'une place d'AIGen (0 : bas, 1 : haut), calculé au repos. */
const aigenRanks = new Map<string, Float32Array>();
function aigenRank(kind: PieceKind, sol: SolState, slot: number): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return 0;
  const compact = (sol.compact ?? 0) > 0.5;
  const key = `${compact ? 1 : 0}:${kind}`;
  let ranks = aigenRanks.get(key);
  if (!ranks) {
    const scene = aigenScene(compact);
    aigFrame.time = 0;
    aigFrame.compact = compact;
    aigFrame.depart = 0;
    aigFrame.run = undefined;
    const list = scene[kind];
    const table = new Float32Array(list.length);
    list.forEach((place, i) => {
      place(aigFrame, probe);
      table[i] = clamp01((probe.y + scene.extent.h / 2) / scene.extent.h);
    });
    aigenRanks.set(key, table);
    ranks = table;
  }
  return ranks[slot] ?? 0;
}

/**
 * Association pièce → place d'AIGen : chaque pièce qui tient une place de MagNotes rejoint la place d'AIGen de même
 * rang (hauteur, abscisse) ; celles qui n'en tiennent pas naissent sur les places restantes.
 */
const aigenSlotMaps = new Map<string, Int16Array>();
function aigenSlotOf(kind: PieceKind, sol: SolState, piece: number): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return -1;
  const compact = (sol.compact ?? 0) > 0.5;
  const variant = variantOf(sol);
  const key = `${sol.b}:${variant}:${compact ? 1 : 0}:${kind}`;
  let map = aigenSlotMaps.get(key);
  if (!map) {
    const scene = aigenScene(compact);
    const mag = magnotesScene(compact);
    const count = selectionPieceCount(kind);
    magFrame.time = 0;
    magFrame.compact = compact;
    magFrame.depart = 0;
    magFrame.proj = 0;
    magFrame.live = undefined;
    magFrame.liveFrom = undefined;
    magFrame.liveK = 1;
    const magKeys = mag[kind].map((place) => {
      place(magFrame, probe);
      return orderKey(probe.x, probe.y, probe.z);
    });
    aigFrame.time = 0;
    aigFrame.compact = compact;
    aigFrame.depart = 0;
    aigFrame.run = undefined;
    const slotKeys = scene[kind].map((place) => {
      place(aigFrame, probe);
      return orderKey(probe.x, probe.y, probe.z);
    });
    const pieceKeys: (number | null)[] = [];
    for (let i = 0; i < count; i += 1) {
      const slotM = magnotesSlotOf(kind, sol, i);
      pieceKeys.push(slotM >= 0 ? (magKeys[slotM] ?? null) : null);
    }
    map = assignSlots(pieceKeys, slotKeys);
    aigenSlotMaps.set(key, map);
  }
  return piece < map.length ? map[piece] : -1;
}

const sgFrame: SelFrame = {
  time: 0,
  focus: [0, 0, 0],
  compact: false,
  leave: 0,
  depart: 0,
};

/** Place de SiteGuardian (cellules → unités monde du groupe). */
function placeSiteguardian(
  kind: PieceKind,
  index: number,
  sol: SolState,
  time: number,
  out: Xf
): void {
  const compact = (sol.compact ?? 0) > 0.5;
  const list = siteguardianScene(compact)[kind as 'g' | 'a' | 'o'];
  sgFrame.time = time;
  sgFrame.compact = compact;
  // Le portique ne se replie plus : sa matière vole vers la lettre de Contact (`dep5`).
  sgFrame.depart = 0;
  sgFrame.diag = sol.diag;
  list[index](sgFrame, out);
  out.x *= CELL;
  out.y *= CELL;
  out.z *= CELL;
  out.sx = cubeSide(out.sx);
  out.sy = cubeSide(out.sy);
  out.sz = cubeSide(out.sz);
}

/** Rang de montage d'une place de SiteGuardian (0 : bas, 1 : haut), calculé au repos. */
const siteguardianRanks = new Map<string, Float32Array>();
function siteguardianRank(
  kind: PieceKind,
  sol: SolState,
  slot: number
): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return 0;
  const compact = (sol.compact ?? 0) > 0.5;
  const key = `${compact ? 1 : 0}:${kind}`;
  let ranks = siteguardianRanks.get(key);
  if (!ranks) {
    const scene = siteguardianScene(compact);
    sgFrame.time = 0;
    sgFrame.compact = compact;
    sgFrame.depart = 0;
    sgFrame.diag = undefined;
    const list = scene[kind];
    const table = new Float32Array(list.length);
    list.forEach((place, i) => {
      place(sgFrame, probe);
      table[i] = clamp01((probe.y + scene.extent.h / 2) / scene.extent.h);
    });
    siteguardianRanks.set(key, table);
    ranks = table;
  }
  return ranks[slot] ?? 0;
}

/**
 * Association pièce → place de SiteGuardian : chaque pièce qui tient une place d'AIGen rejoint la place de
 * SiteGuardian de même rang (hauteur, abscisse) ; celles qui n'en tiennent pas naissent sur les places restantes.
 */
const siteguardianSlotMaps = new Map<string, Int16Array>();
function siteguardianSlotOf(
  kind: PieceKind,
  sol: SolState,
  piece: number
): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return -1;
  const compact = (sol.compact ?? 0) > 0.5;
  const variant = variantOf(sol);
  const key = `${sol.b}:${variant}:${compact ? 1 : 0}:${kind}`;
  let map = siteguardianSlotMaps.get(key);
  if (!map) {
    const scene = siteguardianScene(compact);
    const aig = aigenScene(compact);
    const count = selectionPieceCount(kind);
    aigFrame.time = 0;
    aigFrame.compact = compact;
    aigFrame.depart = 0;
    aigFrame.run = undefined;
    const aigKeys = aig[kind].map((place) => {
      place(aigFrame, probe);
      return orderKey(probe.x, probe.y, probe.z);
    });
    sgFrame.time = 0;
    sgFrame.compact = compact;
    sgFrame.depart = 0;
    sgFrame.diag = undefined;
    const slotKeys = scene[kind].map((place) => {
      place(sgFrame, probe);
      return orderKey(probe.x, probe.y, probe.z);
    });
    const pieceKeys: (number | null)[] = [];
    for (let i = 0; i < count; i += 1) {
      const slotA = aigenSlotOf(kind, sol, i);
      pieceKeys.push(slotA >= 0 ? (aigKeys[slotA] ?? null) : null);
    }
    map = assignSlots(pieceKeys, slotKeys);
    siteguardianSlotMaps.set(key, map);
  }
  return piece < map.length ? map[piece] : -1;
}

const ctFrame: SelFrame = {
  time: 0,
  focus: [0, 0, 0],
  compact: false,
  leave: 0,
  depart: 0,
};

/**
 * Poses de Contact mémorisées : la composition ne dépend que de la mise en page et de `dep5` (jamais de l'horloge),
 * donc au repos (état stable) aucune pièce n'est recalculée d'une image à l'autre.
 */
const CT_FIELDS = 12;
interface ContactCache {
  key: string;
  filled: Uint8Array;
  data: Float64Array;
}
const contactCaches = new Map<string, ContactCache>();

/** Place de Contact (cellules → unités monde du groupe) ; `dep5` règle la pose de la dernière pièce (`SelFrame.seat`). */
function placeContact(
  kind: PieceKind,
  index: number,
  sol: SolState,
  _time: number,
  out: Xf
): void {
  const compact = (sol.compact ?? 0) > 0.5;
  const seat = sol.dep5 ?? 0;
  const list = contactScene(compact)[kind as 'g' | 'a' | 'o'];
  const slot = `${compact ? 1 : 0}:${kind}`;
  let cache = contactCaches.get(slot);
  if (!cache) {
    cache = {
      key: '',
      filled: new Uint8Array(list.length),
      data: new Float64Array(list.length * CT_FIELDS),
    };
    contactCaches.set(slot, cache);
  }
  const key = String(seat);
  if (cache.key !== key) {
    cache.key = key;
    cache.filled.fill(0);
  }
  const at = index * CT_FIELDS;
  const d = cache.data;
  if (!cache.filled[index]) {
    ctFrame.time = 0;
    ctFrame.compact = compact;
    ctFrame.seat = seat;
    list[index](ctFrame, out);
    out.x *= CELL;
    out.y *= CELL;
    out.z *= CELL;
    out.sx = cubeSide(out.sx);
    out.sy = cubeSide(out.sy);
    out.sz = cubeSide(out.sz);
    d[at] = out.x;
    d[at + 1] = out.y;
    d[at + 2] = out.z;
    d[at + 3] = out.sx;
    d[at + 4] = out.sy;
    d[at + 5] = out.sz;
    d[at + 6] = out.qx;
    d[at + 7] = out.qy;
    d[at + 8] = out.qz;
    d[at + 9] = out.qw;
    d[at + 10] = out.tone;
    d[at + 11] = out.glow;
    cache.filled[index] = 1;
    return;
  }
  out.x = d[at];
  out.y = d[at + 1];
  out.z = d[at + 2];
  out.sx = d[at + 3];
  out.sy = d[at + 4];
  out.sz = d[at + 5];
  out.qx = d[at + 6];
  out.qy = d[at + 7];
  out.qz = d[at + 8];
  out.qw = d[at + 9];
  out.tone = d[at + 10];
  out.glow = d[at + 11];
}

/** Rang de montage d'une place de Contact (0 : bas, 1 : haut), calculé au repos. */
const contactRanks = new Map<string, Float32Array>();
function contactRank(kind: PieceKind, sol: SolState, slot: number): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return 0;
  const compact = (sol.compact ?? 0) > 0.5;
  const key = `${compact ? 1 : 0}:${kind}`;
  let ranks = contactRanks.get(key);
  if (!ranks) {
    const scene = contactScene(compact);
    ctFrame.time = 0;
    ctFrame.compact = compact;
    ctFrame.seat = 1;
    const list = scene[kind];
    const table = new Float32Array(list.length);
    list.forEach((place, i) => {
      place(ctFrame, probe);
      table[i] = clamp01((probe.y + scene.extent.h / 2) / scene.extent.h);
    });
    contactRanks.set(key, table);
    ranks = table;
  }
  return ranks[slot] ?? 0;
}

/**
 * Association pièce → place de Contact : chaque pièce qui tient une place de SiteGuardian rejoint la place du
 * place de la lettre de même rang (hauteur, abscisse) ; celles qui n'en tiennent pas naissent sur les places restantes.
 */
const contactSlotMaps = new Map<string, Int16Array>();
function contactSlotOf(kind: PieceKind, sol: SolState, piece: number): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return -1;
  const compact = (sol.compact ?? 0) > 0.5;
  const variant = variantOf(sol);
  const key = `${sol.b}:${variant}:${compact ? 1 : 0}:${kind}`;
  let map = contactSlotMaps.get(key);
  if (!map) {
    const scene = contactScene(compact);
    const sg = siteguardianScene(compact);
    const count = selectionPieceCount(kind);
    sgFrame.time = 0;
    sgFrame.compact = compact;
    sgFrame.depart = 0;
    sgFrame.diag = undefined;
    const sgKeys = sg[kind].map((place) => {
      place(sgFrame, probe);
      return orderKey(probe.x, probe.y, probe.z);
    });
    ctFrame.time = 0;
    ctFrame.compact = compact;
    ctFrame.seat = 1;
    const slotKeys = scene[kind].map((place) => {
      place(ctFrame, probe);
      return orderKey(probe.x, probe.y, probe.z);
    });
    const pieceKeys: (number | null)[] = [];
    for (let i = 0; i < count; i += 1) {
      const slotS = siteguardianSlotOf(kind, sol, i);
      pieceKeys.push(slotS >= 0 ? (sgKeys[slotS] ?? null) : null);
    }
    map = assignSlots(pieceKeys, slotKeys);
    contactSlotMaps.set(key, map);
  }
  return piece < map.length ? map[piece] : -1;
}

const selFrom = newXf();
const selTarget = newXf();
const selFrame: SelFrame = {
  time: 0,
  focus: [0, 0, 0],
  compact: false,
  leave: 0,
};
const NO_FOCUS: readonly number[] = [0, 0, 0];

/**
 * Vol d'une pièce de Solutions vers sa place de Sélection : un trajet cohérent pour tout le monde (aucune
 * direction propre à la pièce) — la matière s'élève en arc au-dessus de la droite qui la mène à sa place,
 * en flux continu, puis se pose. L'arc grandit avec la distance à parcourir.
 */
// Déporter le faisceau selon la destination : orbite, gradins, cartes,
// convoyeur, portique puis fermeture du courrier. Les extrémités restent fixes.
const DRIFT = [0.52, -0.26, 0.42, -0.58, 0, 0.3];
const DEPTH = [-0.56, -0.28, -0.18, -0.38, -0.64, -0.24];
function flyToSelection(
  from: Xf,
  to: Xf,
  m: number,
  out: Xf,
  route = -1
): void {
  const e = smooth(m);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const dist = Math.hypot(dx, dy, dz);
  const arc = Math.sin(Math.PI * m) * Math.min(CELL * 9, dist * 0.32 + CELL);
  // Le flux s'élève et s'écarte du plan de la caméra vers l'arrière : une nappe qui se déplie.
  const sweep =
    route < 0 ? 0 : DRIFT[route] * (route === 2 || route === 5 ? 1 - 2 * e : 1);
  out.x = from.x + dx * e + arc * sweep;
  out.y = from.y + dy * e + arc;
  out.z = from.z + dz * e + arc * (route < 0 ? -0.35 : DEPTH[route]);
  qa.set(from.qx, from.qy, from.qz, from.qw);
  qb.set(to.qx, to.qy, to.qz, to.qw);
  qa.slerp(qb, e);
  out.qx = qa.x;
  out.qy = qa.y;
  out.qz = qa.z;
  out.qw = qa.w;
  out.sx = from.sx + (to.sx - from.sx) * e;
  out.sy = from.sy + (to.sy - from.sy) * e;
  out.sz = from.sz + (to.sz - from.sz) * e;
  out.tone = e > 0.5 ? to.tone : from.tone;
  out.glow = from.glow + (to.glow - from.glow) * e;
}

/** Rang de montage d'une place de Sélection (0 : bas de la sculpture, 1 : haut), calculé au repos. */
const slotRanks = new Map<string, Float32Array>();
function selectionRank(kind: PieceKind, sol: SolState, slot: number): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return 0;
  const compact = (sol.compact ?? 0) > 0.5;
  const key = `${compact ? 1 : 0}:${kind}`;
  let ranks = slotRanks.get(key);
  if (!ranks) {
    const scene = selectionScene(compact);
    selFrame.time = 0;
    selFrame.focus = NO_FOCUS;
    selFrame.compact = compact;
    selFrame.leave = 0;
    const list = scene[kind];
    const table = new Float32Array(list.length);
    list.forEach((place, i) => {
      place(selFrame, probe);
      table[i] = clamp01((probe.y + scene.extent.h / 2) / scene.extent.h);
    });
    slotRanks.set(key, table);
    ranks = table;
  }
  return ranks[slot] ?? 0;
}

/** Contraction d'une pièce vers un point : une similitude locale, retard selon l'éloignement. */
function fold(
  out: Xf,
  amount: number,
  ox: number,
  oy: number,
  oz: number
): void {
  // R11 : le repli part du cœur de la forme et gagne l'extérieur (les pièces proches du centre libèrent
  // la place) : deux pièces voisines ont presque le même retard, donc la contraction reste une
  // similitude locale et ne les fait pas se traverser.
  const reach =
    Math.hypot(out.x - ox, out.y - oy, out.z - oz) / (CELL * EXIT_REACH);
  const c = smooth((amount - Math.min(1, reach) * EXIT_STAGGER) / 0.65);
  out.x += (ox - out.x) * c * 0.85;
  out.y += (oy - out.y) * c * 0.85;
  out.z += (oz - out.z) * c * 0.85;
  const keep = 1 - c;
  out.sx *= keep;
  out.sy *= keep;
  out.sz *= keep;
}

/** Place de Sélection (cellules → unités monde du groupe) d'une pièce de finition g, a ou o. */
function placeSelection(
  kind: PieceKind,
  index: number,
  sol: SolState,
  time: number,
  out: Xf
): void {
  const compact = (sol.compact ?? 0) > 0.5;
  const list = selectionScene(compact)[kind as 'g' | 'a' | 'o'];
  selFrame.time = time;
  selFrame.focus = sol.focus ?? NO_FOCUS;
  selFrame.compact = compact;
  // Le départ vers Galaxy n'est plus un repli du totem : la matière vole vers la composition de Galaxy.
  selFrame.leave = 0;
  list[index](selFrame, out);
  out.x *= CELL;
  out.y *= CELL;
  out.z *= CELL;
  out.sx = cubeSide(out.sx);
  out.sy = cubeSide(out.sy);
  out.sz = cubeSide(out.sz);
}

/**
 * Association pièce → place de Sélection, calculée une fois par réalisation et
 * par cadre (au repos : temps 0, constructeur au repos) ; −1 = pas de place.
 */
const slotMaps = new Map<string, Int16Array>();
const probe = newXf();
function selectionSlotOf(
  kind: PieceKind,
  sol: SolState,
  slot: number,
  time: number
): number {
  if (kind !== 'g' && kind !== 'a' && kind !== 'o') return -1;
  const compact = (sol.compact ?? 0) > 0.5;
  const config = sol.b;
  const key = `${config}:${compact ? 1 : 0}:${kind}`;
  let map = slotMaps.get(key);
  if (!map) {
    const layoutList = listOf(
      (compact ? COMPACT_LAYOUTS : LAYOUTS)[config],
      kind
    );
    const scene = selectionScene(compact);
    const slots = scene[kind];
    selFrame.time = 0;
    selFrame.focus = NO_FOCUS;
    selFrame.compact = compact;
    selFrame.leave = 0;
    const slotKeys = slots.map((place) => {
      place(selFrame, probe);
      return orderKey(probe.x, probe.y, probe.z);
    });
    const count = selectionPieceCount(kind);
    const pieceKeys: (number | null)[] = [];
    for (let i = 0; i < count; i += 1) {
      const place = layoutList[i];
      if (!place) {
        pieceKeys.push(null);
        continue;
      }
      place(0, probe, 1);
      pieceKeys.push(orderKey(probe.x, probe.y, probe.z));
    }
    map = assignSlots(pieceKeys, slotKeys);
    slotMaps.set(key, map);
  }
  void time;
  return slot < map.length ? map[slot] : -1;
}

/** Nombre de pièces libres d'une finition (fixé par la matière) : renseigné par `SolutionsMatter`. */
const pieceCounts: Record<'g' | 'a' | 'o', number> = { g: 0, a: 0, o: 0 };
export function setSelectionPieceCount(
  kind: 'g' | 'a' | 'o',
  count: number
): void {
  pieceCounts[kind] = count;
  slotMaps.clear();
  galaxySlotMaps.clear();
  ludoraSlotMaps.clear();
  magnotesSlotMaps.clear();
  aigenSlotMaps.clear();
  siteguardianSlotMaps.clear();
  contactSlotMaps.clear();
}
function selectionPieceCount(kind: 'g' | 'a' | 'o'): number {
  return pieceCounts[kind];
}

/** Côté d'une pièce, en unités du groupe, pour une unité d'échelle (pod et noyau portent leur géométrie dans l'échelle). */
const FLOOR_UNIT: Record<PieceKind, number> = {
  g: 1,
  a: 1,
  o: 1,
  pod: 1.25,
  core: 0.833,
};

/**
 * Jeu sous le plan du groupe (unités monde) : 0,16 est le sol du studio. Valeur négative = marge de sécurité en
 * vol, calibrée sur la mesure navigateur (point le plus bas de chaque pièce, `sol-entree.mjs`) : aucune pièce
 * sous le sol pour les quatre prestations, ouvrages A et B. Échelle maximale du groupe comme le validateur.
 */
const FLOOR_GAP_WORLD = -0.04;
const FLOOR_SCALE_MAX = 1.22;
/** Rayon (cellules) au-delà duquel le retard de repli est maximal. */
const EXIT_REACH = 11;
/** Part de la durée du repli étalée selon l'éloignement du centre. */
const EXIT_STAGGER = 0.25;
/** Inclinaison supplémentaire du groupe par rapport à la vue de la configuration (pointeur, lissage). */
const FLOOR_PITCH_EXTRA = 0.06;
/** Dérive du lacet (pointeur ±0,17 rad, oscillation 0,045 rad) : elle déplace la profondeur, donc la hauteur du plan incliné. */
const FLOOR_YAW_EXTRA = 0.22;

/** Poids d'une pièce en vol (0 au départ et à l'arrivée, 1 en plein vol) : la correction naît et meurt sans à-coup. */
const edge = (m: number): number =>
  smooth(m / FLIGHT_TAPER) * smooth((1 - m) / FLIGHT_TAPER);
/** Part du vol (au départ et à l'arrivée) où le relèvement s'efface : la pose posée n'est jamais déplacée. */
const FLIGHT_TAPER = 0.01;
/** Poids du vol pendant l'échange de configurations (global : aucune pièce ne voyage au repos). */
const swapWeight = (k: number): number =>
  smooth(k / 0.2) * smooth((1 - k) / 0.2);

/**
 * Relève une pièce qui passerait sous le plan du sol du studio pendant un vol
 * (construction, échange de configurations). Le plan est celui du validateur
 * mécanique : sol à mi-hauteur d'emprise sous le pivot, incliné avec le groupe.
 * Sans effet sur une pièce déjà dégagée.
 */
function keepAboveFloor(
  kind: PieceKind,
  sol: SolState,
  out: Xf,
  weight: number
): void {
  if (out.sx <= 0) return;
  // Le cadre étroit a lui aussi son sol (R11) : il se règle sur l'emprise de ses réalisations resserrées.
  const compact = (sol.compact ?? 0) > 0.5;
  const set = compact ? COMPACT_LAYOUTS : LAYOUTS;
  const a = set[sol.a];
  const b = set[sol.b];
  const k = smooth(sol.k);
  const target = a.extent.h + (b.extent.h - a.extent.h) * k;
  // Le cadrage passe de celui de la Stack à celui de la réalisation à mesure que la matière arrive.
  const stackHeight = FORMATION_BOUNDS[2].height;
  const height0 = stackHeight + (target - stackHeight) * smooth(sol.build);
  const sel = selectionScene(compact);
  const e = smooth(sol.exit);
  const height = height0 + (sel.extent.h - height0) * e;
  const yaw0 = a.view.yaw + (b.view.yaw - a.view.yaw) * k;
  const yaw = yaw0 + (sel.view.yaw - yaw0) * e;
  const pitch0 = a.view.pitch + (b.view.pitch - a.view.pitch) * k;
  const basePitch = pitch0 + (sel.view.pitch - pitch0) * e;
  // Profondeur dans le repère du groupe : le lacet tourne d'abord, puis le tangage incline le plan.
  const zTurned =
    out.z * Math.cos(yaw) -
    out.x * Math.sin(yaw) +
    FLOOR_YAW_EXTRA * Math.hypot(out.x, out.z);
  // Le pointeur incline le groupe dans les deux sens : on retient le sens le plus défavorable.
  // Le signe est adouci autour de zéro (R11) : un basculement net déplaçait le plan, donc la pièce, d'un coup.
  const lean = Math.max(-1, Math.min(1, zTurned / (CELL * 1.5)));
  const pitch = basePitch + FLOOR_PITCH_EXTRA * lean;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const floor = (-height / 2) * CELL - FLOOR_GAP_WORLD / FLOOR_SCALE_MAX;
  // Saillie verticale exacte de la boîte orientée (R11) : somme des demi-côtés projetés sur la normale du
  // sol. L'ancienne demi-diagonale du plus grand côté relevait de plusieurs cellules une dalle allongée.
  floorNormal.set(sp * Math.sin(yaw), cp, -sp * Math.cos(yaw));
  floorQuat.set(out.qx, out.qy, out.qz, out.qw).invert();
  floorNormal.applyQuaternion(floorQuat);
  const unit = FLOOR_UNIT[kind] / 2;
  const reach =
    unit *
    (Math.abs(floorNormal.x) * out.sx +
      Math.abs(floorNormal.y) * out.sy +
      Math.abs(floorNormal.z) * out.sz);
  const low = out.y * cp - zTurned * sp - reach;
  if (low < floor) out.y += ((floor - low) / cp) * weight;
}

const floorNormal = new Vector3();
const floorQuat = new Quaternion();

/** Part de la construction de Solutions accomplie par une pièce (0 : encore dans la Stack, 1 : en place). */
export function buildWeight(
  kind: PieceKind,
  id: number,
  sol: SolState
): number {
  if (sol.build >= 1 || sol.build <= 0) return sol.build >= 1 ? 1 : 0;
  const start =
    kind === 'g' ? 0 : kind === 'a' ? 0.32 : kind === 'o' ? 0.62 : 0.45;
  return progress(sol.build, start + pieceDelay(kind, id) * 0.35);
}

/** Cadrage de la configuration en cours (cellules), interpolé comme les pièces. */
export function solutionExtent(sol: SolState): { w: number; h: number } {
  const set = (sol.compact ?? 0) > 0.5 ? COMPACT_LAYOUTS : LAYOUTS;
  const a = set[sol.a].extent;
  const b = set[sol.b].extent;
  const k = smooth(sol.k);
  const w = a.w + (b.w - a.w) * k;
  const h = a.h + (b.h - a.h) * k;
  if (sol.exit <= 0) return { w, h };
  // Sélection : l'emprise passe de la réalisation à la composition.
  const compact = (sol.compact ?? 0) > 0.5;
  const sel = selectionScene(compact).extent;
  const e = smooth(sol.exit);
  const sw = w + (sel.w - w) * e;
  const sh = h + (sel.h - h) * e;
  const leave = smooth(sol.leave ?? 0);
  if (leave <= 0) return { w: sw, h: sh };
  // Galaxy : l'emprise passe de la composition de Sélection à celle de Galaxy.
  const gal = galaxyScene(compact).extent;
  const gw = sw + (gal.w - sw) * leave;
  const gh = sh + (gal.h - sh) * leave;
  const depart = smooth(sol.depart ?? 0);
  if (depart <= 0) return { w: gw, h: gh };
  // Ludora : l'emprise passe de la composition de Galaxy à celle de la salle des règles.
  const lud = ludoraScene(compact, variantOf(sol)).extent;
  const lw = gw + (lud.w - gw) * depart;
  const lh = gh + (lud.h - gh) * depart;
  const dep2 = smooth(sol.dep2 ?? 0);
  if (dep2 <= 0) return { w: lw, h: lh };
  // MagNotes : de la salle des règles au moteur de projections.
  const mag = magnotesScene(compact).extent;
  const mw = lw + (mag.w - lw) * dep2;
  const mh = lh + (mag.h - lh) * dep2;
  const dep3 = smooth(sol.dep3 ?? 0);
  if (dep3 <= 0) return { w: mw, h: mh };
  // AIGen : du moteur de projections à l'atelier de calcul.
  const aig = aigenScene(compact).extent;
  const aw = mw + (aig.w - mw) * dep3;
  const ah = mh + (aig.h - mh) * dep3;
  const dep4 = smooth(sol.dep4 ?? 0);
  if (dep4 <= 0) return { w: aw, h: ah };
  // SiteGuardian : de l'atelier de calcul au portique de vérification.
  const sg = siteguardianScene(compact).extent;
  const sw2 = aw + (sg.w - aw) * dep4;
  const sh2 = ah + (sg.h - ah) * dep4;
  const dep5 = smooth(sol.dep5 ?? 0);
  if (dep5 <= 0) return { w: sw2, h: sh2 };
  // Contact : du portique à la lettre.
  const ct = contactScene(compact).extent;
  return { w: sw2 + (ct.w - sw2) * dep5, h: sh2 + (ct.h - sh2) * dep5 };
}

/**
 * Enveloppes de repos des scènes qui posent sur le sol du studio, en unités du groupe : les sommets de toutes
 * leurs boîtes, échantillonnées sur le cycle de la scène (bras de Sélection, échelles de Galaxy, parties de Ludora, projections de MagNotes). Mises en
 * cache : le calcul n'a lieu qu'une fois par jeu, hors du chemin chaud.
 */
const envelopes = new Map<string, Envelope>();
const envXf = newXf();
function envelopeOf(
  key: string,
  scene: { g: SelPlace[]; a: SelPlace[]; o: SelPlace[] },
  frames: readonly SelFrame[]
): Envelope {
  const cached = envelopes.get(key);
  if (cached) return cached;
  const env = new Envelope();
  for (const list of [scene.g, scene.a, scene.o])
    for (const place of list)
      for (const frame of frames) {
        place(frame, envXf);
        envXf.x *= CELL;
        envXf.y *= CELL;
        envXf.z *= CELL;
        envXf.sx = cubeSide(envXf.sx);
        envXf.sy = cubeSide(envXf.sy);
        envXf.sz = cubeSide(envXf.sz);
        env.add(envXf);
      }
  env.seal();
  envelopes.set(key, env);
  return env;
}

/** Cadres d'échantillonnage : Ludora sur trois minutes de parties, MagNotes sur ses trois projections et leurs passages. */
function ludoraFrames(compact: boolean): SelFrame[] {
  const frames: SelFrame[] = [];
  for (let t = 0; t < 180; t += 3)
    frames.push({ time: t, focus: NO_FOCUS, compact, leave: 0, depart: 0 });
  return frames;
}
/**
 * Sélection : le temps (miniatures animées) et chacun des trois bras mis en avant (il s'étend et vient en façade).
 * L'enveloppe est l'union de ces états : le relèvement ne dépend pas du survol, la composition ne bouge donc pas
 * verticalement quand le bras choisi change, et ne passe jamais sous le sol.
 */
function selectionFrames(compact: boolean): SelFrame[] {
  const frames: SelFrame[] = [];
  const focuses: readonly (readonly number[])[] = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  for (const focus of focuses)
    for (const t of [0, 1.7, 3.1, 5.3, 8.9, 13])
      frames.push({ time: t, focus, compact, leave: 0 });
  return frames;
}
/** Galaxy : les deux échelles de l'observatoire (compressée, réelle) et un intermédiaire, sur quelques instants des orbites. */
function galaxyFrames(compact: boolean): SelFrame[] {
  const frames: SelFrame[] = [];
  const radii: readonly (readonly number[] | undefined)[] = [
    undefined,
    [0.03, 0.17, 1],
    [0.2, 0.4, 1],
  ];
  for (const r of radii)
    for (const t of [0, 3, 7, 13, 29])
      frames.push({
        time: t,
        focus: NO_FOCUS,
        compact,
        leave: 1,
        depart: 0,
        radii: r,
      });
  return frames;
}
function magnotesFrames(compact: boolean): SelFrame[] {
  const frames: SelFrame[] = [];
  for (let proj = 0; proj < 3; proj += 0.25)
    for (const t of [0, 7, 14, 21])
      frames.push({
        time: t,
        focus: NO_FOCUS,
        compact,
        leave: 0,
        depart: 0,
        proj,
        liveK: 1,
      });
  return frames;
}

/**
 * AIGen : le cycle complet de la chaîne (trois cycles, un état toutes les 1,5 s, soit toutes les compositions du
 * relief), le mode piloté par le laboratoire (tâche en cours à plusieurs avancements, tâche terminée, échec) et le
 * début de la sortie (le relief s'aplatit). Aucune de ces poses ne doit passer sous le sol.
 */
function aigenFrames(compact: boolean): SelFrame[] {
  const frames: SelFrame[] = [];
  const runs: (readonly RunSlot[] | undefined)[] = [
    undefined,
    [
      { s: 1, p: 0.25 },
      { s: 0, p: 0 },
      { s: 0, p: 0 },
      { s: 0, p: 0 },
    ],
    [
      { s: 1, p: 0.6 },
      { s: 0, p: 0 },
      { s: 0, p: 0 },
      { s: 0, p: 0 },
    ],
    [
      { s: 2, p: 1 },
      { s: 3, p: 0.5 },
      { s: 1, p: 0.9 },
      { s: 0, p: 0 },
    ],
  ];
  for (let t = 0; t < 54; t += 1.5)
    frames.push({ time: t, focus: NO_FOCUS, compact, leave: 0, depart: 0 });
  for (const run of runs.slice(1))
    for (const t of [0, 5, 11])
      frames.push({
        time: t,
        focus: NO_FOCUS,
        compact,
        leave: 0,
        depart: 0,
        run,
      });
  for (const depart of [0.2, 0.4])
    for (const t of [0, 6])
      frames.push({ time: t, focus: NO_FOCUS, compact, leave: 0, depart });
  return frames;
}

/**
 * SiteGuardian : deux cycles du portique (un état par seconde, toutes les vérifications, rechute comprise) et les
 * états du laboratoire de résilience (service opérationnel, suspecté, en incident, en rétablissement ; bande
 * vide ou pleine). Sa sortie vers Contact est un vol de matière, plus un repli : rien d'autre à échantillonner.
 * Aucune pose ne doit passer sous le sol.
 */
function siteguardianFrames(compact: boolean): SelFrame[] {
  const frames: SelFrame[] = [];
  for (let t = 0; t < 48; t += 1)
    frames.push({ time: t, focus: NO_FOCUS, compact, leave: 0, depart: 0 });
  const full = Array.from({ length: 18 }, (_, i) => (i % 3 === 0 ? 0 : 1));
  for (const s of [0, 1, 2, 3])
    for (const hist of [[], full])
      frames.push({
        time: 0,
        focus: NO_FOCUS,
        compact,
        leave: 0,
        depart: 0,
        diag: { s, hist, active: s >= 2 },
      });
  return frames;
}

/**
 * Contact : la feuille en retrait, en cours de glissement, en place, puis le cachet en l'air et posé. Aucune pose ne doit
 * passer sous le sol.
 */
function contactFrames(compact: boolean): SelFrame[] {
  const frames: SelFrame[] = [];
  for (let i = 0; i <= 40; i += 1)
    frames.push({
      time: 0,
      focus: NO_FOCUS,
      compact,
      leave: 0,
      depart: 0,
      seat: i / 40,
    });
  return frames;
}

/**
 * Enfoncement (unités du groupe) de la matière sous son emprise non inclinée, selon la verticale `up` du
 * monde dans le repère du groupe. Chaque scène posée sur le sol du studio (Sélection, Galaxy, la salle des
 * règles, le moteur de projections) a le sien ; ils se mêlent comme les emprises, dans l'ordre de la chaîne
 * (`exit`, `leave`, `depart`, `dep2`), et celui de MagNotes est tenu pendant sa sortie (`dep3`). Avant la
 * formation de Sélection la matière est celle de Solutions, qui règle déjà son propre sol : enfoncement nul.
 * Le relèvement qui en découle est continu et sans mémoire.
 */
export function groundDip(sol: SolState, up: Vec3): number {
  const exit = smooth(sol.exit);
  if (exit <= 0) return 0;
  const compact = (sol.compact ?? 0) > 0.5;
  const selection = selectionScene(compact);
  let dip =
    envelopeDip(
      selectionEnvelope(compact),
      up,
      (selection.extent.h * CELL) / 2
    ) * exit;
  const leave = smooth(sol.leave ?? 0);
  if (leave <= 0) return dip;
  const galaxy = galaxyScene(compact);
  const galaxyDip = envelopeDip(
    galaxyEnvelope(compact),
    up,
    (galaxy.extent.h * CELL) / 2
  );
  dip += (galaxyDip - dip) * leave;
  const depart = smooth(sol.depart ?? 0);
  if (depart <= 0) return dip;
  const lud = ludoraScene(compact, variantOf(sol));
  const ludDip = envelopeDip(
    ludoraEnvelope(compact, variantOf(sol)),
    up,
    (lud.extent.h * CELL) / 2
  );
  dip += (ludDip - dip) * depart;
  const dep2 = smooth(sol.dep2 ?? 0);
  if (dep2 <= 0) return dip;
  const mag = magnotesScene(compact);
  const magDip = envelopeDip(
    magnotesEnvelope(compact),
    up,
    (mag.extent.h * CELL) / 2
  );
  dip += (magDip - dip) * dep2;
  const dep3 = smooth(sol.dep3 ?? 0);
  if (dep3 <= 0) return dip;
  const aig = aigenScene(compact);
  const aigDip = envelopeDip(
    aigenEnvelope(compact),
    up,
    (aig.extent.h * CELL) / 2
  );
  dip += (aigDip - dip) * dep3;
  const dep4 = smooth(sol.dep4 ?? 0);
  if (dep4 <= 0) return dip;
  const sg = siteguardianScene(compact);
  const sgDip = envelopeDip(
    siteguardianEnvelope(compact),
    up,
    (sg.extent.h * CELL) / 2
  );
  dip += (sgDip - dip) * dep4;
  const dep5 = smooth(sol.dep5 ?? 0);
  if (dep5 <= 0) return dip;
  const ct = contactScene(compact);
  // Appui étroit et haut : le relèvement de Contact est signé (le pied reste au contact quand l'inclinaison le lève).
  const ctDip = envelopeDip(
    contactEnvelope(compact),
    up,
    (ct.extent.h * CELL) / 2,
    true
  );
  return dip + (ctDip - dip) * dep5;
}

const selectionEnvelope = (compact: boolean): Envelope =>
  envelopeOf(
    `s${compact ? 1 : 0}`,
    selectionScene(compact),
    selectionFrames(compact)
  );
const galaxyEnvelope = (compact: boolean): Envelope =>
  envelopeOf(
    `g${compact ? 1 : 0}`,
    galaxyScene(compact),
    galaxyFrames(compact)
  );
const ludoraEnvelope = (compact: boolean, variant: LudoraVariant): Envelope =>
  envelopeOf(
    `l${compact ? 1 : 0}${variant}`,
    ludoraScene(compact, variant),
    ludoraFrames(compact)
  );
const aigenEnvelope = (compact: boolean): Envelope =>
  envelopeOf(`a${compact ? 1 : 0}`, aigenScene(compact), aigenFrames(compact));
const siteguardianEnvelope = (compact: boolean): Envelope =>
  envelopeOf(
    `x${compact ? 1 : 0}`,
    siteguardianScene(compact),
    siteguardianFrames(compact)
  );
const contactEnvelope = (compact: boolean): Envelope =>
  envelopeOf(
    `c${compact ? 1 : 0}`,
    contactScene(compact),
    contactFrames(compact)
  );
const magnotesEnvelope = (compact: boolean): Envelope =>
  envelopeOf(
    `m${compact ? 1 : 0}`,
    magnotesScene(compact),
    magnotesFrames(compact)
  );

/**
 * Construit en temps mort les enveloppes de Sélection, de Galaxy, de la salle des règles (trois jeux) et du moteur de
 * projections : leur première construction coûte 10 à 60 ms, un à-coup à éviter au milieu d'un raccord. Une enveloppe par créneau.
 */
let groundWarming = false;
export function warmGround(narrow: boolean): void {
  if (groundWarming || typeof window === 'undefined') return;
  groundWarming = true;
  const jobs: (() => void)[] = [
    () => void selectionEnvelope(narrow),
    () => void galaxyEnvelope(narrow),
    () => void ludoraEnvelope(narrow, 0),
    () => void ludoraEnvelope(narrow, 1),
    () => void ludoraEnvelope(narrow, 2),
    () => void magnotesEnvelope(narrow),
    () => void aigenEnvelope(narrow),
    () => void siteguardianEnvelope(narrow),
    () => void contactEnvelope(narrow),
  ];
  const idle = (run: () => void): void => {
    if (typeof globalThis.requestIdleCallback === 'function')
      globalThis.requestIdleCallback(run, { timeout: 6000 });
    else globalThis.setTimeout(run, 400);
  };
  const step = (): void => {
    const job = jobs.shift();
    if (!job) return;
    job();
    idle(step);
  };
  idle(step);
}

/** Lacet et tangage de la configuration en cours. */
export function solutionView(sol: SolState): { yaw: number; pitch: number } {
  const a = LAYOUTS[sol.a].view;
  const b = LAYOUTS[sol.b].view;
  const k = smooth(sol.k);
  const yaw = a.yaw + (b.yaw - a.yaw) * k;
  const pitch = a.pitch + (b.pitch - a.pitch) * k;
  if (sol.exit <= 0) return { yaw, pitch };
  const compact = (sol.compact ?? 0) > 0.5;
  const sel = selectionScene(compact).view;
  const e = smooth(sol.exit);
  const sy = yaw + (sel.yaw - yaw) * e;
  const sp = pitch + (sel.pitch - pitch) * e;
  const leave = smooth(sol.leave ?? 0);
  if (leave <= 0) return { yaw: sy, pitch: sp };
  const gal = galaxyScene(compact).view;
  const gy = sy + (gal.yaw - sy) * leave;
  const gp = sp + (gal.pitch - sp) * leave;
  const depart = smooth(sol.depart ?? 0);
  if (depart <= 0) return { yaw: gy, pitch: gp };
  const lud = ludoraScene(compact, variantOf(sol)).view;
  const ly = gy + (lud.yaw - gy) * depart;
  const lp = gp + (lud.pitch - gp) * depart;
  const dep2 = smooth(sol.dep2 ?? 0);
  if (dep2 <= 0) return { yaw: ly, pitch: lp };
  const mag = magnotesScene(compact).view;
  const my = ly + (mag.yaw - ly) * dep2;
  const mp = lp + (mag.pitch - lp) * dep2;
  const dep3 = smooth(sol.dep3 ?? 0);
  if (dep3 <= 0) return { yaw: my, pitch: mp };
  const aig = aigenScene(compact).view;
  const ay = my + (aig.yaw - my) * dep3;
  const ap = mp + (aig.pitch - mp) * dep3;
  const dep4 = smooth(sol.dep4 ?? 0);
  if (dep4 <= 0) return { yaw: ay, pitch: ap };
  const sgv = siteguardianScene(compact).view;
  const sy2 = ay + (sgv.yaw - ay) * dep4;
  const sp2 = ap + (sgv.pitch - ap) * dep4;
  const dep5 = smooth(sol.dep5 ?? 0);
  if (dep5 <= 0) return { yaw: sy2, pitch: sp2 };
  const ctv = contactScene(compact).view;
  return {
    yaw: sy2 + (ctv.yaw - sy2) * dep5,
    pitch: sp2 + (ctv.pitch - sp2) * dep5,
  };
}

export { clamp01 };
