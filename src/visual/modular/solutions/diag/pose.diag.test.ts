import { it } from 'vitest';

// Outil de diagnostic local (jamais dans le bundle de production) : DIAG=1 npx vitest run <ce fichier> --silent=false
import fs from 'node:fs';
import { LAYOUTS, COMPACT_LAYOUTS } from '../layouts';
import { sceneAt, checkPose } from './mecanique';

it.skipIf(!process.env.DIAG)('dump', () => {
  const idx = Number(process.env.IDX ?? 0);
  const ws = (process.env.WS ?? '0.5').split(',').map(Number);
  const layout = (process.env.COMPACT ? COMPACT_LAYOUTS : LAYOUTS)[idx];
  const out = ws.map((w) => {
    const boxes = sceneAt(layout, w, 0);
    const v = checkPose(boxes, w, { held: layout.probe(w).held });
    const bad = new Set<string>();
    for (const x of v) {
      bad.add(x.a);
      bad.add(x.b);
    }
    return {
      w,
      held: layout.probe(w).held,
      v: v.length,
      boxes: boxes.map((b) => {
        const r = b.role;
        const name =
          r.c === 'ring'
            ? `couronne:${b.kind}${b.slot}`
            : r.c === 'arm'
              ? `bras${r.side}:${r.part}${r.link ?? ''}${r.idx !== undefined ? '.' + r.idx : ''}`
              : `pièce${r.chunk}.${r.member}`;
        return {
          c: b.c,
          h: b.h,
          u: b.u,
          cls: r.c === 'arm' ? 'arm' + r.side : r.c,
          bad: bad.has(name),
        };
      }),
    };
  });
  fs.writeFileSync(process.env.OUTF ?? 'pose-diag.json', JSON.stringify(out));
});
