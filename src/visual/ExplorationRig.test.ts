import { afterEach, expect, it, vi } from 'vitest';
import { Group } from 'three';
import { ExplorationRig } from './ExplorationRig';
import { ExplorationModel } from './explorationState';

afterEach(() => vi.unstubAllGlobals());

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
