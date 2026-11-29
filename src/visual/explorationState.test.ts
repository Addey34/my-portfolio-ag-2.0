import { describe, expect, it } from 'vitest';
import { ExplorationModel, letterOpening } from './explorationState';

describe('exploration volontaire', () => {
  it('borne les commandes et oublie toute pose en quittant le cabinet', () => {
    const model = new ExplorationModel();
    model.enter('stack');
    model.set({ selected: 8, amount: 2, turn: -8 });
    expect(model.state).toMatchObject({ selected: 3, amount: 1, turn: -2.4 });
    model.exit();
    model.enter('contact');
    expect(model.state).toMatchObject({
      kind: 'contact',
      selected: 0,
      amount: 0,
      turn: 0,
      dragging: false,
    });
    model.set({ selected: 2, amount: Number.NaN });
    expect(model.state.selected).toBe(0);
    expect(model.state.amount).toBe(0);
  });
  it('annule un geste interrompu, y compris la sélection prise au toucher', () => {
    const model = new ExplorationModel();
    model.enter('stack');
    model.set({ amount: 0.4 });
    model.beginGesture();
    model.set({ selected: 2, amount: 0.9, turn: 1.2 });
    model.endGesture(true);
    expect(model.state).toMatchObject({
      selected: 0,
      amount: 0.4,
      turn: 0,
      dragging: false,
    });
  });
  it('valide le geste sans conserver de point de reprise après une sortie', () => {
    const model = new ExplorationModel();
    model.enter('contact');
    model.beginGesture();
    model.set({ amount: 0.8 });
    model.endGesture();
    expect(model.state.amount).toBe(0.8);
    model.exit();
    model.endGesture(true);
    expect(model.state).toMatchObject({ kind: null, amount: 0 });
  });
  it('ne soulève le rabat et la feuille qu’après la libération du sceau', () => {
    expect(letterOpening(0)).toEqual({ seal: 0, flap: 0, paper: 0 });
    expect(letterOpening(0.15).flap).toBe(0);
    expect(letterOpening(0.3).seal).toBe(1);
    expect(letterOpening(0.3).paper).toBe(0);
    expect(letterOpening(1)).toEqual({ seal: 1, flap: 1, paper: 1 });
  });
});
