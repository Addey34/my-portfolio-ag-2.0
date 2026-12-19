import {
  Module,
  SceneBuilder,
  hash,
  lerp,
  ramp,
  setBox,
  type Pose,
  type SelFrame,
  type SelectionScene,
} from '../selection/kit';
import {
  CYCLE,
  POSTER,
  QUEUE,
  TOKENS,
  WIN,
  assembleOf,
  finishAt,
  phaseOf,
  reliefAt,
  resultAt,
  runResult,
  tokenAt,
  type Token,
} from './model';

/**
 * AIGen — « Atelier de calcul » (PORT-3D-AIGEN-001).
 *
 * Une architecture ouverte à cinq étages posée sur un socle, de gauche à droite : le navigateur (une fenêtre qui
 * émet une tâche), les tâches persistantes (un registre au sol et une file de quatre places, FIFO), l'agent local
 * associé (une pince qui se referme sur la tâche, reliée au navigateur par un pont d'appariement), le runtime et
 * les modèles tiers (trois runtimes en alternative, un seul engagé, sous un sceau de manifeste signé, devant des
 * dalles de modèles qui ne sont pas les nôtres) et le résultat, matière dispersée qui se range en relief sur son
 * socle. C'est une interprétation de l'architecture : aucun calcul réel, aucune mesure, une image procédurale.
 *
 * Quand le laboratoire d'exécution du chapitre a des tâches, la file en montre les états réels et le relief suit
 * la progression de la tâche en cours (`SelFrame.run`). Tout est une fonction pure du temps et de cet état.
 *
 * Sortie (`depart`, vers SiteGuardian) : le relief s'aplatit en plaque de vérification, la chaîne s'éteint, puis la
 * composition se replie vers son centre.
 */

export interface Params {
  w: number;
  h: number;
  /** Échelle horizontale des étages (1 en large, moins en étroit). */
  kx: number;
  /** Profondeur du socle. */
  zd: number;
  /** Pixels du relief par côté et leur pas (cellules). */
  n: number;
  pitch: number;
}
export const WIDE: Params = { w: 26, h: 17, kx: 1, zd: 18, n: 9, pitch: 0.95 };
export const COMPACT: Params = {
  w: 20,
  h: 16,
  kx: 0.74,
  zd: 16,
  n: 7,
  pitch: 0.9,
};
export const paramsOf = (compact: boolean): Params =>
  compact ? COMPACT : WIDE;

/** Teinte de la matière d'AIGen : l'accent violet du projet (ajouté à la fin de la table des teintes). */
export const TONE_AIGEN = 9;
const TONE_MODEL = 8;
const TONE_PAPER = 7;
/** Teintes des bandes du relief : sombre, vert, ambre (`TONE_BANDS[comp][band]`). */
export const TONE_BANDS: readonly (readonly number[])[] = [
  [0, 6, 5],
  [0, 4, 9],
  [0, 6, 4],
];

const tOf = (f: SelFrame): number => f.time + POSTER;

/** Abscisses des étages (cellules, avant `kx`) : navigateur, tâches, agent, runtime, résultat. */
const XS = [-9.4, -4.0, 1.2, 6.4, 0.5] as const;
/** Rangée de la chaîne (au fond) et position du résultat (au premier plan), en cellules avant `kx`. */
const ROW_Z = -4.6;
const RESULT_Z = 3.8;

interface Ctx {
  b: SceneBuilder;
  m: Module;
  /** Rangée de la chaîne : les étages y sont posés à z = 0. */
  r: Module;
  q: Params;
  /** Abscisse de l'étage k. */
  x: (k: number) => number;
  /** Dessus du socle. */
  top: number;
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

/** Part de la structure encore montée pendant la sortie (la chaîne s'éteint avant le repli). */
const alive = (f: SelFrame): number => 1 - ramp(f.depart ?? 0, 0, 0.3);

const tk: Token = { slot: 0, stage: 0, scale: 1, glow: 0, entry: 1 };

/* ------------------------------------------------------------------ */
/* Socle et rail de transit                                             */
/* ------------------------------------------------------------------ */
function addBase({ b, m, r, q, x, top }: Ctx): void {
  const floor = top - 1;
  b.fixed('g', m, [0, floor + 0.5, 0], [q.w - 1.2, 1, q.zd], {});
  b.fixed('a', m, [0, floor + 1.05, q.zd / 2 - 0.35], [q.w - 3, 0.1, 0.3], {
    tone: 0,
  });
  // Rail de transit : une barre d'alu continue du navigateur au runtime.
  const x0 = x(0) + 2.6;
  const x3 = x(3) - 1.8;
  b.fixed('a', r, [(x0 + x3) / 2, top + 0.1, 0], [x3 - x0, 0.2, 1.1], {});
}

/* ------------------------------------------------------------------ */
/* 1 · Navigateur : la fenêtre d'où part la tâche                        */
/* ------------------------------------------------------------------ */
function addBrowser({ b, r: m, x, top }: Ctx): void {
  const x0 = x(0);
  b.fixed('g', m, [x0, top + 3.7, -2], [5.2, 7.2, 0.8], {});
  b.fixed('a', m, [x0, top + 7.45, -2], [5.6, 0.5, 1.1], {});
  b.fixed('a', m, [x0, top + 6.5, -1.5], [4.2, 0.3, 0.25], {});
  // Lignes de saisie ; le curseur d'accent clignote à la fin de la dernière.
  [3.4, 2.6, 3.8].forEach((len, i) =>
    b.fixed(
      'a',
      m,
      [x0 - 2.2 + len / 2, top + 5.4 - i * 0.9, -1.5],
      [len, 0.34, 0.25],
      {
        tone: TONE_PAPER,
      }
    )
  );
  b.cube(
    'o',
    m,
    (p, f) => {
      const blink = 0.5 + 0.5 * Math.sin(tOf(f) * 3.2);
      setBox(p, x0 - 2.2 + 3.8 + 0.5, top + 3.6, -1.5, 0.34, 0.6, 0.3);
      p.glow = (0.25 + 0.75 * blink) * alive(f);
    },
    { tone: TONE_AIGEN, glow: 0.4 }
  );
  // Pied de fenêtre : la sortie de la tâche.
  b.fixed('a', m, [x0 + 2.6, top + 0.9, -1.2], [1.2, 1.6, 1.8], {});
}

/* ------------------------------------------------------------------ */
/* 2 · API et tâches persistantes : registre au sol et file de quatre    */
/* ------------------------------------------------------------------ */
const slotX = (x1: number, s: number): number => x1 + 1.65 - s * 1.1;
function addJobs({ b, r: m, x, top }: Ctx): void {
  const x1 = x(1);
  b.fixed('g', m, [x1, top + 0.6, 0], [5.2, 1.2, 2.4], {});
  b.fixed('a', m, [x1, top + 1.25, 0], [4.8, 0.1, 1.5], {});
  // Cloisons de la file : cinq montants entre les quatre places.
  for (let i = 0; i <= QUEUE; i += 1)
    b.fixed('a', m, [x1 + 2.2 - i * 1.1, top + 1.7, 0], [0.12, 0.9, 1.5], {});
  // Témoin d'écriture du registre : s'allume quand une tâche y entre ou en sort.
  b.cube(
    'o',
    m,
    (p, f) => {
      const { u } = phaseOf(tOf(f));
      const enter = ramp(u, 0.12, 0.17) * (1 - ramp(u, 0.17, 0.24));
      const leave = ramp(u, 0.2, 0.24) * (1 - ramp(u, 0.3, 0.36));
      setBox(p, x1, top + 1.45, 1.5, 0.5, 0.3, 0.3);
      p.glow = (0.1 + 0.9 * Math.max(enter, leave)) * alive(f);
    },
    { tone: TONE_AIGEN, glow: 0.1 }
  );
}

/** Jetons de tâche : la file réelle ou le cycle de démonstration. */
function addTokens({ b, r: m, x, top }: Ctx): void {
  const x0 = x(0);
  const x1 = x(1);
  const x2 = x(2);
  const x3 = x(3);
  const y = top + 1.65;
  for (let t = 0; t < TOKENS; t += 1)
    b.cube(
      'o',
      m,
      (p: Pose, f: SelFrame) => {
        if (f.run && f.run.length > 0) {
          runToken(p, f, t, x1, x3, y);
          return;
        }
        const { c, u } = phaseOf(tOf(f));
        // Le jeton `t` porte la tâche j ≡ t (mod 5) de la fenêtre [c − 1, c + 3].
        const j = c - 1 + ((t - (c - 1) + 5 * 1000) % TOKENS);
        const d = j - c;
        tokenAt(d, u, tk);
        const emitX = x0 + 2.6;
        let px: number;
        let py = y;
        if (!Number.isNaN(tk.slot)) {
          const sx = slotX(x1, tk.slot);
          px = d === 3 && tk.entry < 1 ? lerp(emitX, sx, tk.entry) : sx;
          if (d === 3 && tk.entry < 1) py += 0.9 * Math.sin(Math.PI * tk.entry);
        } else {
          const fromQueue = slotX(x1, 0);
          if (tk.stage <= 1) px = lerp(fromQueue, x2, tk.stage);
          else px = lerp(x2, x3 - 1.2, Math.min(1, tk.stage - 1));
        }
        const s = 0.82 * tk.scale;
        setBox(p, px, py, 0, s, s, s);
        p.glow = tk.glow * alive(f);
      },
      { tone: TONE_AIGEN, glow: 0.12 }
    );
}

/** Mode piloté : la place de file `t` montre l'état de la tâche `t` du laboratoire. */
function runToken(
  p: Pose,
  f: SelFrame,
  t: number,
  x1: number,
  x3: number,
  y: number
): void {
  const run = f.run ?? [];
  const slot = t < QUEUE ? run[t] : undefined;
  if (!slot || slot.s < 0 || slot.s === 4) {
    setBox(p, slotX(x1, Math.min(t, QUEUE - 1)), y, 0, 0.0001, 0.0001, 0.0001);
    return;
  }
  // En cours : la tâche quitte la file pour le runtime ; terminée ou échouée : elle reste en place, teintée.
  const running = slot.s === 1;
  const px = running
    ? lerp(slotX(x1, t), x3 - 1.2, ramp(slot.p, 0, 0.3))
    : slotX(x1, t);
  const s = (running ? 0.9 : 0.78) * (slot.s === 2 ? 1 : 1);
  setBox(p, px, y, 0, s, s, s);
  p.tone = slot.s === 2 ? 6 : slot.s === 3 ? 5 : TONE_AIGEN;
  p.glow = (running ? 0.95 : slot.s === 0 ? 0.12 : 0.45) * alive(f);
}

/* ------------------------------------------------------------------ */
/* 3 · Agent local associé : une pince et le pont d'appariement          */
/* ------------------------------------------------------------------ */
function addAgent({ b, r: m, x, top }: Ctx): void {
  const x0 = x(0);
  const x2 = x(2);
  b.fixed('g', m, [x2, top + 2.2, -2.2], [2.8, 4.4, 1.6], {});
  b.fixed('a', m, [x2, top + 4.65, -2.2], [3.2, 0.4, 2.0], {});
  // Les deux demi-pinces se referment sur la tâche qui passe.
  for (const side of [-1, 1])
    b.cube(
      'a',
      m,
      (p, f) => {
        const { u } = phaseOf(tOf(f));
        const closed = ramp(u, 0.3, 0.35) * (1 - ramp(u, 0.45, 0.5));
        const gap = lerp(1.5, 0.62, closed);
        setBox(p, x2 + side * gap, top + 1.4, 0, 0.7, 1.8, 2.2);
      },
      {}
    );
  // Pont d'appariement navigateur–agent : une poutre haute et des impulsions qui la parcourent dans les deux sens.
  const y = top + 9.4;
  b.fixed('g', m, [x0, top + 8.6, -2], [0.8, 1.6, 0.8], {});
  b.fixed('g', m, [x2, top + 6.6, -2.2], [0.8, 3.2, 0.8], {});
  b.fixed('a', m, [(x0 + x2) / 2, y, -2], [x2 - x0 + 0.8, 0.34, 0.8], {});
  for (let k = 0; k < 3; k += 1)
    b.cube(
      'o',
      m,
      (p, f) => {
        const ph = (tOf(f) / 4 + k / 3) % 1;
        const there = ph < 0.5 ? ph * 2 : 2 - ph * 2;
        setBox(p, lerp(x0, x2, there), y + 0.45, -2, 0.42, 0.42, 0.42);
        p.glow = (0.3 + 0.5 * Math.sin(ph * Math.PI)) * alive(f);
      },
      { tone: TONE_AIGEN, glow: 0.3 }
    );
}

/* ------------------------------------------------------------------ */
/* 4 · Runtime et modèles tiers                                          */
/* ------------------------------------------------------------------ */
function addRuntime({ b, r: m, x, top }: Ctx): void {
  const x3 = x(3);
  // Modèles : des dalles lourdes derrière le runtime, d'une autre teinte (elles viennent d'ailleurs).
  for (let i = 0; i < 3; i += 1)
    b.fixed(
      'g',
      m,
      [x3 + 0.4, top + 0.6 + i * 1.2, -3.5],
      [5.2 - i * 0.5, 1.0, 2.4],
      {
        tone: TONE_MODEL,
      }
    );
  // Petit lanceur : un bloc modeste devant, à part.
  b.fixed('a', m, [x3 - 2.4, top + 0.7, 3], [1.6, 1.2, 1.6], {});
  b.fixed('o', m, [x3 - 2.4, top + 1.45, 3], [0.8, 0.3, 0.8], {
    tone: TONE_AIGEN,
    glow: 0.3,
  });
  // Runtimes en alternative : trois cassettes, une seule engagée (celle du cycle) ; elle avance et s'allume.
  for (let k = 0; k < 3; k += 1)
    b.cube(
      k === 0 ? 'a' : 'a',
      m,
      (p, f) => {
        const { c, u } = phaseOf(tOf(f));
        const chosen = k === c % 3 ? 1 : 0;
        const engage =
          chosen *
          ramp(u, WIN.toRuntime[0], WIN.toRuntime[1]) *
          (1 - ramp(u, 0.86, 0.94));
        setBox(
          p,
          x3 - 0.2 + (k - 1) * 0.0,
          top + 1.0 + k * 1.7,
          0.4 + engage * 1.1,
          3.4 - k * 0.2,
          1.4,
          3.0
        );
      },
      {}
    );
  // Veine du runtime engagé : un liseré d'accent qui s'allume pendant le calcul.
  for (let k = 0; k < 3; k += 1)
    b.cube(
      'o',
      m,
      (p, f) => {
        const { c, u } = phaseOf(tOf(f));
        const chosen = k === c % 3 ? 1 : 0;
        const engage =
          chosen *
          ramp(u, WIN.toRuntime[0], WIN.toRuntime[1]) *
          (1 - ramp(u, 0.86, 0.94));
        const pulse = 0.5 + 0.5 * Math.sin(tOf(f) * 6);
        const work =
          ramp(u, WIN.compute[0], WIN.compute[0] + 0.04) *
          (1 - ramp(u, WIN.compute[1], WIN.compute[1] + 0.06));
        setBox(
          p,
          x3 - 0.2,
          top + 1.0 + k * 1.7,
          0.4 + engage * 1.1 + 1.54,
          3.2 - k * 0.2,
          0.2,
          0.08
        );
        p.glow = chosen * (0.15 + engage * 0.35 + work * (0.4 + 0.45 * pulse));
      },
      { tone: TONE_AIGEN, glow: 0.05 }
    );
  // Sceau de manifeste signé : une arche au-dessus des runtimes ; trois repères s'allument un à un à la vérification.
  b.fixed('g', m, [x3 - 2.4, top + 3.4, 0.4], [0.7, 6.8, 0.7], {});
  b.fixed('g', m, [x3 + 2.0, top + 3.4, 0.4], [0.7, 6.8, 0.7], {});
  b.fixed('a', m, [x3 - 0.2, top + 7.0, 0.4], [5.1, 0.6, 0.9], {});
  for (let k = 0; k < 3; k += 1)
    b.cube(
      'o',
      m,
      (p, f) => {
        const { u } = phaseOf(tOf(f));
        const a = WIN.seal[0] + k * 0.035;
        const lit = ramp(u, a, a + 0.03) * (1 - ramp(u, 0.9, 0.97));
        setBox(p, x3 - 1.5 + k * 1.3, top + 7.55, 0.4, 0.55, 0.5, 0.55);
        p.glow = (0.12 + 0.88 * lit) * alive(f);
      },
      { tone: TONE_AIGEN, glow: 0.12 }
    );
}

/* ------------------------------------------------------------------ */
/* 5 · Résultat : la matière dispersée se range en relief                */
/* ------------------------------------------------------------------ */
function addResult({ b, m, q, x, top }: Ctx): void {
  const x3 = x(3);
  const x4 = x(4);
  const n = q.n;
  const p0 = q.pitch;
  // Socle du résultat et liseré d'accent à son pied.
  const z4 = RESULT_Z * q.kx;
  b.fixed('g', m, [x4, top + 0.3, z4], [n * p0 + 1.4, 0.6, n * p0 + 1.4], {});
  b.fixed(
    'o',
    m,
    [x4, top + 0.18, z4 + (n * p0 + 1.4) / 2 + 0.05],
    [n * p0 + 1.4, 0.18, 0.12],
    {
      tone: TONE_AIGEN,
      glow: 0.35,
    }
  );
  // Grille de la toile : des barres fines d'alu entre les pixels, visibles même quand le résultat n'est pas composé.
  const side = n * p0;
  for (let k = 0; k <= n; k += 1) {
    const off = (k - n / 2) * p0;
    b.fixed('a', m, [x4 + off, top + 0.68, z4], [0.07, 0.16, side], {});
    b.fixed('a', m, [x4, top + 0.68, z4 + off], [side, 0.16, 0.07], {});
  }
  const base = top + 0.6;
  for (let i = 0; i < n; i += 1)
    for (let j = 0; j < n; j += 1) {
      const fin = finishAt(i, j);
      const jitter = hash(i * 17.3 + j * 29.1);
      const fn = (p: Pose, f: SelFrame): void => {
        const { c, u } = phaseOf(tOf(f));
        let a: number;
        let fade = 1;
        let comp = c;
        if (f.run && f.run.length > 0) {
          a = runResult(f.run);
          comp = 0;
        } else {
          const r = resultAt(u);
          a = r.a;
          fade = r.fade;
        }
        const e = assembleOf(a, i, j, n);
        // Fin du cycle : le relief s'affaisse dans sa toile, en vague de gauche à droite (rien ne repart en vol).
        const wave = (i / Math.max(1, n - 1)) * 0.5;
        const sink = 1 - ramp(1 - fade, wave, wave + 0.5);
        // Sortie : le relief s'aplatit en plaque de vérification.
        const flat = ramp(f.depart ?? 0, 0, 0.4);
        const { h, band } = reliefAt(comp, i, j, n);
        const hh = h * (1 - 0.82 * flat);
        const gx = x4 + (i - (n - 1) / 2) * p0;
        const gz = z4 + (j - (n - 1) / 2) * p0;
        // Matière au départ : dans la cassette du runtime, d'où elle part en arc vers sa place.
        const sx = x3 - 0.2 + (hash(i * 5.1 + j * 2.3) - 0.5) * 2.6;
        const sy = top + 3.6 + hash(i * 1.7 + j * 9.9) * 2.4;
        const sz = ROW_Z * q.kx + 0.4 + (hash(i * 8.3 + j * 4.1) - 0.5) * 2;
        const arc = Math.sin(Math.PI * e) * (2.2 + jitter * 2.2);
        const grow = ramp(e, 0, 0.2);
        const height = Math.max(1e-4, lerp(0.5, hh, e) * grow * sink);
        const side =
          0.82 * p0 * (0.55 + 0.45 * e) * grow * (0.4 + 0.6 * sink) + 1e-4;
        setBox(
          p,
          lerp(sx, gx, e),
          lerp(sy, base + height / 2, e) + arc,
          lerp(sz, gz, e),
          side,
          height,
          side
        );
        p.tone = TONE_BANDS[comp % TONE_BANDS.length][band];
        p.glow = fin === 2 ? 0.1 + 0.55 * (1 - e) * grow + 0.12 * band : 0;
      };
      b.cube(fin === 0 ? 'g' : fin === 1 ? 'a' : 'o', m, fn, {
        tone: TONE_BANDS[0][0],
        glow: 0,
      });
    }
}

/* ------------------------------------------------------------------ */
/* Composition                                                           */
/* ------------------------------------------------------------------ */
function build(compact: boolean): SelectionScene {
  const q = paramsOf(compact);
  const b = new SceneBuilder();
  const m = root();
  const floor = -q.h / 2;
  const row = new Module(
    1,
    (_f, out) => {
      out.pz = ROW_Z * q.kx;
    },
    m
  );
  const ctx: Ctx = {
    b,
    m,
    r: row,
    q,
    x: (k) => XS[k] * q.kx,
    top: floor + 1,
  };
  addBase(ctx);
  addBrowser(ctx);
  addJobs(ctx);
  addAgent(ctx);
  addRuntime(ctx);
  addResult(ctx);
  addTokens(ctx);
  return {
    id: 'aigen',
    extent: { w: q.w, h: q.h },
    view: { yaw: -0.43, pitch: 0.45 },
    g: b.g,
    a: b.a,
    o: b.o,
    anchors: [[0, 0, 0]],
    order: b.order,
  };
}

const cache: Array<SelectionScene | undefined> = [];
/** Composition d'AIGen (large ou étroite), construite une fois : aucune graine ne la modifie. */
export function aigenScene(compact: boolean = false): SelectionScene {
  const k = compact ? 1 : 0;
  return (cache[k] ??= build(compact));
}

export { CYCLE };
