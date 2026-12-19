import { describe, expect, it } from 'vitest';
import { compile } from './constructeur';
import { COMPACT_SCRIPTS, SCRIPTS } from './diag/r5';
import { PLANS } from './plans.generated';

/**
 * Les plans précalculés (`plans.generated.ts`) doivent être exactement ceux que
 * le moteur produirait aujourd'hui : sinon la planification a changé sans que le
 * fichier soit régénéré (`GEN=1 npx vitest run .../diag/plans.diag.test.ts`).
 */
const CASES = [
  ...SCRIPTS.map((s, i) => ({ key: s.id, script: SCRIPTS[i] })),
  ...SCRIPTS.map((s, i) => ({
    key: `${s.id}-compact`,
    script: COMPACT_SCRIPTS[i],
  })),
];

describe('plans précalculés', () => {
  for (const { key, script } of CASES) {
    it(`${key} : le fichier généré est à jour`, () => {
      const live = compile(script).plan;
      expect(PLANS[key], 'plan manquant').toBeDefined();
      expect(PLANS[key].sig).toBeCloseTo(live.sig, 3);
      expect(PLANS[key].psi).toEqual(live.psi);
      expect(PLANS[key].theta).toEqual(live.theta);
    });

    it(`${key} : rejouer le plan redonne les mêmes poses`, () => {
      const a = compile(script);
      const b = compile(script, PLANS[key]);
      for (let k = 0; k <= 40; k += 1) {
        const w = k / 40;
        expect(b.probe(w).want, `${key} w=${w}`).toEqual(a.probe(w).want);
      }
    });

    it(`${key} : un plan d'une autre géométrie est refusé et recalculé`, () => {
      const stale = { ...PLANS[key], sig: PLANS[key].sig + 5 };
      const a = compile(script);
      const b = compile(script, stale);
      expect(b.plan.psi).toEqual(a.plan.psi);
    });
  }

  it('rejouer les plans coûte moins de 40 % de la planification à froid', () => {
    const script = SCRIPTS[2];
    compile(script, PLANS[script.id]); // échauffement
    const t0 = performance.now();
    compile(script);
    const cold = performance.now() - t0;
    const t1 = performance.now();
    compile(script, PLANS[script.id]);
    const warm = performance.now() - t1;
    expect(warm).toBeLessThan(cold * 0.4);
  });
});
