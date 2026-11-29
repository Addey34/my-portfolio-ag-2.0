import { expect, it } from 'vitest';
import { Group, PointLight, Scene, Vector3 } from 'three';
import { GalaxySignature } from './GalaxySignature';

it('garde les mêmes positions et intensités artistiques avec un inventaire lumineux stable', () => {
  const scene = new Scene(),
    sculpture = new Group();
  sculpture.position.set(1, 2, -3);
  sculpture.rotation.y = 0.4;
  sculpture.scale.setScalar(0.7);
  scene.add(sculpture);
  const signature = new GalaxySignature();
  signature.attachLighting(scene);
  signature.install(sculpture);
  signature.update(1, 0, true, false);
  signature.syncLighting();
  const lights = scene.children.filter(
    (node): node is PointLight => node instanceof PointLight
  );
  expect(lights).toHaveLength(2);
  expect(lights[0].intensity).toBe(24);
  expect(lights[1].intensity).toBe(16);
  expect(
    lights[0].position.distanceTo(
      sculpture.localToWorld(new Vector3(-2, 2.7, 3.6))
    )
  ).toBeLessThan(1e-9);
  expect(
    lights[1].position.distanceTo(
      sculpture.localToWorld(new Vector3(2.8, 0.7, -2))
    )
  ).toBeLessThan(1e-9);
  signature.update(0, 0, true, false);
  sculpture.visible = false;
  const visible: PointLight[] = [];
  scene.traverseVisible((node) => {
    if (node instanceof PointLight) visible.push(node);
  });
  expect(visible).toHaveLength(2);
  expect(visible.map((light) => light.intensity)).toEqual([0, 0]);
  signature.dispose();
  expect(lights.every((light) => light.parent === null)).toBe(true);
});
