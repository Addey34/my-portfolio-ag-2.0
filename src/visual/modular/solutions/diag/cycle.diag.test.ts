import { it } from 'vitest';

// Outil local : DIAG=1 npx vitest run <ce fichier> --silent=false --reporter=verbose
// Faisabilité d'un cycle complet (prise, transport, dépôt, retrait) d'un paquet isolé, sans autre ouvrage.
import { compile, type Script } from '../constructeur';
import { sceneAt, checkPose, type FloorFrame } from './mecanique';

it.skipIf(!process.env.DIAG)('cycle', () => {
  for (const side of [0, 1] as const) {
    for (const anchor of [
      [0, 1.5, 0],
      [-2, 2.5, 0],
      [2, 0.5, 0],
      [0, 3.5, 0],
    ] as const) {
      const script: Script = {
        id: 'web',
        view: { yaw: 0.22, pitch: 0.16 },
        extent: { w: 16, h: 14 },
        shiftY: -1.3,
        lift: 0.7,
        chunks: [
          {
            side,
            anchor: [anchor[0], anchor[1], 0],
            insert: [0, 0, 1],
            insertLen: 2.2,
            members: [{ kind: 'g', size: [2.4, 0.9, 0.9], at: [0, 0, 0] }],
          },
        ],
        rest: [
          [-5.4, 5.4, 1.4],
          [5.4, 5.4, 1.4],
        ],
      };
      const layout = compile(script);
      const floor: FloorFrame = {
        centreY: 0,
        extentH: 14,
        scale: 1.22,
        pitch: 0.22,
      };
      const kinds: Record<string, number> = {};
      let worst = 0;
      const pairs = new Map<string, [number, number, number]>();
      for (let w = 0; w <= 1; w += 0.002)
        for (const v of checkPose(sceneAt(layout, w, 0), w, {
          held: layout.probe(w).held,
          floor,
        })) {
          kinds[v.kind] = (kinds[v.kind] ?? 0) + 1;
          worst = Math.max(worst, v.depth);
          const key = `${v.kind} ${v.a} × ${v.b}`;
          const e = pairs.get(key) ?? [w, w, 0];
          e[1] = w;
          e[2] = Math.max(e[2], v.depth);
          pairs.set(key, e);
        }
      if (anchor[0] === 0 && anchor[1] === 1.5)
        for (const [k, e] of pairs)
          console.log(
            'CYCLE   ',
            k,
            e[0].toFixed(3),
            e[1].toFixed(3),
            e[2].toFixed(2)
          );
      console.log(
        'CYCLE main',
        side,
        'ancre',
        anchor.join(','),
        JSON.stringify(kinds),
        'max',
        worst.toFixed(2)
      );
    }
  }
});
