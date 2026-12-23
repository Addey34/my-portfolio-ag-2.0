import { describe, expect, it } from 'vitest';
import { STILL, gestureAt, type Gesture } from './gestures';
import {
  PIECE_IDS,
  presenceScale,
  storyAt,
  type PieceId,
  type StoryTops,
} from './story';

const VIEWPORT = 900;
const END = 16500;
const AXES = Object.keys(STILL) as (keyof Gesture)[];
const tops: StoryTops = Object.fromEntries(
  PIECE_IDS.filter((id) => id !== 'top').map((id, i) => [id, 900 + i * 1500])
);
const at = (scrollY: number, animated = true) =>
  storyAt({ scrollY, viewport: VIEWPORT, tops, animated });

describe('gestes des passages', () => {
  it('laisse la pose d’auteur intacte à la lecture et en mouvement réduit', () => {
    for (const [id, top] of Object.entries(tops))
      for (const y of [top! - 0.17 * VIEWPORT, top!, top! + 200]) {
        expect(at(y).piece).toBe(id);
        expect(gestureAt(at(y))).toEqual(STILL);
      }
    for (let y = 0; y < END; y += 40)
      expect(gestureAt(at(y, false))).toEqual(STILL);
  });

  it('ne pousse jamais une sculpture vers la colonne de lecture', () => {
    for (let y = 0; y < END; y += 5)
      expect(gestureAt(at(y)).x).toBeGreaterThanOrEqual(0);
  });

  it('ne casse le mouvement qu’au changement de pièce, à taille minimale', () => {
    let previous = at(0);
    for (let y = 1; y < END; y += 1) {
      const now = at(y);
      if (now.piece === previous.piece) {
        const before = gestureAt(previous);
        const after = gestureAt(now);
        for (const axis of AXES)
          expect(Math.abs(after[axis] - before[axis])).toBeLessThan(0.06);
      } else expect(presenceScale(now.phase)).toBeLessThan(0.04);
      previous = now;
    }
  });

  it('donne à chaque passage un geste qui n’appartient qu’à lui', () => {
    const seen = new Set<string>();
    let previous: PieceId = 'top';
    let leaving = STILL;
    for (let y = 0; y < END; y += 1) {
      const story = at(y);
      const gesture = gestureAt(story);
      if (story.piece !== previous) {
        // Les axes engagés juste avant puis juste après la coupe, avec leur sens.
        const shape = [leaving, gesture].map((g) =>
          AXES.map((axis) => Math.sign(Math.round(g[axis] * 5))).join()
        );
        expect(shape.join(' ')).toMatch(/1/);
        seen.add(shape.join(' '));
        previous = story.piece;
      }
      leaving = gesture;
    }
    expect(seen.size).toBe(PIECE_IDS.length - 1);
  });
});
