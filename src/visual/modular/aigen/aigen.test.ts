import { describe, expect, it } from 'vitest';
import { newXf } from '../solutions/xf';
import type { SelFrame } from '../selection';
import {
  COMPOSITIONS,
  CYCLE,
  POSTER,
  QUEUE,
  RUN_STATES,
  TOKENS,
  assembleOf,
  finishAt,
  phaseOf,
  reliefAt,
  resultAt,
  runResult,
  tokenAt,
  type RunSlot,
  type Token,
} from './model';
import { aigenScene, paramsOf } from './scene';

const frame = (time: number, extra: Partial<SelFrame> = {}): SelFrame => ({
  time,
  focus: [0, 0, 0],
  compact: false,
  leave: 0,
  depart: 0,
  ...extra,
});

describe('AIGen — phases du cycle', () => {
  it('découpe le temps en cycles entiers sans trou', () => {
    expect(phaseOf(0)).toEqual({ c: 0, u: 0 });
    expect(phaseOf(CYCLE)).toEqual({ c: 1, u: 0 });
    const p = phaseOf(CYCLE * 2.25);
    expect(p.c).toBe(2);
    expect(p.u).toBeCloseTo(0.25, 12);
    expect(phaseOf(-3)).toEqual({ c: 0, u: 0 });
  });

  it('montre au repos un résultat entièrement composé, sans dispersion', () => {
    const { u } = phaseOf(POSTER);
    const r = resultAt(u);
    expect(r.a).toBe(1);
    expect(r.fade).toBe(1);
  });

  it('commence chaque cycle sans résultat et le termine dispersé : les cycles s’enchaînent sans saut', () => {
    expect(resultAt(0).a).toBe(0);
    expect(resultAt(0).a * resultAt(0).fade).toBe(0);
    // Juste avant la fin, le résultat est dispersé ; juste après, le cycle suivant repart de rien.
    expect(resultAt(0.9999).fade).toBeLessThan(0.001);
  });
});

describe('AIGen — file FIFO de quatre places', () => {
  const tk: Token = { slot: 0, stage: 0, scale: 1, glow: 0, entry: 1 };
  it('ne place jamais deux tâches sur la même place ni hors de la file', () => {
    for (let k = 0; k < 400; k += 1) {
      const u = k / 400;
      const taken: number[] = [];
      for (let d = 1; d <= 3; d += 1) {
        tokenAt(d, u, tk);
        if (d === 3 && tk.entry < 1) continue;
        expect(tk.slot).toBeGreaterThanOrEqual(-1e-9);
        expect(tk.slot).toBeLessThanOrEqual(QUEUE - 1 + 1e-9);
        taken.push(tk.slot);
      }
      // Les places occupées restent distinctes d'au moins une demi-place (pas de chevauchement).
      taken.sort((a, b) => a - b);
      for (let i = 1; i < taken.length; i += 1)
        expect(taken[i] - taken[i - 1]).toBeGreaterThan(0.5);
    }
  });

  it('fait avancer la file d’une place par cycle : la tâche d’attente 1 devient la tête', () => {
    tokenAt(1, 0, tk);
    expect(tk.slot).toBe(1);
    tokenAt(1, 0.999, tk);
    expect(tk.slot).toBeCloseTo(0, 6);
    // La tâche de rang d au cycle c est celle de rang d − 1 au cycle c + 1 : même place à la jonction.
    for (let d = 1; d <= 3; d += 1) {
      tokenAt(d, 0.9999, tk);
      const end = tk.slot;
      tokenAt(d - 1, 0, tk);
      expect(tk.slot).toBeCloseTo(end, 3);
    }
  });

  it('traite la tête dans l’ordre : file, agent, runtime, puis consommée', () => {
    tokenAt(0, 0.1, tk);
    expect(tk.slot).toBe(0);
    tokenAt(0, 0.4, tk);
    expect(Number.isNaN(tk.slot)).toBe(true);
    expect(tk.stage).toBeCloseTo(1, 6);
    tokenAt(0, 0.7, tk);
    expect(tk.scale).toBe(0);
  });

  it('garde cinq jetons pour quatre places', () => {
    expect(TOKENS).toBe(QUEUE + 1);
  });
});

describe('AIGen — résultat procédural', () => {
  it('est déterministe et borné pour chaque composition', () => {
    for (let comp = 0; comp < COMPOSITIONS; comp += 1)
      for (let i = 0; i < 9; i += 1)
        for (let j = 0; j < 9; j += 1) {
          const a = reliefAt(comp, i, j, 9);
          expect(reliefAt(comp, i, j, 9)).toEqual(a);
          expect(a.h).toBeGreaterThan(0.3);
          expect(a.h).toBeLessThan(7);
          expect([0, 1, 2]).toContain(a.band);
        }
  });

  it('a trois compositions réellement différentes', () => {
    const heights = [0, 1, 2].map((c) =>
      Array.from(
        { length: 81 },
        (_, k) => reliefAt(c, k % 9, Math.floor(k / 9), 9).h
      )
    );
    for (const [a, b] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ]) {
      const diff = heights[a].reduce(
        (sum, h, k) => sum + Math.abs(h - heights[b][k]),
        0
      );
      expect(diff).toBeGreaterThan(10);
    }
  });

  it('répartit les finitions en lignes de balayage régulières', () => {
    expect([0, 1, 2, 3, 4, 5].map((j) => finishAt(3, j))).toEqual([
      0, 1, 2, 0, 1, 2,
    ]);
  });

  it('assemble en vague : rien à 0, tout à 1, monotone', () => {
    for (let i = 0; i < 9; i += 1) {
      expect(assembleOf(0, i, 4, 9)).toBe(0);
      expect(assembleOf(1, i, 4, 9)).toBe(1);
      let previous = 0;
      for (let k = 0; k <= 20; k += 1) {
        const e = assembleOf(k / 20, i, 4, 9);
        expect(e).toBeGreaterThanOrEqual(previous - 1e-12);
        previous = e;
      }
    }
  });
});

describe('AIGen — mode piloté par le laboratoire', () => {
  const slot = (state: string, p: number): RunSlot => ({
    s: RUN_STATES[state],
    p,
  });
  it('suit la progression de la tâche en cours', () => {
    expect(runResult([slot('running', 0.4), slot('queued', 0)])).toBe(0.4);
  });
  it('est complet après une réussite, vide après un échec ou une annulation', () => {
    expect(runResult([slot('succeeded', 1)])).toBe(1);
    expect(runResult([slot('succeeded', 1), slot('failed', 0.5)])).toBe(0);
    expect(runResult([slot('cancelled', 0)])).toBe(0);
    expect(runResult([])).toBe(0);
  });
  it('borne la progression entre 0 et 1', () => {
    expect(runResult([slot('running', 1.7)])).toBe(1);
    expect(runResult([slot('running', -2)])).toBe(0);
  });
});

/** Pose de chaque cube d'une scène à un cadre donné. */
function poses(compact: boolean, f: SelFrame): number[][] {
  const scene = aigenScene(compact);
  const xf = newXf();
  const out: number[][] = [];
  for (const list of [scene.g, scene.a, scene.o])
    for (const place of list) {
      place(f, xf);
      out.push([xf.x, xf.y, xf.z, xf.sx, xf.sy, xf.sz, xf.tone, xf.glow]);
    }
  return out;
}

describe('AIGen — scène', () => {
  it('est une fonction pure du cadre : même cadre, mêmes poses, dans n’importe quel ordre', () => {
    const times = [0, 3.3, 7.9, 12.4, 21.1, 40.6];
    const forward = times.map((t) => poses(false, frame(t)));
    const backward = [...times].reverse().map((t) => poses(false, frame(t)));
    expect(backward.reverse()).toEqual(forward);
  });

  for (const compact of [false, true])
    it(`ne saute pas d’une image à l’autre sur trois cycles${compact ? ' (cadre étroit)' : ''}`, () => {
      const dt = 0.05;
      let previous = poses(compact, frame(0));
      let worst = 0;
      for (let t = dt; t < CYCLE * 3; t += dt) {
        const now = poses(compact, frame(t));
        for (let i = 0; i < now.length; i += 1) {
          const a = previous[i];
          const b = now[i];
          const visible = (p: number[]): boolean =>
            Math.max(p[3], p[4], p[5]) > 0.05;
          // Un cube absent qui naît ou meurt ne « saute » pas : il est de taille nulle à l'apparition.
          if (!visible(a) && !visible(b)) continue;
          const jump = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
          if (visible(a) && visible(b)) worst = Math.max(worst, jump);
        }
        previous = now;
      }
      // Vitesse maximale : un cube du relief parcourt une quinzaine de cellules en quelques secondes.
      expect(worst).toBeLessThan(0.75);
    });

  it('tient dans son emprise (largeur, hauteur) à tout instant du cycle', () => {
    for (const compact of [false, true]) {
      const q = paramsOf(compact);
      for (let t = 0; t < CYCLE * 2; t += 1.1)
        for (const p of poses(compact, frame(t, { compact }))) {
          if (Math.max(p[3], p[4], p[5]) < 0.02) continue;
          expect(Math.abs(p[0]) + p[3] / 2).toBeLessThanOrEqual(q.w / 2 + 1e-6);
          expect(p[1] + p[4] / 2).toBeLessThanOrEqual(q.h / 2 + 1e-6);
          expect(p[1] - p[4] / 2).toBeGreaterThanOrEqual(-q.h / 2 - 1e-6);
        }
    }
  });

  it('se replie entièrement à la fin de la sortie (depart = 1) et reste entière à son début', () => {
    for (const p of poses(false, frame(5, { depart: 1 })))
      expect(Math.max(p[3], p[4], p[5])).toBeLessThan(1e-6);
    const whole = poses(false, frame(5, { depart: 0 }));
    const early = poses(false, frame(5, { depart: 0.05 }));
    // Au tout début de la sortie la structure est encore là ; seul le relief commence à s'aplatir.
    const visible = (set: number[][]): number =>
      set.filter((p) => Math.max(p[3], p[4], p[5]) > 0.05).length;
    expect(visible(early)).toBe(visible(whole));
  });

  it('aplatit le relief pendant la sortie sans le déplacer', () => {
    const rest = poses(false, frame(0));
    const flat = poses(false, frame(0, { depart: 0.4 }));
    const total = (set: number[][]): number =>
      set.reduce((sum, p) => sum + p[4], 0);
    expect(total(flat)).toBeLessThan(total(rest) * 0.95);
  });

  it('montre au repos (temps nul) un résultat composé et une file de trois tâches', () => {
    const rest = poses(false, frame(0));
    // Les cinq derniers cubes sont les jetons : trois tâches attendent, la quatrième est consommée, une est en réserve.
    const tokens = rest.slice(-TOKENS);
    const shown = tokens.filter((p) => Math.max(p[3], p[4], p[5]) > 0.05);
    expect(shown).toHaveLength(QUEUE - 1);
    // Le relief est monté : plusieurs colonnes dépassent deux cellules et demie.
    expect(rest.filter((p) => p[4] > 2.4).length).toBeGreaterThan(5);
  });

  it('suit les états du laboratoire : la tâche en cours quitte la file, la réussie reste teintée', () => {
    const idle = poses(false, frame(0, { run: [{ s: 0, p: 0 }] }));
    const running = poses(
      false,
      frame(0, {
        run: [
          { s: 1, p: 0.6 },
          { s: 0, p: 0 },
        ],
      })
    );
    expect(running).not.toEqual(idle);
    const done = poses(false, frame(0, { run: [{ s: 2, p: 1 }] }));
    const failed = poses(false, frame(0, { run: [{ s: 3, p: 0.5 }] }));
    expect(done).not.toEqual(failed);
  });

  it('a la même quantité de pièces à chaque appel (scène construite une fois)', () => {
    expect(aigenScene(false)).toBe(aigenScene(false));
    expect(aigenScene(true)).toBe(aigenScene(true));
    const scene = aigenScene(false);
    expect(scene.g.length + scene.a.length + scene.o.length).toBeGreaterThan(
      150
    );
    expect(scene.anchors).toHaveLength(1);
  });
});
