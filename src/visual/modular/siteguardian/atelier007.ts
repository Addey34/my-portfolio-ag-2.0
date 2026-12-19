import {
  Module,
  SceneBuilder,
  ramp,
  setBox,
  type SelFrame,
  type SelectionScene,
} from '../selection/kit';
import {
  CHECKS,
  CHECK_HALF,
  COLS,
  DIAG_TONES,
  PAGES,
  PAGE_SERVICE,
  POSTER,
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
  stripAt,
  type PageView,
} from './model';

/**
 * PORT-TRIO-007 — prototype « Registre de vérification ».
 * Les neuf pages fictives ont une position stable dans une matrice ouverte.
 * Le cadre de lecture vise effectivement une page ; les preuves et fanions
 * restent attachés à leur page. La bande de droite conserve les observations.
 * En mode laboratoire, seule la page du service suivi reçoit son état réel
 * (les autres restent non vérifiées). Aucun scan réseau n'est effectué.
 */
type Point = readonly [number, number, number];
const pageX = (page: number) => -7 + (page % COLS) * 4.9;
const pageY = (page: number) => 4.65 - Math.floor(page / COLS) * 4.65;
const pageZ = (page: number) => (page % COLS === 1 ? 0.1 : -0.5);

function blank(): PageView {
  return {
    s: S.UNVERIFIED,
    tone: TONE_STEEL,
    glow: 0.05,
    ev: 0,
    flag: 0,
    frame: 0,
    cage: 0,
    relief: 0,
  };
}

function state(f: SelFrame, page: number, out: PageView): PageView {
  if (!f.diag) return pageAt(page, phaseOf(f.time + POSTER), out);
  Object.assign(out, blank());
  if (page !== PAGE_SERVICE) return out;
  const d = f.diag;
  out.s =
    d.s === 0 && !d.active
      ? S.OK
      : d.active
        ? d.s === 3
          ? S.ACK
          : S.FINDING
        : S.UNVERIFIED;
  out.tone = DIAG_TONES[d.s] ?? TONE_STEEL;
  out.glow = d.active ? 0.8 : 0.35;
  out.ev = d.active ? 1 : 0;
  out.flag = d.active ? 1 : 0;
  out.relief = d.active ? 1 : 0.3;
  return out;
}

function build(compact: boolean): SelectionScene {
  const b = new SceneBuilder();
  const root = new Module(0, (f, out) => {
    out.s = 1 - ramp(f.depart ?? 0, 0.55, 1);
  });
  const k = compact ? 0.76 : 1;
  const h = 18;
  const w = 26 * k;
  const x = (n: number) => n * k;
  const fixed = (
    fin: 'g' | 'a' | 'o',
    p: Point,
    size: Point,
    tone = 0,
    glow = 0
  ) =>
    b.fixed(fin, root, [x(p[0]), p[1], p[2]], [x(size[0]), size[1], size[2]], {
      tone,
      glow,
    });

  // Ossature arrière. Les pages sont montées sur des traverses, le
  // registre de droite a sa propre colonne et partage les pieds.
  for (const px of [-9.45, 5.25, 10.1]) {
    fixed('g', [px, -8.6, -0.7], [2.4, 0.8, 3.1]);
    fixed('g', [px, -0.2, -1.75], [0.46, 16, 0.58]);
    fixed('a', [px, -0.2, -1.42], [0.14, 15.4, 0.14], TONE_STEEL);
  }
  for (const yy of [-7.4, -4.65, 0, 4.65, 7.4])
    fixed('a', [-2.1, yy, -1.65], [14.7, 0.24, 0.3], TONE_STEEL);
  for (const yy of [-7.4, 7.4])
    fixed('g', [7.675, yy, -1.75], [4.85, 0.4, 0.58]);

  // Pages : silhouette de document, deux lignes gravées, témoin et
  // emplacement de preuve. Les indicateurs ne dépendent pas du hasard.
  for (let page = 0; page < PAGES; page++) {
    const px = pageX(page);
    const py = pageY(page);
    const pz = pageZ(page);
    const v = blank();
    fixed('a', [px, py, (pz - 1.65) / 2], [0.65, 0.65, pz + 1.65], TONE_STEEL);
    fixed('g', [px, py, pz], [3.95, 3.42, 0.62]);
    fixed('a', [px, py + 1.55, pz + 0.37], [3.7, 0.12, 0.18], TONE_STEEL);
    for (let i = 0; i < 2; i++)
      fixed(
        'a',
        [px - 0.35, py + 0.5 - i * 0.65, pz + 0.35],
        [2.55 - i * 0.45, 0.13, 0.09],
        TONE_PAPER
      );
    b.cube('o', root, (p, f) => {
      const s = state(f, page, v);
      setBox(p, x(px + 1.35), py + 1.03, pz + 0.49, x(0.52), 0.52, 0.32);
      p.tone = s.tone;
      p.glow = s.glow;
    });
    // Le constat porte sa preuve ; la plaque reste attachée au document.
    b.cube('a', root, (p, f) => {
      const s = state(f, page, v);
      const e = Math.max(0.0001, s.ev);
      setBox(
        p,
        x(px - 0.6),
        py - 0.92,
        pz + 0.43 + 0.48 * e,
        x(1.95 * e),
        0.75 * e,
        0.15 * e
      );
      p.tone = TONE_PAPER;
    });
    // Fanion distinct : prise en compte / incident actif, jamais une résolution.
    b.cube(
      'o',
      root,
      (p, f) => {
        const e = Math.max(0.0001, state(f, page, v).flag);
        setBox(
          p,
          x(px + 1.2),
          py - 1.1,
          pz + 0.57,
          x(0.52 * e),
          0.9 * e,
          0.2 * e
        );
        p.glow = 0.45;
      },
      { tone: TONE_AMBER }
    );
    // Cadre de confirmation ou régression, ou absence de revisite :
    // des marques de géométrie distinctes de la couleur du voyant.
    for (const side of [-1, 1]) {
      b.cube('o', root, (p, f) => {
        const s = state(f, page, v);
        const e = Math.max(0.0001, s.frame);
        setBox(
          p,
          x(px + side * 1.74),
          py,
          pz + 0.46,
          x(0.13),
          2.8 * e,
          0.12 * e
        );
        p.tone = s.tone;
        p.glow = 0.4;
      });
      b.cube(
        'a',
        root,
        (p, f) => {
          const e = Math.max(0.0001, state(f, page, v).cage);
          setBox(
            p,
            x(px + side * 0.92),
            py,
            pz + 0.8,
            x(0.16 * e),
            3 * e,
            0.18 * e
          );
        },
        { tone: TONE_STEEL }
      );
    }
  }

  // Lecture optique : un liseré intégré à la page inspectée, pas de
  // chariot fictif qui devrait traverser la matrice en une fraction de seconde.
  // Les fenêtres de CHECKS sont disjointes ; une impulsion revient à zéro
  // avant la suivante. En laboratoire, pas de balayage fictif sans événement.
  for (let page = 0; page < PAGES; page++) {
    const px = pageX(page);
    const py = pageY(page);
    const pz = pageZ(page);
    const reading = (f: SelFrame) => {
      if (f.diag)
        return { intensity: page === PAGE_SERVICE ? 0.45 : 0, sweep: -1 };
      const u = phaseOf(f.time + POSTER);
      const c = CHECKS.find(
        (check) => check.page === page && Math.abs(check.t - u) <= CHECK_HALF
      );
      if (!c) return { intensity: 0, sweep: -1 };
      const sweep = (u - c.t + CHECK_HALF) / (2 * CHECK_HALF);
      return {
        intensity: ramp(sweep, 0, 0.15) * (1 - ramp(sweep, 0.85, 1)),
        sweep,
      };
    };
    for (const side of [-1, 1]) {
      b.cube(
        'o',
        root,
        (p, f) => {
          const a = reading(f);
          setBox(
            p,
            x(px + side * 1.94),
            py,
            pz + 0.46,
            x(0.13),
            Math.max(0.0001, 3.2 * a.intensity),
            0.12
          );
          p.glow = a.intensity;
        },
        { tone: TONE_PROBE }
      );
    }
    b.cube(
      'o',
      root,
      (p, f) => {
        const a = reading(f);
        const e = Math.max(0.0001, a.sweep < 0 ? 0 : a.intensity);
        setBox(
          p,
          x(px),
          py + (a.sweep < 0 ? 0 : 1.45 - 2.9 * a.sweep),
          pz + 0.59,
          x(3.55 * e),
          0.09 * e,
          0.14 * e
        );
        p.glow = a.intensity;
      },
      { tone: TONE_PROBE }
    );
  }

  // Historique des vérifications, ordre de lecture de gauche à droite
  // et de haut en bas, sans fabriquer de valeurs pour les cases vides.
  const history: number[] = [];
  fixed('a', [10.1, 0, -1.32], [0.65, 1.25, 0.65], TONE_STEEL);
  fixed('g', [9, 0, -0.75], [5.4, 12.8, 0.75]);
  fixed('a', [9, 6.27, -0.3], [5.4, 0.23, 0.3], TONE_STEEL);
  for (let i = 0; i < STRIP; i++) {
    const px = 7.48 + (i % 3) * 1.52;
    const py = 4.3 - Math.floor(i / 3) * 1.63;
    fixed('a', [px, py, -0.3], [1.32, 1.3, 0.1], TONE_STEEL);
    b.cube('o', root, (p, f) => {
      if (!f.diag) stripAt(phaseOf(f.time + POSTER), history);
      const values = f.diag ? f.diag.hist : history;
      const offset = Math.max(0, values.length - STRIP);
      const value = values[offset + i];
      const shown = value === 0 || value === 1;
      setBox(
        p,
        x(px),
        py,
        -0.15,
        x(shown ? 0.96 : 0.18),
        shown ? 0.88 : 0.18,
        shown ? 0.22 : 0.08
      );
      p.tone = shown ? (value === 1 ? TONE_OK : TONE_BAD) : TONE_STEEL;
      p.glow = shown ? 0.35 : 0.04;
    });
  }
  b.cube(
    'o',
    root,
    (p, f) => {
      const value = f.diag
        ? Number(f.diag.active)
        : beaconAt(phaseOf(f.time + POSTER));
      setBox(p, x(9), -5.75, -0.15, x(3.65), 0.32, 0.2);
      p.glow = 0.06 + 0.85 * value;
    },
    { tone: TONE_AMBER }
  );

  return {
    id: 'siteguardian',
    extent: { w, h },
    view: { yaw: -0.17, pitch: 0.09 },
    g: b.g,
    a: b.a,
    o: b.o,
    order: b.order,
    anchors: [[0, 0, 0]],
  };
}

const cache: Array<SelectionScene | undefined> = [];
/** Prototype isolé, non activé avant qualification. */
export function guardianAtelier007(compact = false): SelectionScene {
  const i = compact ? 1 : 0;
  return (cache[i] ??= build(compact));
}
