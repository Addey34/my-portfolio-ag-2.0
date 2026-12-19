import { describe, expect, it } from 'vitest';
import { journeyProgress } from './journeyTimeline';

const sections = { introTop: 900, stackTop: 2300, offersTop: 3900 };
const at = (y: number) => journeyProgress(y, 900, sections);

describe('journeyProgress', () => {
  it('reste au Hero tant que l’Approche n’est pas entrée', () => {
    expect(at(0).journey).toBe(0);
    expect(at(100).journey).toBe(0);
  });

  it('atteint chaque chapitre avant que son titre ne monte et s’y stabilise', () => {
    expect(at(900 - 0.22 * 900).journey).toBeCloseTo(1, 6);
    expect(at(1500).journey).toBeCloseTo(1, 6);
    expect(at(2300 - 0.22 * 900).journey).toBeCloseTo(2, 6);
    expect(at(3000).journey).toBeCloseTo(2, 6);
  });

  it('est continu et monotone au défilement (donc réversible)', () => {
    let previous = -1;
    for (let y = 0; y < 3600; y += 25) {
      const { journey } = at(y);
      expect(journey).toBeGreaterThanOrEqual(previous - 1e-9);
      previous = journey;
    }
  });

  it('ne replie la Stack que vers Solutions', () => {
    expect(at(3000).exit).toBe(0);
    expect(at(3900).exit).toBeCloseTo(1, 6);
    expect(at(3600).exit).toBeGreaterThan(0);
  });
});
