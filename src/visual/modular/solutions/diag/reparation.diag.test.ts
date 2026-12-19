import { it } from 'vitest';
import fs from 'node:fs';

// Passe de réparation du planificateur (hors ligne) :
//   REPAIR=1 npx vitest run <ce fichier> --silent=false --reporter=verbose --testTimeout=3000000
// Pour chaque geste de chaque variante dont la main perd la pièce portée (écart > 0,1 cellule, pas fin, y compris
// l'instant du dépôt), cherche le réglage (dégagement, trajet) qui rétablit le contact au moindre nombre de conflits.
import { RAW_SCRIPTS, applyTunes, compactScript } from './r5';
import { compile, type ActionTune, type Script } from '../constructeur';
import { TUNES } from '../tunes.generated';
import { sceneAt, checkPose, type FloorFrame } from './mecanique';
import type { Layout } from '../xf';

const missOf = (l: Layout, a0: number, a1: number): number => {
  let miss = 0;
  for (let w = a0; w <= Math.min(1, a1 + 0.02); w += 0.001) {
    const p = l.probe(w);
    for (const s of [0, 1] as const)
      if (p.holding[s]) miss = Math.max(miss, p.miss[s]);
  }
  // Pas du test unitaire (0,004) : un écart d'un seul instant passerait entre deux relevés au pas fin.
  for (
    let k = Math.ceil(a0 / 0.004);
    k * 0.004 <= Math.min(1, a1 + 0.02);
    k += 1
  ) {
    const p = l.probe(k * 0.004);
    for (const s of [0, 1] as const)
      if (p.holding[s]) miss = Math.max(miss, p.miss[s]);
  }
  return miss;
};

it.skipIf(!process.env.REPAIR)('réparation', () => {
  const out: Record<string, Record<string, ActionTune>> = JSON.parse(
    JSON.stringify(TUNES)
  );
  const report: string[] = [];
  for (const compact of [false, true])
    for (const raw of RAW_SCRIPTS) {
      const key = compact ? `${raw.id}-compact` : raw.id;
      const base: Script = compact ? compactScript(raw) : raw;
      const tunes: Record<string, ActionTune> = { ...(out[key] ?? {}) };
      const floor = (l: Layout): FloorFrame | undefined =>
        compact
          ? undefined
          : {
              centreY: 0,
              extentH: l.extent.h,
              scale: 1.22,
              pitch: l.view.pitch + 0.06,
            };
      for (let pass = 0; pass < 3; pass += 1) {
        const layout = compile(applyTunes(base, tunes));
        let fixedAny = false;
        for (const win of layout.windows) {
          if (missOf(layout, win.a0, win.end) <= 0.1) continue;
          const k = `${win.chunk}:${win.side}`;
          const sign = win.side === 0 ? -1 : 1;
          const lifts: ([number, number, number] | undefined)[] = [
            undefined,
            [0, 0.8, 0],
            [0, 1.2, 0.5],
            [sign * 0.6, 1.2, 0.5],
            [-sign * 0.6, 1.2, 0.5],
            [0, 2, -1],
            [0, 1.6, 0],
          ];
          let best: { t: ActionTune; n: number } | null = null;
          for (const route of [undefined, tunes[k]?.route])
            for (const lift of lifts) {
              const t: ActionTune = { ...(tunes[k] ?? {}), lift, route };
              if (!lift) delete t.lift;
              if (!route) delete t.route;
              const l2 = compile(applyTunes(base, { ...tunes, [k]: t }));
              const w2 = l2.windows.find(
                (x) => x.chunk === win.chunk && x.side === win.side
              );
              if (!w2 || missOf(l2, w2.a0, w2.end) > 0.1) continue;
              let n = 0;
              for (let w = w2.a0; w <= w2.end; w += 0.003)
                n += checkPose(sceneAt(l2, w, 0), w, {
                  held: l2.probe(w).held,
                  floor: floor(l2),
                }).length;
              if (!best || n < best.n) best = { t, n };
            }
          if (best) {
            tunes[k] = best.t;
            fixedAny = true;
            report.push(`${key} ${k} réparé (${best.n} conflits)`);
          } else report.push(`${key} ${k} IRRÉPARABLE`);
        }
        if (!fixedAny) break;
      }
      out[key] = tunes;
    }
  console.log('REPARATION', report.join(' | '));
  const text = `import type { ActionTune } from './constructeur';

/** GÉNÉRÉ par diag/assemblage.diag.test.ts puis diag/reparation.diag.test.ts — réglages de gestes par variante. */
export const TUNES: Readonly<
  Record<string, Readonly<Record<string, ActionTune>>>
> = ${JSON.stringify(out)};
`;
  fs.writeFileSync('src/visual/modular/solutions/tunes.generated.ts', text);
});
