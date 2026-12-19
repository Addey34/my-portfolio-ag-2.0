import { describe, expect, it } from 'vitest';
import {
  RETRACT_MS,
  choose,
  finish,
  isBusy,
  newMachine,
  step,
  type Machine,
} from './shapeMachine';

const duration = (): number => 8000;
const run = (m: Machine, ms: number, animated = true, build = 1): void => {
  for (let t = 0; t < ms; t += 16) step(m, 16, animated, build, duration);
};
const built = (): Machine => {
  const m = newMachine();
  run(m, 9000);
  return m;
};

describe('enchaînement des constructions', () => {
  it('construit la première prestation à l’arrivée, puis se repose', () => {
    const m = newMachine();
    expect(isBusy(m, 1)).toBe(true);
    run(m, 9000);
    expect(m.state.wa).toBe(1);
    expect(isBusy(m, 1)).toBe(false);
  });

  it('ne démarre rien seul une fois la construction finie', () => {
    const m = built();
    run(m, 20000);
    expect(m.state).toEqual({ a: 0, b: 0, k: 0, wa: 1, wb: 1 });
  });

  it('un choix défait, échange la matière puis construit la nouvelle prestation', () => {
    const m = built();
    choose(m, 2, false);
    run(m, RETRACT_MS + 200);
    expect(m.state.wa).toBe(0);
    expect(m.state.b).toBe(2);
    run(m, 9000);
    expect(m.state).toEqual({ a: 2, b: 2, k: 0, wa: 1, wb: 1 });
  });

  it('un nouveau choix en cours de construction réoriente aussitôt, sans file d’attente', () => {
    const m = built();
    choose(m, 1, false);
    run(m, RETRACT_MS + 600);
    run(m, 3000);
    const mid = m.state.wa;
    expect(mid).toBeGreaterThan(0.2);
    expect(mid).toBeLessThan(0.8);
    choose(m, 3, false);
    run(m, 160);
    // La construction recule dès les premières images, de là où elle en était.
    expect(m.state.wa).toBeLessThan(mid);
    run(m, 12000);
    expect(m.state).toEqual({ a: 3, b: 3, k: 0, wa: 1, wb: 1 });
  });

  it('revenir à la prestation en cours pendant le repli reprend la construction sans repartir de zéro', () => {
    const m = built();
    choose(m, 1, false);
    run(m, 500);
    const retracted = m.state.wa;
    expect(retracted).toBeLessThan(1);
    choose(m, 0, false);
    run(m, 100);
    expect(m.state.wa).toBeGreaterThan(retracted - 0.01);
    run(m, 9000);
    expect(m.state).toEqual({ a: 0, b: 0, k: 0, wa: 1, wb: 1 });
  });

  it('rejouer la prestation affichée la défait puis la reconstruit', () => {
    const m = built();
    choose(m, 0, true);
    run(m, 600);
    expect(m.state.wa).toBeLessThan(0.7);
    run(m, 12000);
    expect(m.state.wa).toBe(1);
    expect(m.rebuild).toBe(false);
  });

  it('l’accès direct mène vite à la pose finale, y compris pendant un repli', () => {
    const m = built();
    choose(m, 3, false);
    run(m, 400);
    finish(m);
    run(m, 3200);
    expect(m.state).toEqual({ a: 3, b: 3, k: 0, wa: 1, wb: 1 });
    expect(m.skip).toBe(false);
  });

  it('un nouveau choix annule l’accès direct précédent', () => {
    const m = built();
    choose(m, 1, false);
    finish(m);
    choose(m, 2, false);
    expect(m.skip).toBe(false);
  });

  it('mouvement réduit : la prestation voulue est montrée terminée, tout de suite', () => {
    const m = newMachine();
    choose(m, 3, false);
    run(m, 16, false);
    expect(m.state).toEqual({ a: 3, b: 3, k: 0, wa: 1, wb: 1 });
    expect(isBusy(m, 1)).toBe(false);
  });

  it('ramène un indice hors bornes dans les quatre prestations', () => {
    const m = newMachine();
    choose(m, 5, false);
    expect(m.goal).toBe(1);
    choose(m, -1, false);
    expect(m.goal).toBe(3);
  });

  it('est déterministe : mêmes entrées, mêmes états', () => {
    const play = (): Machine => {
      const m = built();
      choose(m, 2, false);
      run(m, 3000);
      choose(m, 1, false);
      run(m, 5000);
      return m;
    };
    expect(play().state).toEqual(play().state);
  });
});
