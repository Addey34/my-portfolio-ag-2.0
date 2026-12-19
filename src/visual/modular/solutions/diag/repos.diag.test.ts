import { it } from 'vitest';

// Outil local : DIAG=1 npx vitest run <ce fichier> --silent=false --reporter=verbose
// Balaye la position de repos des mains et compte les conflits de la pose finale (w = 0,97 et 1) de chaque construction.
import { COMPACT_SCRIPTS as RAW_SCRIPTS } from './r5';
import { compile } from '../constructeur';
import { sceneAt, checkPose, type FloorFrame } from './mecanique';

it.skipIf(!process.env.DIAG)('repos', () => {
  const rows: { x: number; y: number; z: number; n: number; deep: number }[] =
    [];
  for (const x of [4.4, 5.4, 6.4, 7.4])
    for (const y of [2.4, 3.4, 4.4, 5.4])
      for (const z of [0.4, 1.4, 2.4, 3.4]) {
        let n = 0;
        let deep = 0;
        for (const base of RAW_SCRIPTS) {
          const script = {
            ...base,
            rest: [
              [-x, y, z],
              [x, y, z],
            ] as unknown as typeof base.rest,
          };
          const layout = compile(script);
          const floor: FloorFrame = {
            centreY: 0,
            extentH: layout.extent.h,
            scale: 1.22,
            pitch: layout.view.pitch + 0.06,
          };
          for (const w of [0, 0.01, 0.97, 1]) {
            for (const v of checkPose(sceneAt(layout, w, 0), w, {
              held: layout.probe(w).held,
              floor,
            })) {
              n += 1;
              deep = Math.max(deep, v.depth);
            }
          }
        }
        rows.push({ x, y, z, n, deep });
      }
  rows.sort((a, b) => a.n - b.n || a.deep - b.deep);
  for (const r of rows.slice(0, 10)) console.log('REPOS', JSON.stringify(r));
  console.log(
    'REPOS actuel',
    JSON.stringify(rows.find((r) => r.x === 7.4 && r.y === 4.4 && r.z === 1.4))
  );
});
