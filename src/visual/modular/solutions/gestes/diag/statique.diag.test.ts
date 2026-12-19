import { it } from 'vitest';
import { shoulderOf } from '../../constructeur';
import { overlap } from '../../diag/mecanique';
import { ringBoxes, seatedBoxes } from '../contexte';
import * as ouvrages from '../ouvrages';
import * as scenes from '../scenes';
import type { SceneSpec } from '../compose';

// Contrôle statique d'un ouvrage terminé : recouvrements entre pièces et avec la couronne, portée des prises.
// DIAG=1 SCENE=FULLSTACK npx vitest run <ce fichier> --silent=false --reporter=verbose
it.skipIf(!process.env.DIAG)('statique', () => {
  const all = { ...scenes, ...ouvrages } as unknown as Record<
    string,
    SceneSpec
  >;
  const scene = all[process.env.SCENE ?? 'WEB'];
  const ring = ringBoxes(scene.shiftY);
  // État final : un geste repris par un autre n'est pas l'état final de sa pièce.
  const superseded = new Set(
    scene.pieces.map((q) => q.again).filter((v) => v !== undefined)
  );
  const boxes = scene.pieces.map((sp, i) =>
    superseded.has(i) ? [] : seatedBoxes(sp, i, scene.shiftY)
  );
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  boxes.forEach((bs, i) => {
    for (const b of bs) {
      for (let a = 0; a < 3; a += 1) {
        const r =
          Math.abs(b.u[0][a]) * b.h[0] +
          Math.abs(b.u[1][a]) * b.h[1] +
          Math.abs(b.u[2][a]) * b.h[2];
        lo[a] = Math.min(lo[a], b.c[a] - r);
        hi[a] = Math.max(hi[a], b.c[a] + r);
      }
      for (const rb of ring) {
        const o = overlap(b, rb);
        if (o > 0)
          console.log(
            `STAT pièce${i}.${b.role.c === 'piece' ? b.role.member : ''} × couronne ${o.toFixed(2)}`
          );
      }
    }
    for (let j = i + 1; j < boxes.length; j += 1)
      for (const b of bs)
        for (const c of boxes[j]) {
          const o = overlap(b, c);
          if (o > 0) console.log(`STAT pièce${i} × pièce${j} ${o.toFixed(2)}`);
        }
    const sp = scene.pieces[i];
    const sh = shoulderOf(sp.side);
    const top: [number, number, number] = [
      sp.seat[0],
      sp.seat[1] + sp.size[1] / 2 + 0.08,
      sp.seat[2],
    ];
    const d = Math.hypot(
      top[0] - sh[0],
      top[1] - (sh[1] - scene.shiftY * 0),
      top[2] - sh[2]
    );
    console.log(
      `STAT pièce${i} ${sp.parts ? sp.parts.length + ' volumes' : sp.kind} envel ${sp.size.map((v) => v.toFixed(2)).join('×')} seat ${sp.seat.map((v) => v.toFixed(2)).join(',')} portée ${d.toFixed(2)}`
    );
  });
  console.log(
    'STAT emprise',
    lo.map((v) => v.toFixed(2)).join(','),
    '→',
    hi.map((v) => v.toFixed(2)).join(',')
  );
});
