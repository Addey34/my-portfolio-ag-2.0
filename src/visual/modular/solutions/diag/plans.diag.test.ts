import { it } from 'vitest';
import fs from 'node:fs';

// Générateur des plans précalculés : GEN=1 npx vitest run <ce fichier>
// Réécrit src/visual/modular/solutions/plans.generated.ts à partir du moteur (résultat déterministe).
import { SCRIPTS, COMPACT_SCRIPTS } from './r5';
import { compile } from '../constructeur';

it.skipIf(!process.env.GEN)('génère les plans', () => {
  const entries: string[] = [];
  const add = (key: string, scripts: typeof SCRIPTS, i: number): void => {
    const plan = compile(scripts[i]).plan;
    entries.push(`  '${key}': ${JSON.stringify(plan)},`);
  };
  for (let i = 0; i < SCRIPTS.length; i += 1) add(SCRIPTS[i].id, SCRIPTS, i);
  for (let i = 0; i < COMPACT_SCRIPTS.length; i += 1)
    add(`${SCRIPTS[i].id}-compact`, COMPACT_SCRIPTS, i);
  const text = `import type { PlanTables } from './xf';

/**
 * GÉNÉRÉ — ne pas éditer à la main.
 * Régénérer : \`GEN=1 npx vitest run src/visual/modular/solutions/diag/plans.diag.test.ts\`.
 * Le test \`plans.test.ts\` échoue si ce fichier n'est plus celui que le moteur produit.
 */
export const PLANS: Readonly<Record<string, PlanTables>> = {
${entries.join('\n')}
};
`;
  fs.writeFileSync('src/visual/modular/solutions/plans.generated.ts', text);
});
