import { it } from 'vitest';
import { LAYOUTS } from '../layouts';
import { sceneAt, checkPose, type FloorFrame } from './mecanique';

// Outil local : DIAG=1 IDX=0 WS=0.32,0.322 npx vitest run <ce fichier> --silent=false --reporter=verbose
it.skipIf(!process.env.DIAG)('cas', () => {
  const layout = LAYOUTS[Number(process.env.IDX ?? 0)];
  const floor: FloorFrame = {
    centreY: 0,
    extentH: layout.extent.h,
    scale: 1.22,
    pitch: layout.view.pitch + 0.06,
  };
  for (const w of (process.env.WS ?? '0.32').split(',').map(Number)) {
    const p = layout.probe(w);
    const boxes = sceneAt(layout, w, 0);
    const v = checkPose(boxes, w, { held: p.held, floor });
    console.log(
      'CAS',
      layout.id,
      'w',
      w,
      'held',
      JSON.stringify(p.held),
      'holding',
      JSON.stringify(p.holding),
      'miss',
      p.miss.map((x) => x.toFixed(2)).join(',')
    );
    for (const x of v.sort((a, b) => b.depth - a.depth).slice(0, 12))
      console.log('CAS  ', x.kind, x.a, '×', x.b, x.depth.toFixed(2));
    if (process.env.BOXES) {
      const names = new Set(v.flatMap((x) => [x.a, x.b]));
      for (const b of boxes) {
        const r = b.role;
        const name =
          r.c === 'piece'
            ? `pièce${r.chunk}.${r.member}`
            : r.c === 'arm'
              ? `bras${r.side}:${r.part}${r.link ?? ''}${r.idx !== undefined ? '.' + r.idx : ''}`
              : '';
        if (names.has(name))
          console.log(
            'BOX',
            name,
            'c',
            b.c.map((n) => n.toFixed(2)).join(','),
            'h',
            b.h.map((n) => n.toFixed(2)).join(',')
          );
      }
    }
  }
});
