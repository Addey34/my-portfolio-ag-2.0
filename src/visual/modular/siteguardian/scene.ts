import {
  Module,
  SceneBuilder,
  lerp,
  ramp,
  setBox,
  type Pose,
  type SelFrame,
  type SelectionScene,
} from '../selection/kit';
import {
  COLS,
  DIAG_TONES,
  PAGES,
  PAGE_OPEN,
  PAGE_RECOVERY,
  PAGE_SERVICE,
  POSTER,
  REST_U,
  ROWS,
  S,
  STRIP,
  TONE_AMBER,
  TONE_BAD,
  TONE_OK,
  TONE_PAPER,
  TONE_PROBE,
  TONE_STEEL,
  beaconAt,
  pageAt,
  phaseOf,
  portalRow,
  probeAt,
  stripAt,
  type PageView,
  type ProbeView,
} from './model';

/**
 * SiteGuardian — « Portique de vérification » (PORT-3D-SITEGUARDIAN-001).
 *
 * Un site fictif de neuf pages (grille 3 × 3) sous un portique qui le parcourt rangée par rangée. Chaque page
 * garde son identité : sa place dans la grille, que reprend à l'identique le panneau de rapport dressé au fond
 * (une cellule par page, en saillie quand elle est ouverte). Le portique descend une sonde sur la page, un plan
 * d'inspection la traverse, la face prend l'état constaté : conforme, constat avec preuve (une plaque sort devant
 * la page), puis notification unique, prise en compte (un fanion, qui ne résout rien), nouvelle vérification
 * saine (cadre de confirmation), rechute (même incident). Le scan partiel ne revisite que la rangée du fond : le
 * constat de la page restée en dehors reste ouvert, sous une cage « non vérifié ».
 *
 * La bande de sondes, au bord du socle, garde l'ordre des vérifications ; quand le laboratoire de résilience du
 * chapitre est ouvert, elle en reprend l'historique et le service du centre en prend l'état (`SelFrame.diag`).
 * Tout est une fonction pure du temps : aucune donnée réelle, aucun score, aucun audit.
 *
 * Sortie (`depart`, vers Contact) : le site s'aplatit en dossier (neuf dalles à l'état constaté), le portique
 * s'éteint, puis la composition se replie vers son centre.
 */

export interface Params {
  w: number;
  h: number;
  /** Échelle horizontale du site (1 en large, moins en étroit). */
  kx: number;
  /** Profondeur du socle. */
  zd: number;
}
export const WIDE: Params = { w: 26, h: 16, kx: 1, zd: 20 };
export const COMPACT: Params = { w: 20, h: 16, kx: 0.76, zd: 19.5 };
export const paramsOf = (compact: boolean): Params =>
  compact ? COMPACT : WIDE;

/** Hauteur des pages (cellules), dans l'ordre de la grille : la racine du site (fond, centre) est la plus haute. */
const HEIGHTS = [3.4, 5.0, 3.4, 3.0, 3.8, 3.0, 2.8, 3.2, 2.8] as const;
/** Abscisse d'une colonne (avant `kx`) et profondeur de chaque rangée ; la quatrième est le stationnement. */
const COL_X = 5.8;
const ROW_Z = [-5.8, -1.2, 3.4, 8.7] as const;
const PAGE_W = 3.4;
const PAGE_D = 2.6;
/** Rayon de la bande de sondes. */
const STRIP_PITCH = 0.9;

interface Ctx {
  b: SceneBuilder;
  m: Module;
  /** Portique : sa place suit la rangée courante. */
  gantry: Module;
  q: Params;
  /** Dessus du socle. */
  top: number;
  /** Abscisse de la colonne c et profondeur de la rangée r. */
  cx: (c: number) => number;
  /** Hauteur de la poutre du portique. */
  beam: number;
}

/** Repli final : la composition converge vers son centre et disparaît. */
function root(): Module {
  return new Module(0, (f, out) => {
    out.s = Math.max(0, 1 - ramp(f.depart ?? 0, 0.55, 1));
    out.px = 0;
    out.py = 0;
    out.pz = 0;
  });
}

/** Part de la structure encore montée pendant la sortie (le portique et ses signaux s'éteignent avant l'aplatissement). */
const alive = (f: SelFrame): number => 1 - ramp(f.depart ?? 0, 0, 0.3);
/** Facteur d'aplatissement vertical de la sortie : le site devient un dossier posé sur le socle. */
const flat = (f: SelFrame): number => 1 - 0.86 * ramp(f.depart ?? 0, 0.2, 0.55);

/** Pose aplatie : les cubes restent posés sur le socle, leur hauteur et leur élévation suivent `flat`. */
function put(
  p: Pose,
  f: SelFrame,
  top: number,
  x: number,
  y: number,
  z: number,
  sx: number,
  sy: number,
  sz: number
): void {
  const k = flat(f);
  setBox(p, x, top + (y - top) * k, z, sx, Math.max(1e-4, sy * k), sz);
}

/* ------------------------------------------------------------------ */
/* Instant de la scène et vue des pages                                 */
/* ------------------------------------------------------------------ */
/** Instant du cycle : celui de la démonstration, ou le repos tant que le laboratoire de résilience pilote la scène. */
const uOf = (f: SelFrame): number =>
  f.diag ? REST_U : phaseOf(f.time + POSTER);

const views: PageView[] = Array.from({ length: PAGES }, () => ({
  s: 0,
  tone: 0,
  glow: 0,
  ev: 0,
  flag: 0,
  frame: 0,
  cage: 0,
  relief: 0,
}));
const stamps = new Float64Array(PAGES).fill(Number.NaN);
const rawView = (page: number, u: number): PageView => {
  if (stamps[page] !== u) {
    stamps[page] = u;
    pageAt(page, u, views[page]);
  }
  return views[page];
};
const merged: PageView = { ...views[0] };
/** Vue d'une page : le service du centre prend l'état du laboratoire de résilience quand il pilote la scène. */
function viewOf(f: SelFrame, page: number): PageView {
  const v = rawView(page, uOf(f));
  const d = f.diag;
  if (!d || page !== PAGE_SERVICE) return v;
  Object.assign(merged, v);
  const open = d.s === 2;
  merged.s =
    d.s === 0 ? S.OK : open ? S.FINDING : d.s === 1 ? S.UNVERIFIED : S.RESOLVED;
  merged.tone = DIAG_TONES[d.s] ?? TONE_OK;
  merged.glow = open ? 0.8 : 0.45;
  merged.flag = d.active ? 1 : 0;
  merged.relief = open ? 1 : d.s === 1 ? 0.6 : 0.35;
  return merged;
}

const pv: ProbeView = { col: 1, down: 0, sweep: -1, page: -1 };
let probeU = Number.NaN;
function probeOf(f: SelFrame): ProbeView {
  const u = uOf(f);
  if (f.diag) {
    pv.col = 1;
    pv.down = 0.55;
    pv.sweep = -1;
    pv.page = PAGE_SERVICE;
    probeU = Number.NaN;
    return pv;
  }
  if (probeU !== u) {
    probeU = u;
    probeAt(u, pv);
  }
  return pv;
}

const rowOf = (f: SelFrame): number => (f.diag ? 1 : portalRow(uOf(f)));
const rowZ = (row: number): number => {
  const i = Math.min(ROW_Z.length - 2, Math.max(0, Math.floor(row)));
  return lerp(ROW_Z[i], ROW_Z[i + 1], row - i);
};

/* ------------------------------------------------------------------ */
/* Socle, liens du site                                                  */
/* ------------------------------------------------------------------ */
function addBase({ b, m, q, top, cx }: Ctx): void {
  const floor = top - 1;
  b.fixed('g', m, [0, floor + 0.5, 0], [q.w - 1.2, 1, q.zd], {});
  b.fixed('a', m, [0, floor + 1.05, q.zd / 2 - 0.35], [q.w - 3, 0.1, 0.3], {
    tone: 0,
  });
  // Liens du site : la racine (fond, centre) relie les colonnes, chaque colonne descend vers ses pages.
  const z0 = ROW_Z[0];
  const z2 = ROW_Z[2];
  b.fixed('a', m, [0, top + 0.08, z0], [cx(2) - cx(0), 0.16, 0.22], {});
  for (let c = 0; c < COLS; c += 1)
    b.fixed(
      'a',
      m,
      [cx(c), top + 0.08, (z0 + z2) / 2],
      [0.22, 0.16, z2 - z0],
      {}
    );
}

/* ------------------------------------------------------------------ */
/* Pages : corps, face d'état, voyant, preuve, fanion, cadre, cage       */
/* ------------------------------------------------------------------ */
function addPages({ b, m, top, q, cx }: Ctx): void {
  const w = PAGE_W * q.kx;
  for (let page = 0; page < PAGES; page += 1) {
    const col = page % COLS;
    const row = Math.floor(page / COLS);
    const x = cx(col);
    const z = ROW_Z[row];
    const h = HEIGHTS[page];
    // Corps : un soubassement et un étage plus étroit, deux bandes d'alu de part et d'autre de la face.
    b.cube('g', m, (p, f) =>
      put(
        p,
        f,
        top,
        x,
        top + 0.2 + (h * 0.6) / 2,
        z,
        w + 0.35,
        h * 0.6,
        PAGE_D + 0.3
      )
    );
    b.cube('g', m, (p, f) =>
      put(
        p,
        f,
        top,
        x,
        top + 0.2 + h * 0.6 + (h * 0.4) / 2,
        z,
        w,
        h * 0.4,
        PAGE_D
      )
    );
    b.cube('a', m, (p, f) =>
      put(p, f, top, x, top + 0.1, z, w + 0.7, 0.2, PAGE_D + 0.7)
    );
    b.cube('a', m, (p, f) =>
      put(p, f, top, x, top + 0.2 + h + 0.12, z, w + 0.3, 0.24, PAGE_D + 0.3)
    );
    const faceY = top + 0.2 + h * 0.52;
    b.cube('a', m, (p, f) =>
      put(
        p,
        f,
        top,
        x,
        faceY + 1.0,
        z + PAGE_D / 2 + 0.06,
        w * 0.78,
        0.12,
        0.14
      )
    );
    b.cube('a', m, (p, f) =>
      put(
        p,
        f,
        top,
        x,
        faceY - 1.0,
        z + PAGE_D / 2 + 0.06,
        w * 0.78,
        0.12,
        0.14
      )
    );
    // Face d'état : la teinte dit ce que la dernière vérification a constaté.
    b.cube(
      'o',
      m,
      (p, f) => {
        const v = viewOf(f, page);
        put(p, f, top, x, faceY, z + PAGE_D / 2 + 0.1, w * 0.7, 1.55, 0.18);
        p.tone = v.tone;
        p.glow = v.glow * alive(f);
      },
      { tone: TONE_STEEL }
    );
    // Voyant de toit : lisible d'en haut, même teinte que la face.
    b.cube(
      'o',
      m,
      (p, f) => {
        const v = viewOf(f, page);
        put(p, f, top, x, top + 0.2 + h + 0.24 + 0.2, z, 1, 0.4, 1);
        p.tone = v.tone;
        p.glow = v.glow * alive(f);
      },
      { tone: TONE_STEEL }
    );
    if (page === PAGE_RECOVERY || page === PAGE_OPEN || page === PAGE_SERVICE)
      addEvidence({ b, m, top, q }, page, x, z, h, w);
    if (page === PAGE_RECOVERY || page === PAGE_SERVICE)
      addFlag({ b, m, top }, page, x, z, h, w);
    if (page === PAGE_RECOVERY) addFrame({ b, m, top }, page, x, z, faceY, w);
    if (page === PAGE_OPEN) addCage({ b, m, top }, page, x, z, h, w);
  }
}

/** Preuve : une plaque de papier sort du socle devant la page, deux lignes de texte gravées. */
function addEvidence(
  { b, m, top }: { b: SceneBuilder; m: Module; top: number; q: Params },
  page: number,
  x: number,
  z: number,
  _h: number,
  w: number
): void {
  const ev = (f: SelFrame): number =>
    page === PAGE_SERVICE ? (f.diag?.s === 2 ? 1 : 0) : viewOf(f, page).ev;
  const zz = z + PAGE_D / 2 + 1.25;
  b.cube(
    'o',
    m,
    (p, f) => {
      const e = ev(f) * alive(f);
      put(
        p,
        f,
        top,
        x,
        top + 0.15 + (1.35 * e) / 2,
        zz,
        w * 0.62 * Math.min(1, e * 2) + 1e-4,
        1.35 * e + 1e-4,
        0.14
      );
      p.tone = TONE_PAPER;
      p.glow = 0.12;
    },
    { tone: TONE_PAPER }
  );
  for (const k of [0, 1])
    b.cube('g', m, (p, f) => {
      const e = ev(f) * alive(f);
      put(
        p,
        f,
        top,
        x,
        top + 0.15 + 0.78 * e - k * 0.34 * e,
        zz + 0.09,
        w * 0.4 * e + 1e-4,
        0.1 * e + 1e-4,
        0.06
      );
    });
}

/** Fanion de prise en compte : un mât et un drapeau de papier sur le toit — rien n'est résolu pour autant. */
function addFlag(
  { b, m, top }: { b: SceneBuilder; m: Module; top: number },
  page: number,
  x: number,
  z: number,
  h: number,
  w: number
): void {
  const fl = (f: SelFrame): number => viewOf(f, page).flag;
  const px = x + w / 2 - 0.35;
  b.cube('a', m, (p, f) => {
    const k = fl(f) * alive(f);
    put(
      p,
      f,
      top,
      px,
      top + 0.2 + h + 0.36 + (2.2 * k) / 2,
      z,
      0.14,
      2.2 * k + 1e-4,
      0.14
    );
  });
  b.cube(
    'o',
    m,
    (p, f) => {
      const k = fl(f) * alive(f);
      put(
        p,
        f,
        top,
        px - 0.5 * k,
        top + 0.2 + h + 0.36 + 2.2 * k - 0.3,
        z,
        1.0 * k + 1e-4,
        0.55 * k + 1e-4,
        0.1
      );
      p.tone = TONE_PAPER;
      p.glow = 0.15;
    },
    { tone: TONE_PAPER }
  );
}

/** Cadre autour de la face : menthe pour un rétablissement confirmé, orange pour la rechute du même incident. */
function addFrame(
  { b, m, top }: { b: SceneBuilder; m: Module; top: number },
  page: number,
  x: number,
  z: number,
  faceY: number,
  w: number
): void {
  const fw = w * 0.7 + 0.6;
  const fh = 1.55 + 0.6;
  const zz = z + PAGE_D / 2 + 0.3;
  const bars: [number, number, number, number][] = [
    [0, fh / 2, fw, 0.13],
    [0, -fh / 2, fw, 0.13],
    [-fw / 2, 0, 0.13, fh],
    [fw / 2, 0, 0.13, fh],
  ];
  for (const [dx, dy, sx, sy] of bars)
    b.cube(
      'o',
      m,
      (p, f) => {
        const v = viewOf(f, page);
        const k = v.frame * alive(f);
        put(
          p,
          f,
          top,
          x + dx,
          faceY + dy,
          zz,
          sx * k + 1e-4,
          sy * k + 1e-4,
          0.12
        );
        p.tone = v.s === S.REGRESSION ? TONE_BAD : TONE_OK;
        p.glow = 0.55;
      },
      { tone: TONE_OK }
    );
}

/** Cage « non vérifié » : quatre montants et un cadre en acier autour de la page que le scan partiel n'a pas revisitée. */
function addCage(
  { b, m, top }: { b: SceneBuilder; m: Module; top: number },
  page: number,
  x: number,
  z: number,
  h: number,
  w: number
): void {
  const hx = w / 2 + 0.38;
  const hz = PAGE_D / 2 + 0.38;
  const hh = h + 1.0;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      b.cube('a', m, (p, f) => {
        const k = viewOf(f, page).cage * alive(f);
        put(
          p,
          f,
          top,
          x + sx * hx,
          top + (hh * k) / 2,
          z + sz * hz,
          0.16,
          hh * k + 1e-4,
          0.16
        );
      });
  const rim = (dx: number, dz: number, sx: number, sz: number): void =>
    b.cube('a', m, (p, f) => {
      const k = viewOf(f, page).cage * alive(f);
      put(
        p,
        f,
        top,
        x + dx,
        top + hh * k,
        z + dz,
        sx * k + 1e-4,
        0.14,
        sz * k + 1e-4
      );
    });
  rim(0, hz, hx * 2, 0.14);
  rim(0, -hz, hx * 2, 0.14);
  rim(-hx, 0, 0.14, hz * 2);
  rim(hx, 0, 0.14, hz * 2);
}

/* ------------------------------------------------------------------ */
/* Panneau de rapport : la même grille 3 × 3, une cellule par page       */
/* ------------------------------------------------------------------ */
function addBoard({ b, m, top, q }: Ctx): void {
  const kx = q.kx;
  const cellW = 2.3 * kx;
  const pitchX = 2.7 * kx;
  const pitchY = 2.35;
  const z = -8.5;
  const y0 = top + 4.6;
  const bw = pitchX * 2 + cellW + 1.1 * kx;
  const bh = pitchY * 2 + 2.0 + 0.9;
  b.cube('g', m, (p, f) =>
    put(p, f, top, 0, y0 + bh / 2, z - 0.2, bw, bh, 0.5)
  );
  b.cube('a', m, (p, f) =>
    put(p, f, top, 0, y0 + bh + 0.1, z - 0.1, bw + 0.3, 0.2, 0.9)
  );
  for (const sx of [-1, 1])
    b.cube('g', m, (p, f) =>
      put(
        p,
        f,
        top,
        sx * (bw / 2 - 0.5 * kx),
        top + (y0 - top) / 2,
        z - 0.2,
        0.7 * kx,
        y0 - top,
        0.7
      )
    );
  for (let page = 0; page < PAGES; page += 1) {
    const col = page % COLS;
    const row = Math.floor(page / COLS);
    b.cube(
      'o',
      m,
      (p, f) => {
        const v = viewOf(f, page);
        const depth = 0.18 + v.relief * 0.55;
        put(
          p,
          f,
          top,
          (col - 1) * pitchX,
          y0 + 0.45 + 1.0 + (ROWS - 1 - row) * pitchY,
          z + 0.25 + depth / 2,
          cellW,
          2.0,
          depth
        );
        p.tone = v.tone;
        p.glow = v.glow * 0.8 * alive(f);
      },
      { tone: TONE_STEEL }
    );
  }
}

/* ------------------------------------------------------------------ */
/* Portique : rails, poutre, chariot, sonde et plan d'inspection         */
/* ------------------------------------------------------------------ */
function addGantry({ b, m, gantry, q, top, beam, cx }: Ctx): void {
  const lx = (COL_X + PAGE_W / 2 + 1.7) * q.kx;
  // Rails au sol de chaque côté du site, du fond au stationnement.
  for (const s of [-1, 1])
    b.fixed(
      'a',
      m,
      [s * lx, top + 0.12, (ROW_Z[0] + ROW_Z[3]) / 2],
      [0.4, 0.24, ROW_Z[3] - ROW_Z[0] + 3.4],
      {}
    );
  for (const s of [-1, 1]) {
    b.cube('a', gantry, (p, f) => {
      put(p, f, top, s * lx, top + 0.45, 0, 1.3, 0.5, 1.3);
    });
    b.cube('g', gantry, (p, f) => {
      put(
        p,
        f,
        top,
        s * lx,
        top + 0.7 + (beam - top - 0.9) / 2,
        0,
        0.8,
        beam - top - 0.9,
        0.8
      );
    });
  }
  b.cube('g', gantry, (p, f) => {
    put(p, f, top, 0, beam, 0, lx * 2 + 1.1, 0.6, 0.9);
  });
  // Bande de voyants le long de la poutre : allumée pendant un passage, éteinte au stationnement.
  b.cube(
    'o',
    gantry,
    (p, f) => {
      const v = probeOf(f);
      put(p, f, top, 0, beam - 0.5, 0.58, lx * 1.8, 0.1, 0.06);
      p.tone = TONE_PROBE;
      p.glow = (0.1 + 0.5 * (v.page >= 0 ? 1 : 0)) * alive(f);
    },
    { tone: TONE_PROBE }
  );
  // Chariot et sonde : glissent sur la colonne de la page visée et descendent sur elle.
  const trolleyX = (f: SelFrame): number => cx(probeOf(f).col);
  b.cube('a', gantry, (p, f) => {
    put(p, f, top, trolleyX(f), beam - 0.7, 0, 2.2, 0.6, 1.5);
  });
  const reach = (f: SelFrame): number => {
    const v = probeOf(f);
    const row = rowOf(f);
    const rowIdx = v.page >= 0 ? Math.floor(v.page / COLS) : Math.round(row);
    const roof =
      top +
      0.2 +
      (HEIGHTS[Math.min(PAGES - 1, rowIdx * COLS + Math.round(v.col))] ?? 3) +
      0.9;
    return lerp(beam - 1.35, roof, v.down);
  };
  b.cube('a', gantry, (p, f) => {
    const y1 = beam - 1.0;
    const y2 = reach(f);
    put(
      p,
      f,
      top,
      trolleyX(f),
      (y1 + y2) / 2,
      0,
      0.3,
      Math.max(0.05, y1 - y2),
      0.3
    );
  });
  b.cube(
    'o',
    gantry,
    (p, f) => {
      put(p, f, top, trolleyX(f), reach(f) - 0.3, 0, 1.2, 0.6, 1.2);
      p.tone = TONE_PROBE;
      p.glow = (0.35 + 0.5 * probeOf(f).down) * alive(f);
    },
    { tone: TONE_PROBE }
  );
  // Plan d'inspection : une fine plaque bleue traverse la page du toit au socle pendant sa vérification.
  b.cube(
    'o',
    m,
    (p, f) => {
      const v = probeOf(f);
      const page = v.page;
      if (v.sweep < 0 || page < 0) {
        put(p, f, top, 0, top, 0, 1e-4, 1e-4, 1e-4);
        return;
      }
      const h = HEIGHTS[page];
      const y = lerp(top + 0.2 + h, top + 0.25, v.sweep);
      put(
        p,
        f,
        top,
        cx(page % COLS),
        y,
        ROW_Z[Math.floor(page / COLS)],
        (PAGE_W + 0.5) * q.kx,
        0.1,
        PAGE_D + 0.5
      );
      p.tone = TONE_PROBE;
      p.glow = 0.9 * alive(f);
    },
    { tone: TONE_PROBE }
  );
}

/** Balise de notification : une seule impulsion pour le constat, jamais une rafale. */
function addBeacon({ b, m, top, q }: Ctx): void {
  const x = (COL_X + PAGE_W / 2 + 1.7) * q.kx + 1.9;
  const z = ROW_Z[0] - 1.2;
  b.fixed('a', m, [x, top + 2.0, z], [0.4, 4.0, 0.4], {});
  b.cube(
    'o',
    m,
    (p, f) => {
      const k = f.diag ? 0 : beaconAt(uOf(f));
      const s = 0.9 + 0.8 * k;
      put(p, f, top, x, top + 4.3 + (s - 0.9) / 2, z, s, s, s);
      p.tone = k > 0.02 ? TONE_AMBER : TONE_STEEL;
      p.glow = (0.1 + 0.9 * k) * alive(f);
    },
    { tone: TONE_STEEL }
  );
}

/* ------------------------------------------------------------------ */
/* Bande de sondes : les dernières vérifications, dans l'ordre            */
/* ------------------------------------------------------------------ */
const stripBuf: number[] = [];
function addStrip({ b, m, top, q }: Ctx): void {
  const z = q.zd / 2 - 1.15;
  for (let k = 0; k < STRIP; k += 1) {
    const x = (k - (STRIP - 1) / 2) * STRIP_PITCH * Math.min(1, q.kx + 0.1);
    b.cube(
      'o',
      m,
      (p, f) => {
        let list: readonly number[];
        if (f.diag) list = f.diag.hist;
        else {
          stripAt(uOf(f), stripBuf);
          list = stripBuf;
        }
        const first = Math.max(0, list.length - STRIP);
        const value = list[first + k];
        const filled = value === undefined ? 0 : 1;
        put(
          p,
          f,
          top,
          x,
          top + 0.15 + 0.2 * (0.3 + 0.7 * filled),
          z,
          0.62 * q.kx + 0.1,
          0.12 + 0.28 * filled,
          0.62
        );
        p.tone =
          value === undefined ? TONE_STEEL : value === 1 ? TONE_OK : TONE_BAD;
        p.glow = (value === undefined ? 0.04 : 0.45) * alive(f);
      },
      { tone: TONE_STEEL }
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
  const top = -q.h / 2 + 1;
  const gantry = new Module(
    1,
    (f, out) => {
      out.pz = rowZ(rowOf(f));
    },
    m
  );
  const ctx: Ctx = {
    b,
    m,
    gantry,
    q,
    top,
    cx: (c) => (c - 1) * COL_X * q.kx,
    beam: top + 7.0,
  };
  addBase(ctx);
  addPages(ctx);
  addBoard(ctx);
  addGantry(ctx);
  addBeacon(ctx);
  addStrip(ctx);
  return {
    id: 'siteguardian',
    extent: { w: q.w, h: q.h },
    view: { yaw: -0.3, pitch: 0.34 },
    g: b.g,
    a: b.a,
    o: b.o,
    anchors: [[0, 0, 0]],
    order: b.order,
  };
}

const cache: Array<SelectionScene | undefined> = [];
/** Composition de SiteGuardian (large ou étroite), construite une fois : aucune graine ne la modifie. */
export function siteguardianScene(compact: boolean = false): SelectionScene {
  const k = compact ? 1 : 0;
  return (cache[k] ??= build(compact));
}
