import { it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { PRESTATIONS } from '../plans.generated';
import { planScene } from '../prestation';
import * as scenes0 from '../scenes';
import * as ouvrages from '../ouvrages';
const scenes = { ...scenes0, ...ouvrages };
import type { SceneSpec, ScenePlan } from '../compose';

// Génération hors ligne des plans de gestes : GEN=1 SCENES=WEB,WEB_COMPACT npx vitest run <ce fichier> --silent=false --reporter=verbose
// Écrit plans.generated.ts (données figées, rejouées à l'identique par l'application).
const round = (_k: string, v: unknown): unknown =>
  typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v;

import { CLES as KEYS } from '../registre';

it.skipIf(!process.env.GEN)('génération des plans de gestes', () => {
  const names = (process.env.SCENES ?? 'WEB,WEB_COMPACT').split(',');
  // Fusionne avec les plans déjà figés : une scène régénérée remplace sa propre entrée, les autres restent.
  const out: Record<string, ScenePlan> = { ...PRESTATIONS };
  const file = path.join(__dirname, '..', 'plans.generated.ts');
  for (const name of names) {
    const scene = (scenes as unknown as Record<string, SceneSpec>)[name];
    const { plan } = planScene(scene, {
      attempts: Number(process.env.ATT ?? 400),
      log: (l) => console.log(`GEN ${name} ${l}`),
    });
    out[KEYS[name]] = JSON.parse(JSON.stringify(plan, round)) as ScenePlan;
  }
  const body = `import type { ScenePlan } from './compose';\n\n/** Plans de gestes figés, générés hors ligne par \`diag/generer.diag.test.ts\` (ne pas modifier à la main). */\nexport const PRESTATIONS: Readonly<Record<string, ScenePlan>> = ${JSON.stringify(out)};\n`;
  fs.writeFileSync(file, body);
});
