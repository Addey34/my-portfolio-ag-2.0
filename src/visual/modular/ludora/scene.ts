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
  C4_GAME,
  C4_ROWS,
  LO_PRESSES,
  LO_SIZE,
  LO_SOLVE,
  NIM_GAME,
  NIM_HEAPS,
  c4New,
  c4Play,
  loPress,
  loStart,
  nimNew,
  nimPlay,
  type Seat,
} from './rules';

/**
 * Ludora — « Salle des règles » (PORT-3D-LUDORA-001).
 *
 * Une couche partagée (trois strates) porte une table de jeu où deux sièges jouent une partie réelle et valide,
 * rejouée en boucle : Puissance 4, Nim ou Lights Out selon la graine de la visite. Au premier plan, six
 * modules isolés (« une page par jeu ») : celui du jeu en cours est monté sur la couche. Deux piédestaux portent le
 * marqueur de chaque siège ; il se lève quand c'est son tour. La partie est une fonction pure du temps : rejouable à
 * l'envers avec le défilement, figée sur la position de victoire en mouvement réduit.
 */
export const LUDORA_VARIANTS = 3;
export type LudoraVariant = 0 | 1 | 2;
export const LUDORA_GAMES = ['connect4', 'nim', 'lightsout'] as const;

/** Variante de la visite : la graine 0 garde la référence (Puissance 4) ; indépendante du choix des ouvrages de Solutions. */
export const ludoraVariant = (seed: number): LudoraVariant =>
  seed === 0 ? 0 : (Math.floor(hash(seed * 0.37 + 4.1) * 3) as LudoraVariant);

/** Tons : bleu de Ludora (projet 2) pour le siège 0, orange de Solutions (ton 0) pour le siège 1. */
const TONE: readonly [number, number] = [2, 0];

/* ------------------------------------------------------------------ */
/* Horloge d'une partie                                                  */
/* ------------------------------------------------------------------ */
const STEP = 1.25;
const OFFSET = 0.3;
const HOLD = 3.6;
const RESET = 1.6;
/** Pose d'affiche (instant 0, mouvement réduit) : Nim et Lights Out sont montrés en cours de partie, jamais vidés. */
const NIM_POSTER = OFFSET + 4 * STEP + 0.2;
const LO_POSTER = OFFSET + 3 * STEP + 0.9;

interface Clock {
  /** Temps dans le cycle (secondes). */
  p: number;
  /** Fin des coups. */
  end: number;
  /** Effacement de la partie, de 0 à 1. */
  reset: number;
}
function clock(moves: number, time: number, poster = -1): Clock {
  const end = OFFSET + moves * STEP;
  const cycle = end + HOLD + RESET;
  // À t = 0 (mouvement réduit), la partie est tenue sur sa position de victoire.
  const start = poster < 0 ? end + 1 : poster;
  const p = (((time + start) % cycle) + cycle) % cycle;
  return { p, end, reset: Math.min(1, Math.max(0, (p - end - HOLD) / RESET)) };
}
const startOf = (i: number): number => OFFSET + i * STEP;
/** Siège dont c'est le tour (ou vainqueur une fois la partie finie) ; −1 pendant l'effacement. */
function turnAt(c: Clock, winner: Seat): number {
  if (c.reset > 0) return -1;
  if (c.p >= c.end) return winner;
  return Math.max(0, Math.floor((c.p - OFFSET) / STEP)) % 2;
}

/** Module racine : le départ replie la composition entière vers son centre. */
function root(centre: readonly [number, number, number]): Module {
  return new Module(0, (f, out) => {
    const s = Math.max(0, 1 - ramp(f.depart ?? 0, 0, 1));
    out.s = s;
    out.px = centre[0] * (1 - s);
    out.py = centre[1] * (1 - s);
    out.pz = centre[2] * (1 - s);
  });
}

interface Ctx {
  b: SceneBuilder;
  m: Module;
  /** Hauteur du dessus de la couche partagée. */
  top: number;
  floor: number;
}

/* ------------------------------------------------------------------ */
/* Couche partagée, sièges, modules isolés                                */
/* ------------------------------------------------------------------ */
function addBase({ b, m, floor }: Ctx, w: number): void {
  b.fixed('g', m, [0, floor + 0.35, 0], [w, 0.7, 17], {});
  b.fixed('a', m, [0, floor + 0.98, 0], [w - 3, 0.56, 15], {});
  b.fixed('g', m, [0, floor + 1.5, 0], [w - 6, 0.48, 13], {});
}

function addSeats(
  { b, m, top }: Ctx,
  x: number,
  turn: (f: SelFrame) => number,
  solo: boolean
): void {
  for (const seat of [0, 1] as const) {
    const sx = seat === 0 ? -x : x;
    b.fixed('g', m, [sx, top + 0.25, 0], [2.8, 0.5, 2.8], {});
    b.fixed('a', m, [sx, top + 1.5, 0], [1.5, 2.0, 1.5], {});
    b.fixed('g', m, [sx, top + 2.65, 0], [2.5, 0.3, 2.5], {});
    // Marqueur du siège : il se lève et s'éclaire à son tour (Lights Out se joue seul : le second siège reste au repos).
    b.cube(
      'o',
      m,
      (p, f) => {
        const on = turn(f) === seat ? 1 : 0;
        const live = solo && seat === 1 ? 0 : on;
        setBox(p, sx, top + 3.45 + live * 0.8, 0, 0.9, 0.9, 0.9);
        p.glow = 0.12 + 0.88 * live;
      },
      { tone: TONE[seat], glow: 0.1 }
    );
  }
}

/** Six modules isolés au premier plan ; celui du jeu joué est monté sur la couche partagée. */
function addShelf({ b, m, top }: Ctx, active: number): void {
  const heights = [3.4, 2.6, 4.0, 3.0, 3.6, 2.4];
  heights.forEach((h, i) => {
    const x = (i - 2.5) * 2.2;
    const lift = i === active ? 0.9 : 0;
    b.fixed('g', m, [x, top + h / 2 + lift, 7.2], [1.6, h, 0.9], {});
    b.fixed('a', m, [x, top + h + 0.15 + lift, 7.2], [1.6, 0.3, 0.9], {});
    b.fixed('a', m, [x, top + 0.9 + lift, 7.72], [0.9, 0.5, 0.12], {});
  });
  const x = (active - 2.5) * 2.2;
  b.cube(
    'o',
    m,
    (p, f) => {
      setBox(
        p,
        x,
        top + heights[active] + 1.35 + Math.sin(f.time * 2) * 0.05,
        7.2,
        0.7,
        0.7,
        0.7
      );
    },
    { tone: TONE[0], glow: 0.8 }
  );
}

/* ------------------------------------------------------------------ */
/* Puissance 4                                                          */
/* ------------------------------------------------------------------ */
const C4_PITCH = 1.5;
const C4 = (() => {
  let s = c4New();
  const moves = C4_GAME.map((col) => {
    const row = s.columns[col].length;
    const seat = s.current;
    s = c4Play(s, col);
    return { col, row, seat };
  });
  return { moves, winner: s.winner ?? 0, line: s.line };
})();

function addConnect4(ctx: Ctx): void {
  const { b, m, top } = ctx;
  const y0 = top;
  const xb = (k: number): number => (k - 3.5) * C4_PITCH;
  const xc = (c: number): number => (c - 3) * C4_PITCH;
  const yc = (r: number): number => y0 + 0.4 + (r + 0.5) * C4_PITCH;
  const n = C4.moves.length;
  // Colonne en train de recevoir un jeton à cet instant (−1 si aucune).
  const falling = (f: SelFrame): number => {
    const c = clock(n, f.time);
    if (c.reset > 0 || c.p >= c.end) return -1;
    const i = Math.floor((c.p - OFFSET) / STEP);
    return i >= 0 && i < n && c.p - startOf(i) < 1.1 ? C4.moves[i].col : -1;
  };
  b.fixed('a', m, [0, y0 + 0.2, 0], [xb(7) - xb(0) + 0.9, 0.4, 1.8], {});
  // Cadre : deux montants et une traverse en aluminium ; derrière, des filets de graphite qui dessinent les cases
  // (colonnes et rangées) sans les boucher : les jetons passent entre les filets, devant et derrière.
  const wFull = xb(7) - xb(0);
  const hFull = C4_ROWS * C4_PITCH;
  for (const k of [0, 7]) {
    b.fixed(
      'a',
      m,
      [xb(k), y0 + 0.4 + hFull / 2, 0.55],
      [0.4, hFull + 0.4, 0.4],
      {}
    );
    b.fixed(
      'a',
      m,
      [xb(k), y0 + 0.4 + hFull / 2, -0.55],
      [0.4, hFull + 0.4, 0.4],
      {}
    );
  }
  b.fixed('a', m, [0, y0 + 0.4 + hFull + 0.1, 0], [wFull + 0.4, 0.4, 1.5], {});
  for (let k = 1; k < 7; k += 1)
    b.fixed(
      'g',
      m,
      [xb(k), y0 + 0.4 + hFull / 2, -0.62],
      [0.22, hFull, 0.22],
      {}
    );
  for (let j = 1; j < C4_ROWS; j += 1)
    b.fixed(
      'g',
      m,
      [0, y0 + 0.4 + j * C4_PITCH, -0.62],
      [wFull, 0.22, 0.22],
      {}
    );
  // Colonne active : sa lumière passe par deux cubes-guides au-dessus de la grille.
  for (let c = 0; c < 7; c += 1)
    b.cube(
      'a',
      m,
      (p, f) => {
        const on = falling(f) === c ? 1 : 0;
        setBox(
          p,
          xc(c),
          y0 + 0.4 + (C4_ROWS + 0.9) * C4_PITCH,
          0,
          0.5,
          0.2 + 0.5 * on,
          0.5
        );
        p.glow = 0.6 * on;
      },
      {}
    );
  // Jetons : le i-ème coup tombe dans sa colonne, de la hauteur du guide jusqu'à sa case.
  C4.moves.forEach((mv, i) => {
    const win = C4.line.some(([c, r]) => c === mv.col && r === mv.row);
    b.cube(
      'o',
      m,
      (p, f) => {
        const c = clock(n, f.time);
        const q = Math.min(1, Math.max(0, (c.p - startOf(i)) / 0.75));
        const fade = 1 - ramp(c.reset, (i / n) * 0.55, (i / n) * 0.55 + 0.45);
        const vis = c.p >= startOf(i) ? 1 : 0;
        const from = yc(C4_ROWS) + 0.4;
        const y = lerp(from, yc(mv.row), q * q);
        const k = vis * fade;
        const pulse =
          win && c.p >= c.end ? 0.55 + 0.45 * Math.sin(f.time * 5) : 0;
        setBox(p, xc(mv.col), y, 0, 1.18 * k, 1.18 * k, 0.72 * k);
        p.glow = 0.15 + 0.5 * pulse;
      },
      { tone: TONE[mv.seat], glow: 0.15 }
    );
  });
}

/* ------------------------------------------------------------------ */
/* Nim                                                                  */
/* ------------------------------------------------------------------ */
const NIM = (() => {
  let s = nimNew();
  const heaps = NIM_HEAPS.slice();
  // Pour chaque objet : le coup qui le retire et sa place dans la réserve du joueur.
  const taken: Array<{ move: number; seat: Seat; slot: number } | null>[] =
    heaps.map((h) => new Array(h).fill(null));
  const count: [number, number] = [0, 0];
  NIM_GAME.forEach((mv, i) => {
    const seat = s.current;
    const rem = s.heaps[mv.heap];
    for (let k = 0; k < mv.count; k += 1) {
      taken[mv.heap][rem - 1 - k] = { move: i, seat, slot: count[seat] };
      count[seat] += 1;
    }
    s = nimPlay(s, mv);
  });
  return { taken, winner: s.winner ?? 0 };
})();

function addNim(ctx: Ctx, seatX: number): void {
  const { b, m, top } = ctx;
  const n = NIM_GAME.length;
  const hx = (h: number): number => (h - 1.5) * 2.5;
  NIM_HEAPS.forEach((count, h) => {
    b.fixed('a', m, [hx(h), top + 0.2, 0], [2.0, 0.4, 2.0], {});
    for (let k = 0; k < count; k += 1) {
      const t = NIM.taken[h][k];
      const home: [number, number, number] = [
        hx(h),
        top + 0.4 + 0.8 + k * 1.62,
        0,
      ];
      // Pose de l'objet : sur son tas, puis en vol vers la réserve du joueur qui l'a pris.
      const pose = (p: Pose, f: SelFrame, landed: boolean): void => {
        const c = clock(n, f.time, NIM_POSTER);
        const fade = 1 - ramp(c.reset, (k / 7) * 0.5, (k / 7) * 0.5 + 0.5);
        if (!t) {
          if (landed) setBox(p, ...home, 0, 0, 0);
          else setBox(p, ...home, 1.5 * fade, 1.5 * fade, 1.5 * fade);
          p.glow = 0;
          return;
        }
        const q = Math.min(1, Math.max(0, (c.p - startOf(t.move)) / 1.0));
        const gone = c.p >= startOf(t.move);
        const sx = (t.seat === 0 ? -1 : 1) * seatX;
        const layer = Math.floor(t.slot / 4);
        const idx = t.slot % 4;
        const dest: [number, number, number] = [
          sx + ((idx % 2) - 0.5) * 1.05,
          top + 3.1 + 0.5 + layer * 1.05,
          (Math.floor(idx / 2) - 0.5) * 1.05,
        ];
        const e = q * q * (3 - 2 * q);
        const back =
          1 - ramp(c.reset, (t.slot / 8) * 0.5, (t.slot / 8) * 0.5 + 0.5);
        const lift = Math.sin(Math.PI * q) * 2.6;
        const mix = gone ? e : 0;
        const x = lerp(home[0], dest[0], mix);
        const y = lerp(home[1], dest[1], mix) + lift;
        const z = lerp(home[2], dest[2], mix);
        if (landed) {
          // La réserve : un cube de la couleur du joueur, qui prend la place de l'objet en vol à son arrivée.
          const size = gone ? 0.95 * ramp(q, 0.75, 1) * back : 0;
          setBox(p, dest[0], dest[1], dest[2], size, size, size);
          p.glow = 0.3;
          return;
        }
        const size = gone
          ? lerp(1.5, 0.95, e) * (1 - ramp(q, 0.75, 1)) * back
          : 1.5 * fade;
        setBox(p, x, y, z, size, size, size);
        p.glow = gone ? 0.3 * Math.sin(Math.PI * Math.min(1, q * 1.5)) : 0;
      };
      b.cube('a', m, (p, f) => pose(p, f, false), {});
      if (t)
        b.cube('o', m, (p, f) => pose(p, f, true), {
          tone: TONE[t.seat],
          glow: 0.3,
        });
    }
  });
}

/* ------------------------------------------------------------------ */
/* Lights Out                                                           */
/* ------------------------------------------------------------------ */
const LO = (() => {
  const states: boolean[][] = [loStart()];
  for (const [x, y] of LO_SOLVE)
    states.push(loPress(states[states.length - 1], x, y));
  return { states };
})();

function addLights(ctx: Ctx): void {
  const { b, m, top } = ctx;
  const n = LO_SOLVE.length;
  const pitch = 1.95;
  const cx = (x: number): number => (x - 2) * pitch;
  const cy = (y: number): number => top + 0.5 + (y + 0.5) * pitch;
  b.fixed('a', m, [0, top + 0.2, 0], [LO_SIZE * pitch + 1, 0.4, 1.8], {});
  // Cases : un socle sombre et une pastille qui s'allume, s'éteint avec ses voisines à chaque appui.
  for (let y = 0; y < LO_SIZE; y += 1)
    for (let x = 0; x < LO_SIZE; x += 1) {
      const idx = y * LO_SIZE + x;
      b.fixed('g', m, [cx(x), cy(y), -0.2], [1.7, 1.7, 0.7], {});
      b.cube(
        'o',
        m,
        (p, f) => {
          const c = clock(n, f.time, LO_POSTER);
          const done =
            c.reset > 0
              ? 0
              : Math.min(n, Math.max(0, Math.floor((c.p - OFFSET) / STEP) + 1));
          const prev = Math.max(0, done - 1);
          const u =
            done === 0
              ? 1
              : Math.min(1, Math.max(0, (c.p - startOf(done - 1)) / 0.4));
          const a = LO.states[done][idx] ? 1 : 0;
          const bb = LO.states[prev][idx] ? 1 : 0;
          // Effacement : le jeu revient à la grille brouillée de départ.
          const v0 = lerp(bb, a, u * u * (3 - 2 * u));
          const v =
            c.reset > 0
              ? lerp(
                  LO.states[n][idx] ? 1 : 0,
                  LO.states[0][idx] ? 1 : 0,
                  c.reset
                )
              : v0;
          // Grille résolue (toutes éteintes) : une vague bleue discrète parcourt les pastilles pendant la tenue,
          // sans rallumer de case — l'état affiché reste « résolu ».
          const solved = c.reset === 0 && c.p >= c.end ? 1 : 0;
          const wave = solved
            ? 0.5 + 0.5 * Math.sin(f.time * 3 - (x + y) * 0.9)
            : 0;
          const size = Math.max(1.45 * v, 0.62 * wave * solved);
          setBox(
            p,
            cx(x),
            cy(y),
            0.45 + 0.35 * Math.max(v, 0.5 * wave),
            size,
            size,
            0.55 * Math.max(v, 0.6 * wave)
          );
          p.tone = solved ? TONE[0] : 0;
          p.glow = 0.2 + 0.7 * v + 0.5 * wave;
        },
        { tone: 0, glow: 0.3 }
      );
    }
  // Doigt : un cube bleu survole la case du prochain appui (le joueur 0).
  b.cube(
    'o',
    m,
    (p, f) => {
      const c = clock(n, f.time, LO_POSTER);
      const k = Math.min(n - 1, Math.max(0, Math.floor((c.p - OFFSET) / STEP)));
      const [px, py] = LO_SOLVE[k];
      const [qx, qy] = LO_SOLVE[Math.max(0, k - 1)];
      const u = ramp(c.p - startOf(k), -0.45, 0.2);
      const x = lerp(cx(qx), cx(px), k === 0 ? 1 : u);
      const y = lerp(cy(qy), cy(py), k === 0 ? 1 : u);
      const hop =
        Math.sin(
          Math.PI * Math.min(1, Math.max(0, (c.p - startOf(k) + 0.45) / 0.65))
        ) * 0.7;
      const gone = c.p >= c.end || c.reset > 0 ? 0 : 1;
      setBox(p, x, y, 1.45 + hop, 0.7 * gone, 0.7 * gone, 0.7 * gone);
    },
    { tone: TONE[0], glow: 0.9 }
  );
  void LO_PRESSES;
}

/* ------------------------------------------------------------------ */
/* Assemblage                                                           */
/* ------------------------------------------------------------------ */
function build(compact: boolean, variant: LudoraVariant): SelectionScene {
  const W = compact ? 25 : 28;
  const H = compact ? 22 : 21;
  const floor = -H / 2;
  const top = floor + 1.75;
  const centre: [number, number, number] = [0, top + 4.6, 0];
  const m = root(centre);
  const b = new SceneBuilder();
  const ctx: Ctx = { b, m, top, floor };
  const moves = [C4_GAME.length, NIM_GAME.length, LO_SOLVE.length][variant];
  const winner = [C4.winner, NIM.winner, 0][variant] as Seat;
  const poster = [-1, NIM_POSTER, LO_POSTER][variant];
  const turn = (f: SelFrame): number =>
    turnAt(clock(moves, f.time, poster), winner);
  const seatX = compact ? 8 : 8.4;
  addBase(ctx, W - 4);
  addSeats(ctx, seatX, turn, variant === 2);
  addShelf(ctx, [1, 3, 4][variant]);
  if (variant === 0) addConnect4(ctx);
  else if (variant === 1) addNim(ctx, seatX);
  else addLights(ctx);
  return {
    id: `ludora-${LUDORA_GAMES[variant]}`,
    extent: { w: W, h: H },
    view: { yaw: compact ? 0.2 : 0.3, pitch: compact ? 0.34 : 0.38 },
    g: b.g,
    a: b.a,
    o: b.o,
    anchors: [centre],
  };
}

const cache = new Map<string, SelectionScene>();

export function ludoraScene(
  compact: boolean = false,
  variant: LudoraVariant = 0
): SelectionScene {
  const key = `${compact ? 1 : 0}:${variant}`;
  let scene = cache.get(key);
  if (!scene) {
    scene = build(compact, variant);
    cache.set(key, scene);
  }
  return scene;
}
