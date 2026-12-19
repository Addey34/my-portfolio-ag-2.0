/**
 * SiteGuardian — modèle du temps de la sculpture (PORT-3D-SITEGUARDIAN-001).
 *
 * Tout est une fonction pure du temps de scène : même instant, même image. Les données sont fictives et la
 * séquence est écrite, jamais tirée au hasard. Elle met en scène ce que l'étude de cas documente : un constat
 * avec preuve, une notification contrôlée, une prise en compte qui ne résout pas, une nouvelle vérification qui
 * seule confirme le rétablissement, et un scan partiel qui ne clôt pas les pages qu'il n'a pas revisitées.
 *
 * Ce n'est ni un audit réel, ni une mesure : aucune page n'est analysée, aucun score n'existe.
 */

/** Durée du cycle de démonstration (s) et instant de repos : la synthèse, structure lisible à l'arrêt. */
export const CYCLE = 24;
export const REST_U = 0.92;
export const POSTER = REST_U * CYCLE;

export const COLS = 3;
export const ROWS = 3;
export const PAGES = COLS * ROWS;
/** Capacité de la bande de sondes (la même que la bande du laboratoire de résilience : 18 dernières sondes). */
export const STRIP = 18;

/** États d'une page. */
export const S = {
  /** Pas encore vérifiée. */
  UNVERIFIED: 0,
  /** Vérifiée, conforme. */
  OK: 1,
  /** Constat avec preuve, pas encore pris en compte. */
  FINDING: 2,
  /** Pris en compte : toujours ouvert tant qu'une nouvelle vérification saine n'a pas eu lieu. */
  ACK: 3,
  /** Nouvelle vérification saine : rétablissement confirmé. */
  RESOLVED: 4,
  /** Après rétablissement, nouvel échec : même incident, régression. */
  REGRESSION: 5,
  /** Constat resté ouvert, page non revisitée par le scan partiel. */
  OPEN_UNVERIFIED: 6,
} as const;

/** Pages portant un constat fictif : l'une est rétablie puis régresse, l'autre n'est pas revisitée. */
export const PAGE_RECOVERY = 2;
export const PAGE_OPEN = 6;
/** Page qui représente le service suivi par le laboratoire de résilience (centre de la grille). */
export const PAGE_SERVICE = 4;

const ramp = (v: number, a: number, b: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / Math.max(1e-6, b - a)));
  return t * t * (3 - 2 * t);
};

/** Vérification d'une page : instant (fraction du cycle), page, résultat sain ou en échec. */
export interface Check {
  t: number;
  page: number;
  ok: boolean;
}
/** Premier passage (complet, rangée par rangée), puis scan partiel de la rangée du fond, puis une dernière vérification. */
export const CHECKS: readonly Check[] = (() => {
  const list: Check[] = [];
  for (let row = 0; row < ROWS; row += 1)
    for (let col = 0; col < COLS; col += 1) {
      const page = row * COLS + col;
      list.push({
        t: 0.092 + row * 0.095 + col * 0.026,
        page,
        ok: page !== PAGE_RECOVERY && page !== PAGE_OPEN,
      });
    }
  list.push({ t: 0.525, page: 0, ok: true });
  list.push({ t: 0.55, page: 1, ok: true });
  list.push({ t: 0.585, page: PAGE_RECOVERY, ok: true });
  list.push({ t: 0.745, page: PAGE_RECOVERY, ok: false });
  return list;
})();

/** Fenêtre d'une vérification (fraction du cycle, de part et d'autre de l'instant). */
export const CHECK_HALF = 0.011;

/** Instants clés (fraction du cycle). */
export const T = {
  notify: [0.385, 0.435],
  ack: [0.455, 0.485],
  recover: 0.585,
  cage: [0.62, 0.665],
  regress: 0.745,
  reset: [0.955, 0.995],
} as const;

/** Fraction du cycle à l'instant `time` (secondes). */
export const phaseOf = (time: number): number =>
  (((time % CYCLE) + CYCLE) % CYCLE) / CYCLE;

export interface PageView {
  /** État (voir `S`). */
  s: number;
  /** Teinte de la face et du voyant. */
  tone: number;
  /** Éclat de la face (0 à 1). */
  glow: number;
  /** Preuve (plaque sortie devant la page), 0 à 1. */
  ev: number;
  /** Fanion de prise en compte, 0 à 1. */
  flag: number;
  /** Cadre de confirmation ou de rechute autour de la face, 0 à 1. */
  frame: number;
  /** Cage de page non revisitée, 0 à 1. */
  cage: number;
  /** Relief de la cellule du panneau de rapport (0 : en retrait, 1 : en saillie). */
  relief: number;
}

export const TONE_OK = 6;
export const TONE_BAD = 0;
export const TONE_STEEL = 8;
export const TONE_PAPER = 7;
export const TONE_PROBE = 4;
export const TONE_AMBER = 5;

/** Instant de première vérification d'une page. */
export const firstCheck = (page: number): number =>
  CHECKS.find((c) => c.page === page)?.t ?? 0;

/** Vue d'une page à l'instant `u` du cycle ; `out` est réécrit. */
export function pageAt(page: number, u: number, out: PageView): PageView {
  const gone = 1 - ramp(u, T.reset[0], T.reset[1]);
  const seen = ramp(u, firstCheck(page), firstCheck(page) + 0.012);
  let s: number = S.UNVERIFIED;
  let ev = 0;
  let flag = 0;
  let frame = 0;
  let cage = 0;
  if (seen > 0.5 && gone > 0.02) {
    if (page === PAGE_RECOVERY) {
      s =
        u >= T.regress
          ? S.REGRESSION
          : u >= T.recover
            ? S.RESOLVED
            : u >= T.ack[0]
              ? S.ACK
              : S.FINDING;
      const found = ramp(u, firstCheck(page), firstCheck(page) + 0.035);
      // La preuve du constat se retire au rétablissement et revient avec la rechute.
      ev = Math.min(
        1,
        found * (1 - ramp(u, T.recover, T.recover + 0.035)) +
          ramp(u, T.regress, T.regress + 0.035)
      );
      flag =
        ramp(u, T.ack[0], T.ack[1]) *
        (1 - ramp(u, T.recover, T.recover + 0.025));
      frame = ramp(u, T.recover, T.recover + 0.04);
    } else if (page === PAGE_OPEN) {
      s = u >= T.cage[0] ? S.OPEN_UNVERIFIED : S.FINDING;
      ev = ramp(u, firstCheck(page), firstCheck(page) + 0.035);
      cage = ramp(u, T.cage[0], T.cage[1]);
    } else s = S.OK;
  }
  const open =
    s === S.FINDING ||
    s === S.ACK ||
    s === S.REGRESSION ||
    s === S.OPEN_UNVERIFIED;
  out.s = s;
  out.tone = s === S.UNVERIFIED ? TONE_STEEL : open ? TONE_BAD : TONE_OK;
  out.glow = s === S.UNVERIFIED ? 0.05 : open ? 0.7 : 0.35;
  out.ev = ev * gone;
  out.flag = flag * gone;
  out.frame = frame * gone;
  out.cage = cage * gone;
  out.relief = s === S.UNVERIFIED ? 0 : open ? 1 : 0.35;
  return out;
}

/**
 * Rangée du portique (0 : fond, 1 : milieu, 2 : avant, 3 : stationnement devant le site) et son avancement.
 * Points de passage écrits, lissés : premier passage rangée par rangée, retour, scan partiel limité à la rangée
 * du fond, retour au stationnement pour la synthèse.
 */
const ROW_KEYS: readonly (readonly [number, number])[] = [
  [0, 3],
  [0.055, 3],
  [0.085, 0],
  [0.165, 0],
  [0.185, 1],
  [0.255, 1],
  [0.275, 2],
  [0.345, 2],
  [0.4, 3],
  [0.47, 3],
  [0.5, 0],
  [0.82, 0],
  [0.88, 3],
  [1, 3],
];
export function portalRow(u: number): number {
  for (let i = 1; i < ROW_KEYS.length; i += 1) {
    const [u1, r1] = ROW_KEYS[i];
    if (u <= u1) {
      const [u0, r0] = ROW_KEYS[i - 1];
      return r0 + (r1 - r0) * ramp(u, u0, u1);
    }
  }
  return 3;
}

export interface ProbeView {
  /** Colonne visée, fractionnaire (0 à 2). */
  col: number;
  /** Descente de la sonde vers la page (0 : relevée). */
  down: number;
  /** Plan d'inspection qui traverse la page : progression de 0 à 1, négatif si absent. */
  sweep: number;
  /** Page en cours de vérification, −1 si aucune. */
  page: number;
}

/** Sonde du portique : se place sur la colonne de la prochaine vérification, descend et balaie la page. */
export function probeAt(u: number, out: ProbeView): ProbeView {
  let last: Check | undefined;
  let next: Check | undefined;
  for (const c of CHECKS) {
    if (c.t <= u) last = c;
    else if (!next) next = c;
  }
  const colOf = (c: Check | undefined): number => (c ? c.page % COLS : 1);
  let col = colOf(last);
  if (next) {
    const from = last ? last.t + CHECK_HALF : 0;
    col += (colOf(next) - col) * ramp(u, from, next.t - CHECK_HALF * 1.6);
  }
  out.col = col;
  out.down = 0;
  out.sweep = -1;
  out.page = -1;
  for (const c of CHECKS) {
    const d = Math.abs(u - c.t);
    if (d < CHECK_HALF * 1.6) {
      out.page = c.page;
      out.col = c.page % COLS;
      out.down = 1 - ramp(d, CHECK_HALF * 0.6, CHECK_HALF * 1.6);
      if (d <= CHECK_HALF)
        out.sweep = (u - (c.t - CHECK_HALF)) / (2 * CHECK_HALF);
    }
  }
  return out;
}

/** Balise de notification : 0 (au repos) à 1 (impulsion) — une seule alerte pour le constat, pas une rafale. */
export function beaconAt(u: number): number {
  const up = ramp(u, T.notify[0], (T.notify[0] + T.notify[1]) / 2);
  const down = ramp(u, (T.notify[0] + T.notify[1]) / 2, T.notify[1]);
  return up * (1 - down);
}

/** Évolution de la bande de sondes en démonstration : résultats déjà lus à l'instant `u` (1 sain, 0 échec), en ordre. */
export function stripAt(u: number, out: number[]): number {
  out.length = 0;
  const gone = u >= T.reset[1] - 0.01;
  if (!gone)
    for (const c of CHECKS) {
      if (c.t + CHECK_HALF <= u) out.push(c.ok ? 1 : 0);
    }
  return out.length;
}

/** Modèle du laboratoire de résilience, tel que la sculpture le relit (états lissés par le directeur). */
export interface DiagFrame {
  /** 0 opérationnel, 1 anomalie suspectée, 2 incident confirmé, 3 rétablissement en cours. */
  s: number;
  /** 18 dernières sondes, du plus ancien au plus récent : 1 réussie, 0 en échec. */
  hist: readonly number[];
  /** Incident actif (un fanion se dresse sur le service). */
  active: boolean;
}
export const DIAG_STATES = [
  'operational',
  'suspected',
  'incident',
  'recovering',
] as const;
export const DIAG_TONES: readonly number[] = [
  TONE_OK,
  TONE_AMBER,
  TONE_BAD,
  TONE_PROBE,
];
