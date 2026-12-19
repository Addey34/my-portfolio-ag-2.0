import { it } from 'vitest';

// Outil de diagnostic local (jamais dans le bundle de production) : DIAG=1 npx vitest run <ce fichier> --silent=false
import { LAYOUTS, COMPACT_LAYOUTS } from '../layouts';
import { sweep, summarise, type FloorFrame } from './mecanique';

it.skipIf(!process.env.DIAG)('rapport', () => {
  const idxs = (process.env.IDX ?? '0,1,2,3').split(',').map(Number);
  for (const idx of idxs) {
    const layout = (process.env.COMPACT ? COMPACT_LAYOUTS : LAYOUTS)[idx];
    const floor: FloorFrame = {
      centreY: 0,
      extentH: layout.extent.h,
      scale: 1.22,
      pitch: layout.view.pitch + 0.06,
    };
    const r = sweep(layout, { floor, dwMax: 0.01 });
    const group = new Map<
      string,
      { worst: number; from: number; to: number; n: number }
    >();
    for (const e of summarise(r.violations)) {
      const norm = (s: string): string =>
        s
          .replace(/(bras\d:[a-z]+)\S*/, '$1')
          .replace(/pièce(\d+)\.\d+/, 'ch$1')
          .replace(/couronne:\w+/, 'couronne');
      const [a, b] = e.key
        .slice(e.kind.length + 1)
        .split(' × ')
        .map(norm)
        .sort();
      const key = `${e.kind} ${a} × ${b}`;
      const cur = group.get(key);
      if (!cur)
        group.set(key, { worst: e.worst, from: e.from, to: e.to, n: 1 });
      else {
        cur.worst = Math.max(cur.worst, e.worst);
        cur.from = Math.min(cur.from, e.from);
        cur.to = Math.max(cur.to, e.to);
        cur.n++;
      }
    }
    const rows = [...group.entries()].sort((a, b) => b[1].worst - a[1].worst);
    console.log(
      `== ${layout.id} échantillons ${r.samples} violations ${r.violations.length} groupes ${rows.length} pas max ${r.maxStep.step.toFixed(2)} ${r.maxStep.piece}`
    );
    for (const [k, v] of rows.slice(0, Number(process.env.TOP ?? 14)))
      console.log(
        ' ',
        k,
        v.worst.toFixed(2),
        v.from.toFixed(3) + '→' + v.to.toFixed(3)
      );
  }
});
