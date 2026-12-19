import { it } from 'vitest';

// Outil local : DIAG=1 npx vitest run <ce fichier> --silent=false --reporter=verbose
// Localise les sauts de pièce (plus d'1,6 cellule par millième d'avancement) et les écarts main/pièce.
import { LAYOUTS } from '../layouts';
import { sceneAt } from './mecanique';

it.skipIf(!process.env.DIAG)('saut', () => {
  for (const layout of LAYOUTS) {
    let prev = sceneAt(layout, 0, 0);
    for (let w = 0.001; w <= 1.00001; w += 0.001) {
      const cur = sceneAt(layout, w, 0);
      for (let i = 0; i < cur.length; i += 1) {
        const d = Math.hypot(
          cur[i].c[0] - prev[i].c[0],
          cur[i].c[1] - prev[i].c[1],
          cur[i].c[2] - prev[i].c[2]
        );
        if (d > 1.2)
          console.log(
            'SAUT',
            layout.id,
            w.toFixed(3),
            i,
            JSON.stringify(cur[i].role),
            d.toFixed(2)
          );
      }
      prev = cur;
    }
    for (let w = 0; w <= 1.0001; w += 0.004) {
      const p = layout.probe(w);
      for (const side of [0, 1] as const)
        if (p.holding[side] && p.miss[side] > 0.1)
          console.log(
            'ECART',
            layout.id,
            w.toFixed(3),
            'main',
            side,
            p.miss[side].toFixed(2),
            'paquet',
            p.held[side]
          );
    }
  }
});
