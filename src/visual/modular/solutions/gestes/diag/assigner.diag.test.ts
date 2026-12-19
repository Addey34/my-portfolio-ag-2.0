import { it } from 'vitest';
import { planGesture } from '../plan';
import * as scenes0 from '../scenes';
import * as ouvrages from '../ouvrages';
const scenes = { ...scenes0, ...ouvrages };
import { cellCount } from '../ring';
import type { FloorFrame } from '../../diag/mecanique';
import type { SceneSpec } from '../compose';

// Affectation des alvéoles par recherche avec retour arrière : DIAG=1 SCENE=WEB PRE=6:17 npx vitest run <ce fichier> --silent=false --reporter=verbose
// PRE = alvéoles imposées à certains gestes ("geste:alvéole,..."), les autres sont cherchées.
it.skipIf(!process.env.DIAG)('affectation des alvéoles', () => {
  const base0 = (scenes as unknown as Record<string, SceneSpec>)[
    process.env.SCENE ?? 'WEB'
  ];
  // Réserve de cellules candidates (POOL) : seules ces alvéoles existent pendant la recherche.
  const pool = (process.env.POOL ?? '').split(',').filter(Boolean).map(Number);
  const base: SceneSpec = pool.length ? { ...base0, cells: pool } : base0;
  const floor: FloorFrame = {
    centreY: 0,
    extentH: base.extent.h,
    scale: 1.22,
    pitch: base.view.pitch + 0.06,
  };
  const att = Number(process.env.ATT ?? 25);
  const pre = new Map<number, number>();
  for (const e of (process.env.PRE ?? '').split(',').filter(Boolean)) {
    const [g, s] = e.split(':').map(Number);
    pre.set(g, s);
  }
  const n = cellCount(base.magazine);
  const order = (pool.length ? pool : [...Array(n).keys()]).sort((a, b) => {
    const la = Math.floor(a / 9),
      lb = Math.floor(b / 9);
    if (la !== lb) return lb - la;
    return (Math.floor(b / 3) % 3) - (Math.floor(a / 3) % 3) || a - b;
  });
  const pieces = base.pieces.map((p, i) => ({
    ...p,
    slot: pre.get(i) ?? p.slot,
  }));
  const chosen: number[] = [];
  const memo = new Map<string, boolean>();
  const trust = new Set(
    (process.env.TRUST ?? '').split(',').filter(Boolean).map(Number)
  );
  const feasible = (i: number, slot: number): boolean => {
    // Gestes déjà qualifiés (plans figés) : on ne les replanifie pas.
    if (trust.has(i)) return true;
    const key = `${i}|${slot}|${chosen.join(',')}|${[...pre.entries()].join(';')}`;
    const hit = memo.get(key);
    if (hit !== undefined) return hit;
    const ps = pieces.map((p, k) =>
      k < i ? { ...p, slot: chosen[k] } : k === i ? { ...p, slot } : p
    );
    const r = planGesture({ ...base, pieces: ps }, i, { attempts: att, floor });
    memo.set(key, !!r.plan);
    return !!r.plan;
  };
  const dfs = (i: number): boolean => {
    if (i === pieces.length) return true;
    // Pièce reprise par un autre geste : aucune alvéole.
    if (pieces[i].again !== undefined) {
      chosen.push(-1);
      if (dfs(i + 1)) return true;
      chosen.pop();
      return false;
    }
    const cands = pre.has(i)
      ? [pre.get(i) as number]
      : order.filter(
          (s) =>
            !chosen.includes(s) &&
            ![...pre.entries()].some(([g, v]) => g !== i && v === s)
        );
    for (const slot of cands) {
      if (!feasible(i, slot)) continue;
      chosen.push(slot);
      console.log(`AFFECT geste ${i} -> ${slot}`);
      if (dfs(i + 1)) return true;
      chosen.pop();
    }
    return false;
  };
  const ok = dfs(0);
  console.log('AFFECT résultat', ok, JSON.stringify(chosen));
});
