import { it } from 'vitest';
import fs from 'node:fs';

// Outil de diagnostic local : DIAG=1 npx vitest run <ce fichier> --silent=false --reporter=verbose
// Regroupe les relevés successifs en événements de collision réels (même couple d'objets, avancement contigu).
import { LAYOUTS, COMPACT_LAYOUTS } from '../layouts';
import { sweep, type FloorFrame } from './mecanique';

const norm = (s: string): string =>
  s
    .replace(/(bras\d:[a-z]+)\d*\.?\d*/, '$1')
    .replace(/pièce(\d+)\.\d+/, 'ch$1')
    .replace(/couronne:\w+/, 'couronne');

it.skipIf(!process.env.DIAG)('événements', () => {
  const out: Record<string, unknown> = {};
  for (const compact of [false, true]) {
    const set = compact ? COMPACT_LAYOUTS : LAYOUTS;
    for (let idx = 0; idx < 4; idx += 1) {
      const layout = set[idx];
      const floor: FloorFrame | undefined = compact
        ? undefined
        : {
            centreY: 0,
            extentH: layout.extent.h,
            scale: 1.22,
            pitch: layout.view.pitch + 0.06,
          };
      const r = sweep(layout, { floor, dwMax: 0.01 });
      // clé fine = couple exact d'objets ; événement = suite contiguë de w (écart ≤ 0,006)
      const byPair = new Map<string, { w: number; depth: number }[]>();
      for (const v of r.violations) {
        const [a, b] = [v.a, v.b].sort();
        const key = `${v.kind}|${a}|${b}`;
        (byPair.get(key) ?? byPair.set(key, []).get(key)!).push({
          w: v.w,
          depth: v.depth,
        });
      }
      const events: {
        kind: string;
        cls: string;
        from: number;
        to: number;
        depth: number;
        n: number;
      }[] = [];
      for (const [key, list] of byPair) {
        list.sort((p, q) => p.w - q.w);
        const [kind, a, b] = key.split('|');
        const cls = [norm(a), norm(b)].sort().join(' × ');
        let cur = {
          from: list[0].w,
          to: list[0].w,
          depth: list[0].depth,
          n: 1,
        };
        for (let i = 1; i < list.length; i += 1) {
          if (list[i].w - list[i - 1].w <= 0.006) {
            cur.to = list[i].w;
            cur.depth = Math.max(cur.depth, list[i].depth);
            cur.n += 1;
          } else {
            events.push({ kind, cls, ...cur });
            cur = {
              from: list[i].w,
              to: list[i].w,
              depth: list[i].depth,
              n: 1,
            };
          }
        }
        events.push({ kind, cls, ...cur });
      }
      const id = `${compact ? 'portrait-' : ''}${layout.id}`;
      const kinds: Record<
        string,
        {
          events: number;
          releves: number;
          depthMax: number;
          over017: number;
          over03: number;
          durMax: number;
        }
      > = {};
      for (const e of events) {
        const k = (kinds[e.kind] ??= {
          events: 0,
          releves: 0,
          depthMax: 0,
          over017: 0,
          over03: 0,
          durMax: 0,
        });
        k.events += 1;
        k.releves += e.n;
        k.depthMax = Math.max(k.depthMax, e.depth);
        if (e.depth > 0.17) k.over017 += 1;
        if (e.depth > 0.3) k.over03 += 1;
        k.durMax = Math.max(k.durMax, e.to - e.from);
      }
      out[id] = {
        releves: r.violations.length,
        events: events.length,
        kinds,
        top: events.sort((p, q) => q.depth - p.depth).slice(0, 25),
      };
      console.log(
        'EVT',
        id,
        'relevés',
        r.violations.length,
        'événements',
        events.length,
        JSON.stringify(kinds)
      );
    }
  }
  fs.writeFileSync(
    process.env.OUTF ?? 'evenements.json',
    JSON.stringify(out, null, 1)
  );
});
