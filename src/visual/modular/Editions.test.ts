import { chronometer } from './TrioForms';
import { Finale } from './Finale';
import { Group, InstancedMesh } from 'three';
import { it, expect } from 'vitest';
import { drumArt, knowledge, indexArt } from './Editions';
import { loom } from './Island';
import { bonsai } from './Bloom';
import { gameFrames } from './ProjectForms';
import { Box3, Mesh, Vector3 } from 'three';
import { liveOf } from './magnotes/model';
it('conserve 59 index fixes et un seul index actif à chaque seconde', () => {
  const clock = chronometer();
  const batches = clock.root.children.filter(
    (node): node is InstancedMesh => node instanceof InstancedMesh
  );
  expect(batches).toHaveLength(3);
  for (let second = 0; second <= 60; second++) {
    clock.step(new Date(2026, 0, 1, 0, 0, second), false);
    expect(batches.reduce((n, batch) => n + batch.count, 0)).toBe(59);
    const active = clock.root.children.filter(
      (node) => node instanceof Mesh && node.visible && !node.matrixAutoUpdate
    );
    expect(active).toHaveLength(1);
    const point = new Vector3().setFromMatrixPosition(active[0].matrix);
    expect(point.x / Math.hypot(point.x, point.y)).toBeCloseTo(
      Math.sin((second * Math.PI) / 30)
    );
  }
});

it('anime le relief, vérifie les incidents et referme le rabat sans superposition', () => {
  const anchor = new Group();
  const finale = new Finale(anchor);
  const stage = anchor.children[0];
  const visible = () =>
    stage.children.filter((child) => child.visible).map((child) => child.name);
  expect(finale.show(0.4, 0, 0, 0, false, 300, 100, 0, 0)).toBe(false);
  const run = [{ s: 1, p: 0.2 }];
  finale.show(1, 0, 0, 0, false, 300, 100, 0, 0, run);
  expect(visible()).toEqual(['aigen-relief']);
  const prepared = finale.prepare(1);
  expect(prepared.root.visible).toBe(false);
  expect(visible()).toEqual(['aigen-relief']);
  const pixels = stage.getObjectByName('pixels');
  if (!(pixels instanceof InstancedMesh)) throw new Error('Relief absent');
  const initial = pixels.instanceMatrix.array.slice();
  run[0] = { s: 2, p: 1 };
  finale.show(1, 0, 0, 0, false, 300, 100, 0, 0, run);
  expect(pixels.instanceMatrix.array.some((x, i) => x !== initial[i])).toBe(
    true
  );
  for (const s of [2, 3, 0, 2]) {
    finale.show(1, 1, 0, 0, false, 300, 100, 0, 0, undefined, {
      s,
      active: s !== 0,
      hist: [0, 0, 1],
    });
    expect(visible()).toEqual(['siteguardian-optique']);
    expect(prepared.root.visible).toBe(true);
    expect(stage.getObjectByName('rupture')?.visible).toBe(s !== 0);
  }
  for (const seat of [0.6, 0.82, 1, 0.6]) {
    finale.show(1, 1, seat, 0, false, 300, 100, 0, 0);
    expect(visible()).toEqual(['contact-signal']);
    expect(stage.getObjectByName('AG')?.visible).toBe(seat === 1);
    const angle = stage.getObjectByName('rabat')!.rotation.x;
    if (seat === 0.82) {
      expect(angle).toBeGreaterThan(-Math.PI);
      expect(angle).toBeLessThan(0);
    } else expect(angle).toBeCloseTo(seat === 1 ? 0 : -Math.PI);
  }
  finale.dispose();
  expect(anchor.children).toHaveLength(0);
});
it('conserve les sommets et les trois identités pendant les changements de vue', () => {
  for (const notes of [knowledge(1), knowledge(2), bonsai()]) {
    const ids = ['N01', 'N02', 'N03'].map((key) =>
      notes.root.getObjectByName(key)!
    );
    const live = liveOf(
      [0, 1, 2].map((j) => ({ gx: j, gy: 1, status: 'working', day: 2 }))
    );
    for (let j = 0; j <= 120; j++) {
      notes.step(j / 20, j / 40, j > 60 ? live : undefined, undefined, 1);
      ids.forEach((n) => expect(n.position.length()).toBeLessThan(3));
      for (const n of ids) expect(notes.root.getObjectByName(n.name)).toBe(n);
      if (j % 40 === 0)
        for (let k = 0; k < 3; k++)
          expect(
            ids[k].position.distanceTo(ids[(k + 1) % 3].position)
          ).toBeGreaterThan(1);
    }
  }
});
it('conserve le même métier et change le tissage au focus, même à temps fixe', () => {
  const art = loom();
  const frame = art.root.children[0];
  const cloth = art.root.getObjectByName('tissu');
  if (!(cloth instanceof Mesh)) throw new Error('Tissu absent');
  const poses = new Set<string>();
  for (const i of [0, 1, 2, 0]) {
    const focus = [0, 1, 2].map((j) => Number(i === j));
    art.step(0, focus);
    expect(art.root.children[0]).toBe(frame);
    expect(art.root.getObjectByName('tissu')).toBe(cloth);
    expect(cloth.material.uniforms.mode.value.toArray()).toEqual(focus);
    expect(
      new Box3().setFromObject(art.root).getSize(new Vector3()).length()
    ).toBeLessThan(11);
    poses.add(frame.children.map((m) => m.rotation.x.toFixed(4)).join());
  }
  expect(poses.size).toBe(3);
});
it('donne trois silhouettes différentes et stables à chaque sélection', () => {
  for (const art of [indexArt(1), indexArt(2)]) {
    const sizes = new Set<string>();
    for (let j = 0; j < 3; j++) {
      const focus = [0, 1, 2].map((i) => Number(i === j));
      art.step(4, focus);
      const bounds = new Box3();
      art.root.updateMatrixWorld(true);
      art.root.traverseVisible((node) => {
        if (node instanceof Mesh) {
          node.geometry.computeBoundingBox();
          bounds.union(
            node.geometry.boundingBox.clone().applyMatrix4(node.matrixWorld)
          );
        }
      });
      const size = bounds.getSize(new Vector3());
      expect(size.length()).toBeLessThan(11);
      sizes.add(
        size
          .toArray()
          .map((x) => x.toFixed(2))
          .join()
      );
    }
    expect(sizes.size).toBe(3);
  }
});
it('contrôle le trajet et le canal des jetons, les retraits et les inversions sur les maillages', () => {
  const drum = drumArt();
  const { chips, heaps, lamps } = gameFrames();
  const keys = drum.root.getObjectByName('lampe-0')!.parent!;
  drum.step(0, 0, false);
  drum.orient(new Vector3(0, 0, 15));
  expect(keys.visible).toBe(false);
  drum.step(0, 2, false);
  drum.orient(new Vector3(0, 0, 15));
  expect(keys.visible).toBe(true);
  const coins = chips.map((c) =>
    drum.root.getObjectByName('jeton-' + c.col + '-' + c.row)!
  );
  const previous = coins.map(() => Infinity);
  for (let j = 0; j <= 180; j++) {
    drum.step(j / 20, 0, true);
    coins.forEach((g, i) => {
      if (!g.visible) return;
      const { col, row } = chips[i];
      expect(Math.abs(g.position.x - (col - 3) * 0.436) + 0.203).toBeLessThan(
        0.208
      );
      expect(g.position.y).toBeLessThanOrEqual(previous[i] + 1e-6);
      expect(g.position.y + 0.203).toBeLessThan(1.352);
      expect(g.position.y).toBeGreaterThanOrEqual((row - 2.5) * 0.436 - 1e-6);
      if (row > 0) {
        const underneath =
          coins[chips.findIndex((c) => c.col === col && c.row === row - 1)];
        expect(underneath.visible).toBe(true);
        expect(g.position.y - underneath.position.y).toBeGreaterThan(0.406);
      }
      previous[i] = g.position.y;
    });
  }
  expect(
    coins.filter((g) => g.children[g.children.length - 1].visible)
  ).toHaveLength(4);
  for (const game of [1, 2]) {
    const start = game * 12;
    drum.step(start, game, true);
    for (let j = 0; j <= 7; j++) {
      drum.step(
        start +
          9.6 *
            ((j + 0.12) / (game === 1 ? 10.6 : 10.55) +
              (game === 1 ? 0.064 : 0.07)),
        game,
        true
      );
      if (game === 1)
        heaps[0].heaps.forEach((n, i) => {
          for (let k = 0; k < n; k++)
            expect(
              drum.root.getObjectByName('nim-' + i + '-' + k)?.visible
            ).toBe(k < heaps[j].heaps[i]);
        });
      else
        lamps[j].forEach((on, i) =>
          expect(
            !!drum.root
              .getObjectByName('lampe-' + i)
              ?.getObjectByName('allumée')
          ).toBe(on)
        );
    }
  }
});

it('garde les anneaux séparés sur leurs tiges et indexe le tambour par tiers de tour', () => {
  const drum = drumArt();
  const rotor = drum.root.children[0];
  const piles = gameFrames().heaps[0].heaps.map((count, i) =>
    Array.from({ length: count }, (_, j) =>
      drum.root.getObjectByName('nim-' + i + '-' + j)!
    )
  );
  let previous = 0;
  for (let j = 0; j <= 600; j++) {
    drum.step(j / 20, -1, true);
    const angle = rotor.rotation.y;
    expect(angle).toBeLessThanOrEqual(previous + 1e-6);
    expect(previous - angle).toBeLessThan(0.1);
    previous = angle;
    if (j % 192 === 24)
      expect(angle).toBeCloseTo((-Math.floor(j / 192) * 2 * Math.PI) / 3, 3);
    if (j >= 192 && j <= 384)
      for (const pile of piles) {
        let end = -1.198;
        for (const bead of pile)
          if (bead.visible) {
            const half = bead.scale.y * 0.155;
            expect(bead.position.y - half).toBeGreaterThan(end);
            end = bead.position.y + half;
            expect(end).toBeLessThan(1.198);
          }
      }
  }
});
