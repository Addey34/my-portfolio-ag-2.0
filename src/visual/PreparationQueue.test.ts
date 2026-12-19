import { describe, expect, it } from 'vitest';
import { PreparationQueue } from './PreparationQueue';

const flush = async () => {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
};
describe('PreparationQueue', () => {
  it('diffère la pièce suivante pendant le geste sans bloquer la scène demandée', async () => {
    const queue = new PreparationQueue(() => 0);
    const seen: string[] = [];
    queue.enqueue({
      key: 'clock',
      scene: 'identity',
      idleOnly: true,
      run: () => {
        seen.push('clock');
      },
    });
    queue.enqueue({
      key: 'active',
      scene: 'identity',
      run: () => {
        seen.push('active');
      },
    });
    queue.tick(2000, 'identity', true);
    await flush();
    queue.tick(2016, 'identity', true);
    expect(seen).toEqual(['active']);
    for (let t = 2032; t < 2300; t += 16) queue.tick(t, 'identity', false);
    expect(seen).toEqual(['active', 'clock']);
  });
  it('ne laisse pas le premier affichage critique attendre la fin du scroll', async () => {
    const queue = new PreparationQueue(() => 0);
    let prepared = false;
    queue.enqueue({
      key: 'hero',
      run: () => {
        prepared = true;
      },
    });
    queue.tick(1, 'identity', true);
    await flush();
    expect(prepared).toBe(true);
  });
  it('inclut la sélection des réalisations dans la priorité narrative', async () => {
    const queue = new PreparationQueue(() => 0);
    const seen: string[] = [];
    queue.enqueue({
      key: 'galaxy',
      scene: 'galaxy',
      run: () => {
        seen.push('galaxy');
      },
    });
    queue.enqueue({
      key: 'selection',
      scene: 'selection',
      run: () => {
        seen.push('selection');
      },
    });
    queue.tick(1, 'solutions', false);
    await flush();
    expect(seen).toEqual(['selection']);
  });
  it('signale le repos après le dernier travail, sans sondage périodique', async () => {
    let idle = 0;
    const queue = new PreparationQueue(
      () => 0,
      () => {
        idle++;
      }
    );
    queue.enqueue({ key: 'unique', run: () => {} });
    queue.tick(1, 'identity', false);
    await flush();
    expect(idle).toBe(1);
    for (let time = 17; time < 1000; time += 16)
      queue.tick(time, 'identity', false);
    expect(idle).toBe(1);
  });
  it('ne confond pas une faible cadence constante avec une succession infinie de pics', async () => {
    let ran = false;
    const queue = new PreparationQueue(() => 0);
    queue.tick(1, 'contact', false);
    queue.enqueue({
      key: 'lettre',
      scene: 'contact',
      run: () => {
        ran = true;
      },
    });
    for (let time = 101; time < 2500; time += 100)
      queue.tick(time, 'contact', false);
    await flush();
    expect(ran).toBe(true);
  });
  it('déduplique et privilégie le chapitre courant puis le prochain', async () => {
    const queue = new PreparationQueue(() => 0);
    const seen: string[] = [];
    queue.enqueue({
      key: 'cube',
      scene: 'stack',
      run: () => {
        seen.push('ancien');
      },
    });
    queue.enqueue({
      key: 'cube',
      scene: 'stack',
      run: () => {
        seen.push('cube');
      },
    });
    queue.enqueue({
      key: 'lettre',
      scene: 'contact',
      run: () => {
        seen.push('lettre');
      },
    });
    queue.enqueue({
      key: 'solution',
      scene: 'solutions',
      run: () => {
        seen.push('solution');
      },
    });
    queue.tick(1, 'stack', false);
    await flush();
    queue.tick(17, 'stack', false);
    await flush();
    expect(seen).toEqual(['cube', 'solution']);
    expect(queue.pending).toBe(1);
  });
  it('repriorise après une navigation rapide sans exécuter la sélection périmée', async () => {
    const queue = new PreparationQueue(() => 0);
    const seen: string[] = [];
    queue.enqueue({
      key: 'stack',
      scene: 'stack',
      run: () => {
        seen.push('stack');
      },
    });
    queue.enqueue({
      key: 'contact',
      scene: 'contact',
      run: () => {
        seen.push('contact');
      },
    });
    queue.tick(1, 'stack', true);
    queue.tick(17, 'contact', true);
    for (let time = 33; time < 230; time += 16)
      queue.tick(time, 'contact', false);
    await flush();
    expect(seen).toEqual(['contact']);
  });
  it('sérialise les opérations asynchrones et ne force pas le fond pendant un geste', async () => {
    const queue = new PreparationQueue(() => 0);
    let finish!: () => void;
    const seen: string[] = [];
    queue.enqueue({
      key: 'compile',
      run: () =>
        new Promise<void>((resolve) => {
          finish = resolve;
          seen.push('compile');
        }),
    });
    queue.enqueue({
      key: 'fond',
      scene: 'contact',
      run: () => {
        seen.push('fond');
      },
    });
    queue.tick(1, 'stack', false);
    for (let time = 17; time < 5000; time += 16)
      queue.tick(time, 'stack', true);
    expect(seen).toEqual(['compile']);
    finish();
    await flush();
    queue.tick(5001, 'stack', true);
    expect(seen).toEqual(['compile']);
  });
  it('évite la famine du chapitre demandé, sans échéance pour les ressources lointaines', async () => {
    const queue = new PreparationQueue(() => 0);
    let ran = false;
    queue.enqueue({
      key: 'lettre',
      scene: 'contact',
      run: () => {
        ran = true;
      },
    });
    for (let time = 1; time < 1600; time += 16)
      queue.tick(time, 'contact', true);
    await flush();
    expect(ran).toBe(true);
  });
  it('respecte la suspension et la destruction même après une résolution tardive', async () => {
    const queue = new PreparationQueue(() => 0);
    let ran = 0;
    queue.enqueue({
      key: 'cube',
      run: () => {
        ran++;
      },
    });
    queue.tick(1, 'stack', false, true);
    expect(ran).toBe(0);
    queue.destroy();
    queue.enqueue({
      key: 'tardif',
      run: () => {
        ran++;
      },
    });
    queue.tick(17, 'stack', false);
    expect(ran).toBe(0);
    expect(queue.pending).toBe(0);
  });
  it('annule une file sans laisser sa promesse ancienne débloquer le travail nouveau', async () => {
    const queue = new PreparationQueue(() => 0);
    let old!: () => void, current!: () => void;
    queue.enqueue({
      key: 'ancien',
      run: () =>
        new Promise<void>((resolve) => {
          old = resolve;
        }),
    });
    queue.tick(1, 'identity', false);
    queue.clear();
    queue.enqueue({
      key: 'nouveau',
      run: () =>
        new Promise<void>((resolve) => {
          current = resolve;
        }),
    });
    queue.tick(17, 'identity', false);
    old();
    await flush();
    expect(queue.pending).toBe(1);
    current();
    await flush();
    expect(queue.pending).toBe(0);
  });
});
