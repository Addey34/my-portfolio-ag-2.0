import { afterEach, describe, expect, it } from 'vitest';
import { fixerGraine, graineDeVisite } from './graine';
import { OUVRAGES, varianteIndex } from './registre';
import { compose } from './compose';
import { newXf } from '../xf';
import type { ScenePlan } from './compose';

/**
 * PORT-3D-SOLUTIONS-001-R10 — variabilité procédurale : choix stable, reproductible, références intactes.
 */
afterEach(() => fixerGraine(null));

describe('choix des variantes', () => {
  it('la graine 0 donne toujours les constructions de référence (variante 0)', () => {
    for (const o of OUVRAGES)
      expect(varianteIndex(0, o.id, o.variants.length)).toBe(0);
  });

  it('une même graine donne toujours le même choix (rejeu exact), sans état caché', () => {
    for (const seed of [1, 7, 12345, 0x7ffffffe])
      for (const o of OUVRAGES) {
        const a = varianteIndex(seed, o.id, o.variants.length);
        expect(varianteIndex(seed, o.id, o.variants.length)).toBe(a);
        expect(a).toBeGreaterThanOrEqual(0);
        expect(a).toBeLessThan(o.variants.length);
      }
  });

  it('les graines non nulles couvrent toutes les variantes de chaque prestation', () => {
    for (const o of OUVRAGES) {
      const vus = new Set<number>();
      for (let seed = 1; seed < 200; seed += 1)
        vus.add(varianteIndex(seed, o.id, o.variants.length));
      expect(vus.size, o.id).toBe(o.variants.length);
    }
  });

  it('la graine de visite est fixée une fois : aucun changement entre deux lectures', () => {
    fixerGraine(null);
    const a = graineDeVisite();
    for (let i = 0; i < 20; i += 1) expect(graineDeVisite()).toBe(a);
  });

  it('chaque variante a un plan figé, distinct des autres et de même nature (grande et étroite)', () => {
    for (const o of OUVRAGES) {
      const keys = new Set<string>();
      for (const v of o.variants) {
        expect(v.planWide, v.key).toBeDefined();
        expect(v.planNarrow, `${v.key}-compact`).toBeDefined();
        keys.add(JSON.stringify(v.planWide));
      }
      expect(keys.size, o.id).toBe(o.variants.length);
    }
  });

  it('le rejeu est exact : la même variante recomposée donne les mêmes poses à tout avancement', () => {
    const a = newXf();
    const b = newXf();
    for (const o of OUVRAGES)
      for (const v of o.variants) {
        const un = compose(v.wide, v.planWide as ScenePlan);
        const deux = compose(v.wide, v.planWide as ScenePlan);
        for (const kind of ['g', 'a', 'o', 'pods', 'core'] as const)
          un[kind].forEach((place, i) => {
            for (let w = 0; w <= 1; w += 0.05) {
              place(1.3, a, w);
              deux[kind][i](1.3, b, w);
              expect(b, `${v.key} ${kind}${i} w=${w}`).toEqual(a);
            }
          });
      }
  });

  it('toutes les variantes d’une prestation partagent la même semelle (points de raccord communs)', () => {
    for (const o of OUVRAGES) {
      const [ref, ...autres] = o.variants;
      for (const v of autres) {
        expect(v.wide.pieces[0].seat, v.key).toEqual(ref.wide.pieces[0].seat);
        expect(v.wide.pieces[0].size, v.key).toEqual(ref.wide.pieces[0].size);
        expect(v.wide.pieces[0].slot, v.key).toBe(ref.wide.pieces[0].slot);
      }
    }
  });
});
