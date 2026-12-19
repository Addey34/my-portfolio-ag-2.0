import { it } from 'vitest';

// Outil de diagnostic local (jamais dans le bundle de production) : DIAG=1 npx vitest run <ce fichier> --silent=false
import { LAYOUTS } from '../layouts';
import { sweep, type FloorFrame } from './mecanique';
it.skipIf(!process.env.DIAG)('pp', () => {
  const idx = Number(process.env.IDX ?? 0);
  const layout = LAYOUTS[idx];
  const floor: FloorFrame = {
    centreY: 0,
    extentH: layout.extent.h,
    scale: 1.22,
    pitch: layout.view.pitch + 0.06,
  };
  const r = sweep(layout, { floor, dwMax: 0.01 });
  const m = new Map<string, number>();
  const rg = new Map<string, number[][]>();
  for (const v of r.violations)
    if (v.kind === (process.env.KIND ?? 'piece-piece')) {
      const k = `${v.a} × ${v.b}`;
      m.set(k, Math.max(m.get(k) ?? 0, v.depth));
      const eps = rg.get(k) ?? [];
      const last = eps[eps.length - 1];
      if (last && v.w - last[1] < 0.012) last[1] = Math.max(last[1], v.w);
      else eps.push([v.w, v.w]);
      rg.set(k, eps);
    }
  const rows = [...m.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, Number(process.env.TOP ?? 25));
  for (const [k, d] of rows)
    console.log(
      'PP',
      k,
      d.toFixed(2),
      rg
        .get(k)!
        .map((e) => e[0].toFixed(3) + '-' + e[1].toFixed(3))
        .join(' ')
    );
});
