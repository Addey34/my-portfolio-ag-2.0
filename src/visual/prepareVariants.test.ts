import { expect, it } from 'vitest';
import {
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Scene,
  WebGLRenderTarget,
  type WebGLRenderer,
  type Object3D,
} from 'three';
import { prepareVariants } from './prepareVariants';

it('préserve une variante mixte courante en plus des deux états homogènes', async () => {
  const scene = new Scene(),
    linear = new WebGLRenderTarget(1, 1);
  const a = new MeshBasicMaterial(),
    b = new MeshBasicMaterial({ transparent: true });
  let target: ReturnType<WebGLRenderer['getRenderTarget']> = null;
  const seen: boolean[][] = [];
  await prepareVariants(
    {
      getRenderTarget: () => target,
      setRenderTarget: (value) => {
        target = value;
      },
      compileAsync: async () => {
        seen.push([a.transparent, b.transparent]);
        return scene;
      },
    },
    new PerspectiveCamera(),
    scene,
    [],
    linear,
    [a, b],
    () => true
  );
  expect(seen).toEqual([
    [false, true],
    [false, true],
    [true, true],
    [true, true],
    [false, false],
    [false, false],
  ]);
  expect([a.transparent, b.transparent]).toEqual([false, true]);
  linear.dispose();
});

it('prépare les sorties écran/linéaire et les deux états du fondu sans réattacher le modèle', async () => {
  const material = new MeshBasicMaterial();
  const mesh = new Mesh(undefined, material);
  const scene = new Scene();
  scene.add(mesh);
  const linear = new WebGLRenderTarget(1, 1);
  let target: ReturnType<WebGLRenderer['getRenderTarget']> = null;
  const seen: [boolean, boolean][] = [];
  await prepareVariants(
    {
      getRenderTarget: () => target,
      setRenderTarget: (next) => {
        target = next;
      },
      compileAsync: async () => {
        seen.push([target === linear, material.transparent]);
        return scene;
      },
    },
    new PerspectiveCamera(),
    scene,
    [mesh],
    linear,
    [material],
    () => true
  );
  expect(seen).toEqual([
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ]);
  expect(material.transparent).toBe(false);
  expect(target).toBeNull();
  expect(mesh.parent).toBe(scene);
  linear.dispose();
});

it('restaure la cible dès le retour synchrone de compileAsync, avant sa résolution', async () => {
  const scene = new Scene(),
    linear = new WebGLRenderTarget(1, 1);
  let target: ReturnType<WebGLRenderer['getRenderTarget']> = linear;
  let finish!: (value: Object3D) => void;
  let valid = true;
  const pending = prepareVariants(
    {
      getRenderTarget: () => target,
      setRenderTarget: (next) => {
        target = next;
      },
      compileAsync: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    },
    new PerspectiveCamera(),
    scene,
    [],
    linear,
    [],
    () => valid
  );
  expect(target).toBe(linear);
  valid = false;
  finish(scene);
  await pending;
  expect(target).toBe(linear);
  linear.dispose();
});

it('restaure les états même quand le pilote refuse une compilation', async () => {
  const material = new MeshBasicMaterial();
  const scene = new Scene(),
    linear = new WebGLRenderTarget(1, 1);
  let target: ReturnType<WebGLRenderer['getRenderTarget']> = null,
    calls = 0;
  const pending = prepareVariants(
    {
      getRenderTarget: () => target,
      setRenderTarget: (next) => {
        target = next;
      },
      compileAsync: async () => {
        if (++calls === 3) throw Error('pilote');
        return scene;
      },
    },
    new PerspectiveCamera(),
    scene,
    [],
    linear,
    [material],
    () => true
  );
  await expect(pending).rejects.toThrow('pilote');
  expect(target).toBeNull();
  expect(material.transparent).toBe(false);
  linear.dispose();
});
