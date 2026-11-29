import { expect, it } from 'vitest';
import { Group, Mesh } from 'three';
import { initialPreparation } from './initialPreparation';

it('priorise la hiérarchie visible et garde les objets futurs sans muter leurs poses', () => {
  const visible = new Mesh(),
    hidden = new Mesh(),
    parent = new Group();
  parent.visible = false;
  parent.add(hidden);
  hidden.position.set(1, 2, 3);
  const before = hidden.position.toArray();
  const result = initialPreparation([visible, hidden], new Set());
  expect(result.foreground).toEqual([visible]);
  expect(result.background).toEqual([hidden]);
  expect(hidden.parent).toBe(parent);
  expect(hidden.position.toArray()).toEqual(before);
});

it('exclut les descendants des prototypes remplacés, même sous un parent masqué', () => {
  const prototype = new Group(),
    nested = new Group(),
    mesh = new Mesh();
  prototype.visible = false;
  prototype.add(nested);
  nested.add(mesh);
  expect(initialPreparation([mesh], new Set([prototype]))).toEqual({
    foreground: [],
    background: [],
  });
});
