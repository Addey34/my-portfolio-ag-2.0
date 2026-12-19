import { it } from 'vitest';
import { planGesture } from '../plan';
import { Gesture, newState } from '../geste';
import { cellCenter } from '../ring';
import { contextOf, hits, movingAt } from '../contexte';
import { newPose } from '../arm';
import { floorOf } from '../prestation';
import * as scenes0 from '../scenes';
import * as ouvrages from '../ouvrages';
import type { SceneSpec } from '../compose';

// Pourquoi un geste n'a pas de plan : DIAG=1 SCENE=EXPERIENCE G=0 SLOT=15 ATT=20 npx vitest run <ce fichier> --silent=false
it.skipIf(!process.env.DIAG)('blocage', () => {
  const all = { ...scenes0, ...ouvrages } as unknown as Record<
    string,
    SceneSpec
  >;
  const base = all[process.env.SCENE ?? 'WEB'];
  const g = Number(process.env.G ?? 0);
  const pre = (process.env.PRE ?? '')
    .split(',')
    .filter(Boolean)
    .map((e) => e.split(':').map(Number));
  const pieces = base.pieces.map((p, i) => ({
    ...p,
    slot: pre.find((e) => e[0] === i)?.[1] ?? p.slot,
  }));
  pieces[g] = {
    ...pieces[g],
    slot: Number(process.env.SLOT ?? pieces[g].slot),
  };
  const scene = { ...base, pieces };
  const r = planGesture(scene, g, {
    attempts: Number(process.env.ATT ?? 20),
    floor: floorOf(scene),
  });
  console.log('BLOC plan', !!r.plan, 'essais', r.attempts);
  if (r.best) {
    const sp = scene.pieces[g];
    const ges = new Gesture(
      sp,
      r.best.plan,
      cellCenter(scene.magazine, sp.slot),
      scene.home[sp.side]
    );
    const ctx = contextOf(scene, g, floorOf(scene));
    const st = newState(),
      pose = newPose();
    const T = r.best.plan.t;
    console.log(
      'BLOC phases',
      JSON.stringify(T),
      'dur',
      r.best.plan.dur.toFixed(2)
    );
    const seen = new Set<string>();
    for (let tau = 0; tau <= r.best.plan.dur; tau += 0.02) {
      const m = movingAt(ges, tau, g, scene.shiftY, st, pose);
      for (const h of hits(m.boxes, ctx, m.held, 0, 0)) {
        const k = `${h.a}×${h.b}`;
        if (!seen.has(k) && seen.size < 16) {
          seen.add(k);
          console.log('BLOC  t=' + tau.toFixed(2), k, h.depth.toFixed(2));
        }
      }
    }
  }
  if (r.best) {
    const count: Record<string, number> = {};
    for (const h of r.best.q.hits) {
      const k = `${h.a} × ${h.b} (${h.kind})`;
      count[k] = Math.max(count[k] ?? 0, h.depth);
    }
    console.log(
      'BLOC meilleur essai: relevés',
      r.best.q.hits.length,
      'pas max',
      r.best.q.maxStep.toFixed(3)
    );
    for (const [k, v] of Object.entries(count)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10))
      console.log('BLOC  ', k, v.toFixed(2));
  }
});
