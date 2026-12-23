import { describe, expect, it } from 'vitest';
import { FrameGovernor, QUALITY_LEVELS } from './FrameGovernor';

/** Joue `seconds` secondes de tics ; `cost` donne la durée d'un tic selon le palier. */
function play(
  governor: FrameGovernor,
  start: number,
  seconds: number,
  cost: (level: number, index: number) => number,
  active = true
) {
  let now = start;
  let drawn = 0;
  for (let i = 0; now < start + seconds * 1000; i++) {
    now += cost(governor.level, i);
    if (governor.tick(now, active)) drawn += 1;
  }
  return { now, rate: drawn / seconds };
}

describe('FrameGovernor', () => {
  it.each([
    [60, 60],
    [90, 90],
    [120, 60],
    [144, 72],
    [240, 60],
  ])('écran %i Hz : environ %i images par seconde en activité', (hz, rate) => {
    const governor = new FrameGovernor();
    const { now } = play(governor, 1, 3, () => 1000 / hz);
    expect(play(governor, now, 2, () => 1000 / hz).rate).toBeCloseTo(
      rate,
      -0.5
    );
    expect(governor.scale).toBe(1);
  });

  it('passe à demi-cadence quelques secondes après la dernière activité', () => {
    const governor = new FrameGovernor();
    const { now } = play(governor, 1, 2, () => 1000 / 60);
    const settling = play(governor, now, 3, () => 1000 / 60, false);
    expect(settling.rate).toBeGreaterThan(55);
    const waiting = play(governor, settling.now, 2, () => 1000 / 60, false);
    const rest = play(governor, waiting.now, 3, () => 1000 / 60, false);
    expect(rest.rate).toBeCloseTo(30, -0.5);
  });

  it('baisse la définition jusqu’au palier qui tient la cadence, puis s’y tient', () => {
    const governor = new FrameGovernor();
    // Coût proportionnel au nombre de pixels, arrondi au rafraîchissement suivant.
    const cost = (level: number) =>
      Math.ceil((30 * QUALITY_LEVELS[level] ** 2) / 16.67) * 16.67;
    const { now } = play(governor, 1, 12, cost);
    expect(governor.scale).toBe(0.64);
    play(governor, now, 6, cost);
    expect(governor.scale).toBe(0.64);
  });

  it('ne retente la haute définition qu’une fois', () => {
    const governor = new FrameGovernor();
    let ups = 0;
    let previous = 0;
    play(governor, 1, 120, (level) => {
      if (level < previous) ups += 1;
      previous = level;
      return level < 1 ? 33.3 : 16.67;
    });
    expect(ups).toBe(1);
    expect(governor.level).toBe(1);
  });

  it('rétablit la définition si elle n’était pas en cause (économie d’énergie)', () => {
    const governor = new FrameGovernor();
    play(governor, 1, 20, () => 33.3);
    expect(governor.scale).toBe(1);
    expect(governor.refresh).toBeCloseTo(33.3);
  });

  it('ignore les pauses isolées et les retours d’onglet', () => {
    const governor = new FrameGovernor();
    play(governor, 1, 20, (_level, i) => (i % 40 === 39 ? 180 : 16.67));
    expect(governor.scale).toBe(1);
    play(governor, 21000, 20, (_level, i) => (i % 30 === 29 ? 2000 : 16.67));
    expect(governor.scale).toBe(1);
  });

  it('économie : demi-cadence, même en activité', () => {
    const governor = new FrameGovernor(true);
    expect(play(governor, 1, 3, () => 1000 / 60).rate).toBeCloseTo(30, -0.5);
  });
});
