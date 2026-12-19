import { it, vi } from 'vitest';
import { sceneOfState, stackPieces } from './transitions';
import type { Xf } from '../xf';
import { CELL } from '../../journeyFormations';

// DIAG=1 SEED=n : plus grand déplacement, rotation et variation d'échelle d'une pièce entre deux états voisins.
it.skipIf(!process.env.DIAG)(
  'continuité',
  async () => {
    vi.resetModules();
    const g = await import('../gestes/graine');
    g.fixerGraine(Number(process.env.SEED ?? 0));
    const blend = await import('../blend');
    const lay = await import('../layouts');
    const DT = 0.002;
    for (const compact of [0, 1]) {
      const layouts = compact ? lay.COMPACT_LAYOUTS : lay.LAYOUTS;
      const lays = [0, 1, 2, 3].map((i) => layouts[i]);
      const pieces = stackPieces(lays);
      const at = (over: Record<string, number>): Xf[] => {
        const sol = {
          build: 1,
          exit: 0,
          a: 0,
          b: 0,
          k: 0,
          wa: 1,
          wb: 1,
          compact,
          ...over,
        };
        return sceneOfState(
          pieces,
          lays,
          (kind, id, slot, stack, o) =>
            blend.solvePiece(kind, id, slot, stack, sol, 3.3, 0.3, o),
          0.3,
          0
        ).poses.map((p) => ({ ...p }));
      };
      const cases: [string, (t: number) => Record<string, number>][] = [
        ['build wa0', (t) => ({ build: t, wa: 0, wb: 0 })],
        ['build wa.5', (t) => ({ build: t, wa: 0.5, wb: 0.5 })],
        ['exit', (t) => ({ exit: t })],
        ['swap 0→1', (t) => ({ a: 0, b: 1, k: t, wa: 0, wb: 0 })],
        ['swap 2→3', (t) => ({ a: 2, b: 3, k: t, wa: 0, wb: 0 })],
        ['construction', (t) => ({ wa: t, wb: t })],
      ];
      for (const [name, f] of cases) {
        let prev = at(f(0));
        let prev2 = prev;
        let mac = 0;
        let wc = '';
        let mp = 0;
        let mr = 0;
        let ms = 0;
        let wp = '';
        let ws = '';
        for (let t = DT; t <= 1.00001; t += DT) {
          const cur = at(f(t));
          cur.forEach((c, i) => {
            const p = prev[i];
            const visible =
              Math.min(Math.max(c.sx, c.sy, c.sz), Math.max(p.sx, p.sy, p.sz)) >
              0.02;
            const d = visible
              ? Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) / CELL
              : 0;
            const dot = Math.abs(
              c.qx * p.qx + c.qy * p.qy + c.qz * p.qz + c.qw * p.qw
            );
            const r = 2 * Math.acos(Math.min(1, dot));
            const s =
              Math.max(
                Math.abs(c.sx - p.sx),
                Math.abs(c.sy - p.sy),
                Math.abs(c.sz - p.sz)
              ) / CELL;
            if (d > mp) {
              mp = d;
              wp = `t=${t.toFixed(3)} #${i} ${pieces[i].kind}${pieces[i].slot} s ${p.sx.toFixed(2)}→${c.sx.toFixed(2)}`;
            }
            mr = Math.max(mr, r);
            if (s > ms) {
              ms = s;
              ws = `t=${t.toFixed(3)} #${i} ${pieces[i].kind}${pieces[i].slot} ${p.sx.toFixed(3)}→${c.sx.toFixed(3)} pos ${(c.x / CELL).toFixed(2)},${(c.y / CELL).toFixed(2)},${(c.z / CELL).toFixed(2)} d=${d.toFixed(2)}`;
            }
          });
          cur.forEach((c, i) => {
            const a = prev[i];
            const b = prev2[i];
            const vis =
              Math.min(
                Math.max(c.sx, c.sy, c.sz),
                Math.max(a.sx, a.sy, a.sz),
                Math.max(b.sx, b.sy, b.sz)
              ) > 0.02;
            if (!vis) return;
            const acc =
              Math.hypot(
                c.x - 2 * a.x + b.x,
                c.y - 2 * a.y + b.y,
                c.z - 2 * a.z + b.z
              ) / CELL;
            if (acc > mac) {
              mac = acc;
              wc = `t=${t.toFixed(3)} #${i} ${pieces[i].kind}${pieces[i].slot}`;
            }
          });
          prev2 = prev;
          prev = cur;
        }
        console.log(
          `compact ${compact} ${name}: acc ${mac.toFixed(3)} (${wc}) pos ${mp.toFixed(3)} cell (${wp}) rot ${mr.toFixed(3)} rad éch ${ms.toFixed(3)} cell [${ws}]`
        );
      }
    }
  },
  600000
);
