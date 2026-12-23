import { Box3, InstancedMesh, Mesh, ShaderMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SIZES } from '../journey/pieces';
import { bonsai } from './bonsai';
import { chronometer } from './chronometer';
import { drum, gameFrames } from './drum';
import { letter } from './letter';
import { loom } from './loom';
import { optic } from './optic';
import { relief } from './relief';

describe('horloge', () => {
  it('garde 59 index fixes et un seul index actif, à la bonne seconde', () => {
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
});

describe('métier à tisser', () => {
  it('garde le même tissu et change de tissage avec le projet désigné', () => {
    const art = loom();
    const cloth = art.root.getObjectByName('tissu') as Mesh;
    const poses = new Set<string>();
    for (const chosen of [0, 1, 2, 0]) {
      const focus = [0, 1, 2].map((i) => Number(i === chosen));
      art.step(0, focus);
      expect(art.root.getObjectByName('tissu')).toBe(cloth);
      expect(
        (cloth.material as ShaderMaterial).uniforms.mode.value.toArray()
      ).toEqual(focus);
      expect(
        new Box3().setFromObject(art.root).getSize(new Vector3()).length()
      ).toBeLessThan(11);
      poses.add(
        art.root.children[0].children
          .map((node) => node.rotation.x.toFixed(4))
          .join()
      );
    }
    expect(poses.size).toBe(3);
  });
});

describe('bonsaï', () => {
  it('garde les trois mêmes notes, séparées, dans toutes les vues', () => {
    const art = bonsai();
    const notes = ['N01', 'N02', 'N03'].map((id) =>
      art.root.getObjectByName(id)!
    );
    for (let step = 0; step <= 120; step++) {
      art.step(step / 20, step / 40, 0);
      for (const note of notes) {
        expect(art.root.getObjectByName(note.name)).toBe(note);
        expect(note.position.length()).toBeLessThan(3);
      }
      if (step % 40 > 0) continue;
      notes.forEach((note, i) =>
        expect(
          note.position.distanceTo(notes[(i + 1) % 3].position)
        ).toBeGreaterThan(1)
      );
    }
  });
});

describe('tambour de Ludora', () => {
  const eye = new Vector3(0, 0, 15);

  it('joue trois parties jusqu’à leur dénouement', () => {
    const { chips, line, heaps, lamps } = gameFrames();
    expect(line).toHaveLength(4);
    chips.forEach((chip, i) => {
      expect(chip.seat).toBe(i % 2);
      expect(chip.row).toBe(
        chips.slice(0, i).filter((other) => other.col === chip.col).length
      );
    });
    expect(heaps[heaps.length - 1].winner).toBe(0);
    expect(lamps[lamps.length - 1].some(Boolean)).toBe(false);
  });

  it('ne sort jamais de son volume et tourne d’un tiers par partie', () => {
    const art = drum();
    const rotor = art.root.children[0];
    let previous = 0;
    for (let i = 0; i <= 600; i++) {
      art.step(i / 20, -1, true);
      const angle = rotor.rotation.y;
      expect(angle).toBeLessThanOrEqual(previous + 1e-6);
      expect(previous - angle).toBeLessThan(0.1);
      previous = angle;
      if (i % 192 === 24)
        expect(angle).toBeCloseTo((-Math.floor(i / 192) * 2 * Math.PI) / 3, 3);
      if (i % 60 > 0) continue;
      // La mise en page réserve ce rayon : la sculpture ne touche jamais le texte.
      const { min, max } = new Box3().setFromObject(art.root, true);
      const reach = Math.max(-min.x, max.x, -min.y, max.y);
      expect(reach).toBeLessThan(SIZES.ludora.span * 1.01);
    }
  });

  it('ne montre que la face tournée vers la caméra', () => {
    const art = drum();
    const keys = art.root.getObjectByName('lampe-0')!.parent!;
    art.step(0, 0, false);
    art.orient(eye);
    expect(keys.visible).toBe(false);
    art.step(0, 2, false);
    art.orient(eye);
    expect(keys.visible).toBe(true);
  });

  it('laisse tomber chaque jeton dans sa colonne, sur le précédent', () => {
    const art = drum();
    const { chips } = gameFrames();
    const coins = chips.map(({ col, row }) =>
      art.root.getObjectByName(`jeton-${col}-${row}`)!
    );
    const heights = coins.map(() => Infinity);
    for (let i = 0; i <= 180; i++) {
      art.step(i / 20, 0, true);
      coins.forEach((coin, k) => {
        if (!coin.visible) return;
        const { col, row } = chips[k];
        expect(Math.abs(coin.position.x - (col - 3) * 0.436)).toBeLessThan(
          0.005
        );
        expect(coin.position.y).toBeLessThanOrEqual(heights[k] + 1e-6);
        expect(coin.position.y).toBeGreaterThanOrEqual(
          (row - 2.5) * 0.436 - 1e-6
        );
        if (row > 0) {
          const below =
            coins[
              chips.findIndex(
                (chip) => chip.col === col && chip.row === row - 1
              )
            ];
          expect(below.visible).toBe(true);
          expect(coin.position.y - below.position.y).toBeGreaterThan(0.406);
        }
        heights[k] = coin.position.y;
      });
    }
  });

  it('retire les anneaux du Nim et éteint les lampes comme dans les règles', () => {
    const art = drum();
    const { heaps, lamps } = gameFrames();
    for (const game of [1, 2]) {
      const start = game * 12;
      art.step(start, game, true);
      for (let move = 0; move <= 7; move++) {
        const beat =
          (move + 0.12) / (game === 1 ? 10.6 : 10.55) +
          (game === 1 ? 0.064 : 0.07);
        art.step(start + 9.6 * beat, game, true);
        if (game === 1)
          heaps[0].heaps.forEach((count, i) => {
            for (let k = 0; k < count; k++)
              expect(art.root.getObjectByName(`nim-${i}-${k}`)?.visible).toBe(
                k < heaps[move].heaps[i]
              );
          });
        else
          lamps[move].forEach((on, i) =>
            expect(
              !!art.root
                .getObjectByName(`lampe-${i}`)
                ?.getObjectByName('allumée')
            ).toBe(on)
          );
      }
    }
  });
});

describe('relief d’AIGen', () => {
  it('anime ses pixels, et les fige à temps constant', () => {
    const art = relief();
    const pixels = art.root.getObjectByName('pixels') as InstancedMesh;
    art.step(0.4, true);
    const first = pixels.instanceMatrix.array.slice();
    art.step(3, true);
    expect(pixels.instanceMatrix.array.some((x, i) => x !== first[i])).toBe(
      true
    );
    const version = pixels.instanceMatrix.version;
    art.step(3, true);
    expect(pixels.instanceMatrix.version).toBe(version);
  });
});

describe('optique de vérification', () => {
  it('n’ouvre la rupture que pendant l’incident', () => {
    const art = optic();
    const mark = art.root.getObjectByName('rupture')!;
    const seen = [0.5, 2.5, 5, 13].map((time) => {
      art.step(time, true);
      return mark.visible;
    });
    expect(seen).toEqual([false, true, true, false]);
  });
});

describe('lettre de contact', () => {
  it('se plie, rentre dans l’enveloppe, puis referme le rabat sur le monogramme', () => {
    const art = letter();
    const flap = art.root.getObjectByName('rabat')!;
    const logo = art.root.getObjectByName('AG')!;
    const at = (arrival: number, opening?: number) => {
      art.step(0, false, arrival, false, 0, opening);
      return { angle: flap.rotation.x, sealed: logo.visible };
    };
    expect(at(0.6)).toEqual({ angle: -Math.PI, sealed: false });
    const closing = at(0.85);
    expect(closing.angle).toBeGreaterThan(-Math.PI);
    expect(closing.angle).toBeLessThan(0);
    expect(at(1).angle).toBeCloseTo(0);
    expect(at(1).sealed).toBe(true);
    // Le curseur de la vue 3D la rouvre, où que la page se trouve.
    expect(at(1, 1)).toEqual({ angle: -Math.PI, sealed: false });
  });
});
