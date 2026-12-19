import { it } from 'vitest';
import fs from 'node:fs';
import { compose } from '../compose';
import { planScene, floorOf } from '../prestation';
import { sweepLayout } from '../qualif';
import * as scenes0 from '../scenes';
import * as ouvrages from '../ouvrages';
const scenes = { ...scenes0, ...ouvrages };
import { sceneAt, sweep, summarise } from '../../diag/mecanique';
import type { SceneSpec } from '../compose';

// Planification, composition et validation d'ensemble : DIAG=1 SCENE=WEB npx vitest run <ce fichier> --silent=false --reporter=verbose
it.skipIf(!process.env.DIAG)('composition', () => {
  const scene = (scenes as unknown as Record<string, SceneSpec>)[
    process.env.SCENE ?? 'WEB'
  ];
  const floor = floorOf(scene);
  const { plan } = planScene(scene, {
    attempts: Number(process.env.ATT ?? 200),
    log: (l) => console.log('PLAN', l),
  });
  const layout = compose(scene, plan);
  const r = sweep(layout, { floor, dwMax: 0.01 });
  console.log(
    'COMPOSE R5-validateur relevés',
    r.violations.length,
    'échantillons',
    r.samples,
    'pas max',
    JSON.stringify(r.maxStep)
  );
  console.log(
    summarise(r.violations)
      .slice(0, 12)
      .map(
        (e) =>
          `  ${e.key} ${e.worst.toFixed(2)} w ${e.from.toFixed(3)}-${e.to.toFixed(3)}`
      )
      .join('\n')
  );
  const s = sweepLayout(layout, { floor, limit: 0 });
  console.log(
    'COMPOSE strict relevés',
    s.violations.length,
    'échantillons',
    s.samples,
    'pas point max',
    s.maxPointStep.toFixed(3)
  );
  console.log(
    summarise(s.violations)
      .slice(0, 12)
      .map(
        (e) =>
          `  ${e.key} ${e.worst.toFixed(2)} w ${e.from.toFixed(3)}-${e.to.toFixed(3)}`
      )
      .join('\n')
  );
  if (process.env.OUTF) {
    const frames: unknown[] = [];
    const N = Number(process.env.N ?? 40);
    for (let i = 0; i <= N; i += 1) {
      const w = i / N;
      frames.push({
        w,
        boxes: sceneAt(layout, w, 0).map((b) => ({
          c: b.c,
          h: b.h,
          u: b.u,
          role: b.role,
          kind: b.kind,
        })),
      });
    }
    fs.writeFileSync(process.env.OUTF, JSON.stringify({ frames, plan }));
  }
});
