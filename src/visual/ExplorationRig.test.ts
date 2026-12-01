import { afterEach, expect, it, vi } from 'vitest';
import { Group } from 'three';
import { ExplorationRig } from './ExplorationRig';
import { ExplorationModel } from './explorationState';

afterEach(() => vi.unstubAllGlobals());

for (const kind of ['galaxy', 'ludora', 'magnotes'] as const) {
  it(`borne la sélection et rend la pose au récit pour ${kind}`, () => {
    const world = new Group();
    const root = new Group();
    const parts = [new Group(), new Group(), new Group()];
    parts[2].position.set(1, 2, 3);
    root.add(...parts);
    world.add(root);
    const rig = new ExplorationRig(world);
    const model = new ExplorationModel();
    rig.installProduct(kind, root, [parts[0], undefined, parts[2]]);
    expect(rig.ready(kind)).toBe(false);
    rig.installProduct(kind, root, parts);
    model.enter(kind);
    model.beginGesture();
    model.set({ selected: 8, amount: 2 });
    expect(model.state.selected).toBe(2);
    expect(model.state.amount).toBe(1);
    rig.apply(model.state, kind, 412, 839, 16, true);
    expect(parts[2].position.toArray()).not.toEqual([1, 2, 3]);
    model.endGesture(true);
    expect(model.state).toMatchObject({
      selected: 0,
      amount: 0,
      dragging: false,
    });
    rig.restore();
    expect(parts[2].position.toArray()).toEqual([1, 2, 3]);
    expect(parts[2].scale.toArray()).toEqual([1, 1, 1]);
    rig.dispose();
  });
}

it('préserve la pose d’une lettre chargée pendant l’exploration du cube', () => {
  // Le registre et les transformations n'exigent ni DOM réel ni renderer WebGL.
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
  });
  const world = new Group();
  const cube = new Group();
  const parts = Array.from({ length: 4 }, () => new Group());
  cube.add(...parts);
  world.add(cube);
  const rig = new ExplorationRig(world);
  rig.installCube(cube, parts);
  const model = new ExplorationModel();
  model.enter('stack');
  rig.apply(model.state, 'stack', 412, 839, 16, true);

  const root = new Group();
  root.position.set(2, 3, 4);
  const letter = new Group();
  letter.name = 'LETTER__letter_pivot';
  root.add(letter);
  world.add(root);
  rig.installLetter(root);
  // Le prochain rendu restaure aussi les nœuds arrivés depuis le précédent.
  rig.restore();
  expect(root.position.toArray()).toEqual([2, 3, 4]);
  expect(letter.scale.toArray()).toEqual([1, 1, 1]);
  expect(
    root.getObjectByName('EXPLORATION / letter hinge')?.scale.toArray()
  ).toEqual([1, 1, 1]);
  const paper = root.getObjectByName('EXPLORATION / engraved correspondence');
  expect(paper?.scale.toArray()).toEqual([1, 1, 1]);
  expect(paper?.visible).toBe(false);
  rig.dispose();
});
