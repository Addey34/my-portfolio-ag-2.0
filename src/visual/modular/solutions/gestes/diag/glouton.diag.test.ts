import { it } from 'vitest';
import { planGesture } from '../plan';
import { floorOf } from '../prestation';
import * as scenes0 from '../scenes';
import * as ouvrages from '../ouvrages';
import { cellCount } from '../ring';
import type { SceneSpec } from '../compose';

// Affectation gloutonne (sans retour arrière) : chaque geste prend la première alvéole faisable,
// avec sa main d'origine, sinon l'autre main. DIAG=1 SCENE=FULLSTACK ATT=12 POOL=15,13,16,12,14,3,17 npx vitest run <ce fichier> --silent=false --reporter=verbose
it.skipIf(!process.env.DIAG)('affectation gloutonne', () => {
  const all = { ...scenes0, ...ouvrages } as unknown as Record<
    string,
    SceneSpec
  >;
  const base = all[process.env.SCENE ?? 'WEB'];
  const att = Number(process.env.ATT ?? 12);
  const pool = (process.env.POOL ?? '').split(',').filter(Boolean).map(Number);
  const slots = pool.length
    ? pool
    : [...Array(cellCount(base.magazine)).keys()];
  const pieces = base.pieces.map((q) => ({ ...q }));
  const used = new Set<number>();
  const report: string[] = [];
  for (let g = 0; g < pieces.length; g += 1) {
    let done = false;
    let worst = '';
    for (const side of [pieces[g].side, (1 - pieces[g].side) as 0 | 1]) {
      for (const slot of slots) {
        if (used.has(slot)) continue;
        pieces[g] = { ...pieces[g], slot, side };
        const scene = {
          ...base,
          pieces: pieces.map((q, i) => (i <= g ? q : { ...q, slot: -1 })),
        };
        // Les gestes futurs ne comptent pas : leurs alvéoles restent pleines dans le contexte.
        scene.pieces = pieces.map((q, i) =>
          i <= g ? q : { ...q, slot: 17 - (i % 3) - 6 }
        );
        const r = planGesture(scene, g, {
          attempts: att,
          floor: floorOf(scene),
        });
        if (r.plan) {
          used.add(slot);
          report.push(`${g}:${slot}/m${side}`);
          console.log(`GLOU geste ${g} -> alvéole ${slot} main ${side}`);
          done = true;
          break;
        }
        if (r.best && !worst)
          worst = `${slot}:${r.best.q.hits[0]?.a}×${r.best.q.hits[0]?.b}`;
      }
      if (done) break;
    }
    if (!done) {
      console.log(`GLOU geste ${g} IMPOSSIBLE (ex. ${worst})`);
      break;
    }
  }
  console.log(`GLOU résultat ${report.join(' ')}`);
});
