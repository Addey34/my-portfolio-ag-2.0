import { describe, expect, it } from 'vitest';
import {
  handoffVisibility,
  writeHandoff,
  type HandoffFrame,
} from './cinematicHandoff';

describe('raccords cinématographiques réversibles', () => {
  for (const kind of ['selection-galaxy', 'studies-contact'] as const) {
    it(`${kind} conserve ses extrémités et ne dépend pas du trajet précédent`, () => {
      const frame: HandoffFrame = {
        out: 0,
        incoming: 0,
        arc: 0,
        spread: 0,
        fold: 0,
      };
      for (const index of [0, 1, 2]) {
        writeHandoff(frame, kind, 0, index);
        expect([frame.out, frame.incoming]).toEqual([0, 0]);
        writeHandoff(frame, kind, 0.53, index);
        const middle = { ...frame };
        writeHandoff(frame, kind, 1, index);
        expect([frame.out, frame.incoming, frame.fold]).toEqual([1, 1, 0]);
        writeHandoff(frame, kind, 0.53, index);
        expect(frame).toEqual(middle);
        writeHandoff(frame, kind, -1, index);
        expect([frame.out, frame.incoming]).toEqual([0, 0]);
      }
    });
  }
  it('organise un chevauchement lisible sans masquer les deux objets à la fois', () => {
    for (let p = 0; p <= 1; p += 0.01)
      expect(
        Math.max(handoffVisibility(p, false), handoffVisibility(p, true))
      ).toBeGreaterThan(0.6);
    expect(handoffVisibility(0, true)).toBe(0);
    expect(handoffVisibility(1, false)).toBe(0);
  });
});
