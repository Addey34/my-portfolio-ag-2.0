import { it } from 'vitest';
import { planGesture } from '../plan';
import { floorOf } from '../prestation';
import * as scenes0 from '../scenes';
import * as ouvrages from '../ouvrages';
import { cellCount } from '../ring';
import type { SceneSpec } from '../compose';

// Alvéoles faisables d'un geste, les gestes antérieurs étant supposés pris dans PRE ("geste:alvéole,...").
// DIAG=1 SCENE=WEB_RICH G=4 PRE="0:15,1:13,2:16,3:12" ATT=20 npx vitest run <ce fichier> --silent=false --reporter=verbose
it.skipIf(!process.env.DIAG)('faisables', () => {
  const all = { ...scenes0, ...ouvrages } as unknown as Record<
    string,
    SceneSpec
  >;
  const base = all[process.env.SCENE ?? 'WEB'];
  const g = Number(process.env.G ?? 0);
  const pre = new Map<number, number>();
  for (const e of (process.env.PRE ?? '').split(',').filter(Boolean)) {
    const [a, b] = e.split(':').map(Number);
    pre.set(a, b);
  }
  const used = new Set([...pre.values()]);
  const ok: number[] = [];
  const failures: string[] = [];
  for (let slot = 0; slot < cellCount(base.magazine); slot += 1) {
    if (used.has(slot) && !(pre.get(g) === slot)) continue;
    const pieces = base.pieces.map((p, i) => ({
      ...p,
      slot: i === g ? slot : (pre.get(i) ?? p.slot),
    }));
    const scene = { ...base, pieces };
    const r = planGesture(scene, g, {
      attempts: Number(process.env.ATT ?? 20),
      floor: floorOf(scene),
    });
    if (r.plan) ok.push(slot);
    else if (r.best) {
      const c = new Map<string, number>();
      for (const h of r.best.q.hits)
        c.set(`${h.a}×${h.b}`, Math.max(c.get(`${h.a}×${h.b}`) ?? 0, h.depth));
      const top = [...c.entries()].sort((x, y) => y[1] - x[1])[0];
      failures.push(
        `${slot}:${top ? top[0] + ' ' + top[1].toFixed(2) : 'aucun'}`
      );
    }
  }
  console.log(
    `FAIS ${process.env.SCENE} g${g} faisables [${ok.join(',')}] ; échecs ${failures.join(' | ')}`
  );
});
