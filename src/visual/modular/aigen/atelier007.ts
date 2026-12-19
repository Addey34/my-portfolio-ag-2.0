import {
  Module,
  SceneBuilder,
  lerp,
  ramp,
  setBox,
  type SelFrame,
  type SelectionScene,
} from '../selection/kit';
import {
  POSTER,
  QUEUE,
  TOKENS,
  assembleOf,
  phaseOf,
  reliefAt,
  resultAt,
  runResult,
  tokenAt,
  type Token,
} from './model';

/**
 * PORT-TRIO-007 — prototype « Instrument de calcul ».
 * Une structure ouverte et verticale, sans plateau commun :
 * requête et file à gauche, appariement et runtime au centre,
 * résultat en relief vertical à droite. Les tâches du laboratoire
 * pilotent les états ; le cycle autonome reste une illustration.
 * Aucun modèle d'IA ni génération multimédia n'est exécuté ici.
 */
const VIOLET = 9;
const STEEL = 8;
const PAPER = 7;
const OK = 6;
const WARN = 5;

type Point = readonly [number, number, number];
type Size = readonly [number, number, number];

const mix = (a: Point, b: Point, t: number): Point => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

function build(compact: boolean): SelectionScene {
  const b = new SceneBuilder();
  const root = new Module(0, (f, out) => {
    out.s = 1 - ramp(f.depart ?? 0, 0.55, 1);
  });
  const k = compact ? 0.76 : 1;
  const w = 26 * k;
  const h = 18;
  const floor = -h / 2;
  const x = (n: number) => n * k;
  const point = (p: Point): Point => [x(p[0]), p[1], p[2]];
  const size = (s: Size): Size => [x(s[0]), s[1], s[2]];
  const fixed = (fin: 'g' | 'a' | 'o', p: Point, s: Size, tone = 0, glow = 0) =>
    b.fixed(fin, root, point(p), size(s), { tone, glow });
  const progress = (f: SelFrame) =>
    f.run?.length ? runResult(f.run) : resultAt(phaseOf(f.time + POSTER).u).a;

  // Deux montants arrière et une traverse basse : structure porteuse,
  // pas de table. Les trois familles ont leur propre volume.
  for (const side of [-1, 1]) {
    const px = side * 8.6;
    fixed('g', [px, floor + 0.35, -0.5], [3.7, 0.7, 3.2]);
    fixed('a', [px, -0.25, -1.65], [0.55, 16, 0.55], STEEL);
    fixed('g', [px, -0.25, -1.65], [0.86, 15.4, 0.3]);
  }
  fixed('g', [0, -7.65, -1.65], [17.2, 0.65, 0.65]);
  fixed('a', [0, -7.28, -1.32], [17.2, 0.12, 0.18], STEEL);

  // Colonne porteuse centrale, entretoises et chemin de connexion derrière les façades.
  fixed('g', [0, -0.3, -1.65], [0.85, 14.7, 0.55]);
  fixed('a', [0, -7.65, -1.65], [0.65, 0.65, 0.65], STEEL);
  for (const [px, yy] of [
    [-8.6, 4.55],
    [-8.6, -2.2],
    [8.6, 0.6],
    [0, 4.25],
    [0, -1.85],
  ])
    fixed('a', [px, yy, -1.28], [0.75, 0.65, 0.65], STEEL);
  fixed('a', [-4.3, 3.2, -1.65], [8.6, 0.22, 0.22], VIOLET);
  fixed('a', [0, 1.15, -1.65], [0.22, 4.1, 0.22], VIOLET);
  fixed('a', [4.3, -1.85, -1.65], [8.6, 0.22, 0.22], VIOLET);

  // Requête : fenêtre compacte, bordure fine et trois lignes de saisie.
  fixed('g', [-8, 4.55, -0.65], [5.8, 5.3, 0.72]);
  fixed('a', [-8, 7.24, -0.65], [6.05, 0.25, 0.82], STEEL);
  for (const side of [-1, 1])
    fixed('a', [-8 + side * 2.85, 4.55, -0.22], [0.12, 5.1, 0.15], STEEL);
  for (let i = 0; i < 3; i++)
    fixed(
      'o',
      [-9.9 + (3.3 - i * 0.45) / 2, 5.65 - i * 0.8, -0.22],
      [3.3 - i * 0.45, 0.18, 0.12],
      PAPER,
      0.08
    );
  fixed('o', [-5.55, 3.2, -0.15], [0.45, 0.45, 0.22], VIOLET, 0.55);

  // Registre : quatre positions persistantes, séparées physiquement.
  const queueAt = (slot: number): Point => [-8, 0.25 - slot * 1.65, 1.05];
  for (let i = 0; i < QUEUE; i++) {
    const q = queueAt(i);
    fixed('g', [q[0], q[1], -0.72], [5.6, 1.38, 0.6]);
    fixed('a', [q[0], q[1] - 0.65, -0.16], [5.4, 0.14, 0.55], STEEL);
    fixed('o', [q[0] - 2.2, q[1], -0.13], [0.25, 0.42, 0.18], VIOLET, 0.15);
  }

  // Agent associé et noyau : une fenêtre d'appariement et trois
  // cartouches de runtime alternatives, non trois moteurs simultanés.
  fixed('g', [0, 4.25, -0.7], [5.2, 4.4, 0.8]);
  for (const side of [-1, 1]) {
    fixed('a', [side * 2.35, 4.25, 0.05], [0.32, 4.2, 0.65], STEEL);
    fixed('o', [side * 1.45, 4.25, 0.55], [0.35, 1.5, 0.5], VIOLET, 0.25);
  }
  fixed('a', [0, 4.25, 0.5], [2.4, 0.18, 0.4], STEEL);
  fixed('g', [0, -1.85, -0.9], [5.8, 6.4, 1.1]);
  for (let i = 0; i < 3; i++) {
    const yy = 0.3 - i * 1.8;
    fixed('a', [0, yy, -0.05], [5.15, 1.35, 0.55], STEEL);
    for (let fin = 0; fin < 7; fin++)
      fixed('g', [-1.95 + fin * 0.65, yy, 0.28], [0.13, 0.9, 0.22]);
    b.cube(
      'o',
      root,
      (p, f) => {
        // Le laboratoire ne fournit pas l'identité du runtime : aucun choix fictif.
        const active = !f.run?.length && i === phaseOf(f.time + POSTER).c % 3;
        setBox(p, x(2.15), yy, 0.4, x(0.35), 0.48, 0.3);
        p.glow = active ? 0.25 + 0.65 * progress(f) : 0.04;
      },
      { tone: VIOLET }
    );
  }
  // Barre de progression du résultat, bornée même en cas d'échec.
  fixed('g', [0, -6.03, -0.4], [5.4, 0.65, 0.6]);
  b.cube(
    'o',
    root,
    (p, f) => {
      const value = progress(f);
      const length = Math.max(0.0001, 5 * value);
      setBox(p, x(-2.5 + length / 2), -6.03, 0.03, x(length), 0.22, 0.2);
    },
    { tone: VIOLET, glow: 0.65 }
  );

  // Sortie : cadre vertical, relief procédural original et non
  // résultat prétendument généré par un modèle.
  const outX = 8.1;
  const outY = 0.6;
  const n = compact ? 7 : 9;
  const pitch = 8.1 / n;
  fixed('g', [outX, outY, -0.95], [8.9, 10.1, 0.68]);
  for (const side of [-1, 1]) {
    fixed('a', [outX + side * 4.25, outY, -0.52], [0.18, 9.65, 0.25], STEEL);
    fixed('a', [outX, outY + side * 4.75, -0.52], [8.7, 0.18, 0.25], STEEL);
  }
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const gx = outX + (i - (n - 1) / 2) * pitch;
      const gy = outY + (j - (n - 1) / 2) * pitch;
      b.cube('o', root, (p, f) => {
        const { c, u } = phaseOf(f.time + POSTER);
        const live = Boolean(f.run?.length);
        const r = live ? { a: progress(f), fade: 1 } : resultAt(u);
        const a = assembleOf(r.a, i, j, n) * r.fade;
        const relief = reliefAt(live ? 0 : c, i, j, n);
        const depth =
          0.12 + 0.25 * relief.h * a * (1 - 0.82 * ramp(f.depart ?? 0, 0, 0.4));
        const cell = pitch * (0.25 + 0.66 * a);
        setBox(p, x(gx), gy, -0.58 + depth / 2, x(cell), cell, depth);
        p.tone = a < 0.15 ? STEEL : [4, VIOLET, PAPER][relief.band];
        p.glow = 0.04 + a * 0.16;
      });
    }

  // Les jetons restent devant les éléments porteurs. Identité stable
  // par modulo, de la requête au registre, à l'agent et au runtime.
  const entry: Point = [-5.55, 3.2, 1.05];
  const agent: Point = [0, 4.25, 1.05];
  const runtime: Point = [0, -1.85, 1.05];
  for (let t = 0; t < TOKENS; t++) {
    const token: Token = { slot: 0, stage: 0, scale: 0, glow: 0, entry: 0 };
    b.cube('o', root, (p, f) => {
      let at: Point = entry;
      let scale = 0;
      let glow = 0;
      let tone = VIOLET;
      if (f.run?.length) {
        const task = f.run[t];
        if (t === QUEUE) {
          // Le signal du calcul est distinct de son enregistrement persistant.
          const running = f.run.find((slot) => slot.s === 1);
          if (running) {
            at = mix(agent, runtime, ramp(running.p, 0, 0.7));
            at = [at[0], at[1], at[2] + 0.5];
            scale = 0.7;
            glow = 0.85;
          }
        } else if (task && task.s >= 0) {
          at = queueAt(t);
          scale = 1;
          glow = task.s === 1 ? 0.8 : 0.2;
          tone =
            task.s === 2
              ? OK
              : task.s === 3
                ? WARN
                : task.s === 4
                  ? STEEL
                  : VIOLET;
        }
      } else {
        const { c, u } = phaseOf(f.time + POSTER);
        const d = ((((t - c + 1) % TOKENS) + TOKENS) % TOKENS) - 1;
        tokenAt(d, u, token);
        if (!Number.isNaN(token.slot)) {
          at = mix(entry, queueAt(token.slot), token.entry);
        } else {
          at =
            token.stage <= 1
              ? mix(queueAt(0), agent, token.stage)
              : mix(agent, runtime, token.stage - 1);
        }
        scale = token.scale;
        glow = token.glow;
      }
      const s = 0.82 * scale;
      setBox(p, x(at[0]), at[1], at[2], x(s), s, s);
      p.tone = tone;
      p.glow = glow;
    });
  }

  return {
    id: 'aigen',
    extent: { w, h },
    view: { yaw: -0.19, pitch: 0.08 },
    g: b.g,
    a: b.a,
    o: b.o,
    order: b.order,
    anchors: [[0, 0, 0]],
  };
}

const cache: Array<SelectionScene | undefined> = [];
/** Prototype isolé : aucune activation dans le parcours normal à ce stade. */
export function aigenAtelier007(compact = false): SelectionScene {
  const i = compact ? 1 : 0;
  return (cache[i] ??= build(compact));
}
