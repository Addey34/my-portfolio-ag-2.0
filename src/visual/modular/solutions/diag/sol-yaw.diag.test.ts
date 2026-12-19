import { it } from 'vitest';
import { sceneAt, clearanceAboveFloor } from './mecanique';
import { COMPACT_LAYOUTS, LAYOUTS } from '../layouts';

// DIAG=1 : garde-fou du sol avec le lacet de la vue (le validateur R7 ne tourne que le tangage).
it.skipIf(!process.env.DIAG)('sol avec lacet', () => {
  for (const [name, set] of [
    ['large', LAYOUTS],
    ['étroit', COMPACT_LAYOUTS],
  ] as const)
    for (let i = 0; i < 4; i += 1) {
      const L = set[i];
      let a = Infinity;
      let b = Infinity;
      for (let w = 0; w <= 1.0001; w += 0.01)
        for (const box of sceneAt(L, w, 0)) {
          const f = {
            centreY: 0,
            extentH: L.extent.h,
            scale: 1.22,
            pitch: L.view.pitch + 0.06,
          };
          a = Math.min(a, clearanceAboveFloor(box, f));
          // Avec lacet : on tourne les boîtes autour de y avant le tangage (approximation par le centre et les axes).
          const cy = Math.cos(L.view.yaw);
          const sy = Math.sin(L.view.yaw);
          const rot = (
            v: [number, number, number]
          ): [number, number, number] => [
            v[0] * cy + v[2] * sy,
            v[1],
            -v[0] * sy + v[2] * cy,
          ];
          b = Math.min(
            b,
            clearanceAboveFloor(
              {
                ...box,
                c: rot(box.c),
                u: [rot(box.u[0]), rot(box.u[1]), rot(box.u[2])],
              },
              f
            )
          );
        }
      console.log(
        name,
        L.id,
        'yaw',
        L.view.yaw.toFixed(2),
        'sans lacet',
        a.toFixed(3),
        'avec lacet',
        b.toFixed(3)
      );
    }
});
