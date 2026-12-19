import { it } from 'vitest';
import { planGesture } from '../plan';
import { WEB } from '../scenes';
import type { FloorFrame } from '../../diag/mecanique';

// Planification de tous les gestes d'une scène : DIAG=1 SCENE=web npx vitest run <ce fichier> --silent=false --reporter=verbose
const floor: FloorFrame = {
  centreY: 0,
  extentH: WEB.extent.h,
  scale: 1.22,
  pitch: WEB.view.pitch + 0.06,
};
it.skipIf(!process.env.DIAG)('gestes du web', () => {
  const only = process.env.ONLY ? Number(process.env.ONLY) : -1;
  WEB.pieces.forEach((_p, i) => {
    if (only >= 0 && i !== only) return;
    const t0 = performance.now();
    const r = planGesture(WEB, i, {
      attempts: Number(process.env.ATT ?? 60),
      floor,
    });
    const ms = Math.round(performance.now() - t0);
    if (r.plan)
      console.log(
        `GESTE ${i} OK essais ${r.attempts} ${ms} ms durée ${r.plan.dur.toFixed(2)}`
      );
    else {
      const q = r.best?.q;
      console.log(
        `GESTE ${i} ÉCHEC ${ms} ms violations ${q?.hits.length} pire ${q?.worst.toFixed(2)}`
      );
      const by = new Map<string, number>();
      for (const h of q?.hits ?? [])
        by.set(
          `${h.kind} ${h.a} × ${h.b}`,
          Math.max(by.get(`${h.kind} ${h.a} × ${h.b}`) ?? 0, h.depth)
        );
      console.log(
        [...by.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([k, v]) => `   ${k} ${v.toFixed(2)}`)
          .join('\n')
      );
    }
  });
});
