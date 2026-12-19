import { it } from 'vitest';

// Outil local : DIAG=1 npx vitest run <ce fichier> --silent=false --reporter=verbose
// Conflits par geste (une main, un paquet) sur sa fenêtre d'avancement, par type.
import { LAYOUTS } from '../layouts';
import { sceneAt, checkPose, type FloorFrame } from './mecanique';

it.skipIf(!process.env.DIAG)('gestes', () => {
  let clean = 0;
  let total = 0;
  for (let i = 0; i < 4; i += 1) {
    const layout = LAYOUTS[i];
    const floor: FloorFrame = {
      centreY: 0,
      extentH: layout.extent.h,
      scale: 1.22,
      pitch: layout.view.pitch + 0.06,
    };
    const rows: string[] = [];
    for (const win of [...layout.windows].sort((a, b) => a.a0 - b.a0)) {
      const kinds: Record<string, number> = {};
      let worst = 0;
      for (let w = win.a0; w <= win.end; w += 0.003) {
        const held = layout.probe(w).held;
        for (const v of checkPose(sceneAt(layout, w, 0), w, { held, floor })) {
          kinds[v.kind] = (kinds[v.kind] ?? 0) + 1;
          worst = Math.max(worst, v.depth);
        }
      }
      total += 1;
      if (Object.keys(kinds).length === 0) clean += 1;
      rows.push(
        `  paquet ${win.chunk} main ${win.side} [${win.a0.toFixed(2)}→${win.end.toFixed(2)}] ${Object.keys(kinds).length ? JSON.stringify(kinds) + ' max ' + worst.toFixed(2) : 'PROPRE'}`
      );
    }
    console.log(
      'GESTE',
      layout.id,
      '\n' + rows.map((r) => 'GESTE' + r).join('\n')
    );
  }
  console.log('GESTE bilan', clean, 'gestes propres sur', total);
});
