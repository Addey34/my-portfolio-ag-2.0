import { it } from 'vitest';
import { OUVRAGES, varianteIndex } from '../gestes/registre';

// DIAG=1 : première graine de chaque combinaison de variantes (bit i = ouvrage B de la prestation i).
it.skipIf(!process.env.DIAG)('graines par combinaison', () => {
  const found: number[] = [];
  for (
    let seed = 0;
    seed < 5000 && found.filter((f) => f !== undefined).length < 16;
    seed += 1
  ) {
    let combo = 0;
    OUVRAGES.forEach((o, i) => {
      combo |= varianteIndex(seed, o.id, o.variants.length) << i;
    });
    found[combo] ??= seed;
  }
  console.log('GRAINES', JSON.stringify(found));
});
