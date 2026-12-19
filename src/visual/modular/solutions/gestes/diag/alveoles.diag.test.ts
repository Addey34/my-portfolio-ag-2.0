import { it } from 'vitest';
import { planGesture } from '../plan';
import { WEB } from '../scenes';
import { cellCount } from '../ring';
import type { FloorFrame } from '../../diag/mecanique';
import type { SceneSpec } from '../compose';

// Alvéoles utilisables par geste (essais courts) : DIAG=1 ONLY=3 npx vitest run <ce fichier> --silent=false --reporter=verbose
const floor: FloorFrame = {
  centreY: 0,
  extentH: WEB.extent.h,
  scale: 1.22,
  pitch: WEB.view.pitch + 0.06,
};
it.skipIf(!process.env.DIAG)('alvéoles', () => {
  const i = Number(process.env.ONLY ?? 0);
  const att = Number(process.env.ATT ?? 25);
  const ok: number[] = [];
  const ko: string[] = [];
  const used = new Set(WEB.pieces.slice(0, i).map((p) => p.slot));
  for (let slot = 0; slot < cellCount(WEB.magazine); slot += 1) {
    if (used.has(slot)) continue;
    const pieces = WEB.pieces.map((p, k) => (k === i ? { ...p, slot } : p));
    const scene: SceneSpec = { ...WEB, pieces };
    const r = planGesture(scene, i, { attempts: att, floor });
    if (r.plan) ok.push(slot);
    else ko.push(`${slot}:${r.best?.q.hits.length}`);
  }
  console.log(
    `ALVEOLES geste ${i} OK ${JSON.stringify(ok)} KO ${ko.join(' ')}`
  );
});
