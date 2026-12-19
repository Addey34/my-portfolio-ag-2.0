import { it } from 'vitest';

// Outil de diagnostic local : DIAG=1 npx vitest run <ce fichier> --silent=false --reporter=verbose
// Coût de planification : à froid (sans plan) contre plans précalculés, par réalisation.
it.skipIf(!process.env.DIAG)('coût', async () => {
  const { LAYOUTS, COMPACT_LAYOUTS } = await import('../layouts');
  const { SCRIPTS } = await import('./r5');
  const { compile } = await import('../constructeur');
  const { PLANS } = await import('../plans.generated');
  compile(SCRIPTS[0], PLANS.web); // échauffement du JIT
  for (const s of SCRIPTS) {
    const t0 = performance.now();
    compile(s);
    const cold = performance.now() - t0;
    const t1 = performance.now();
    compile(s, PLANS[s.id]);
    const warm = performance.now() - t1;
    console.log(
      'COUT',
      s.id,
      'sans plan',
      cold.toFixed(0),
      'ms ; avec plan',
      warm.toFixed(0),
      'ms'
    );
  }
  const t = performance.now();
  for (let i = 0; i < 4; i += 1) void LAYOUTS[i];
  console.log(
    'COUT grandes (lazy + plan)',
    (performance.now() - t).toFixed(0),
    'ms'
  );
  const t2 = performance.now();
  for (let i = 0; i < 4; i += 1) void COMPACT_LAYOUTS[i];
  console.log(
    'COUT portrait (lazy + plan)',
    (performance.now() - t2).toFixed(0),
    'ms'
  );
});
