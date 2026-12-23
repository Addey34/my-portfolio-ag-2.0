import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Matrix4,
  Shape,
  Vector3,
  type BufferGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { describe, expect, it } from 'vitest';
import { mergeForms, roundedBox, turnedRing } from './geometry';

describe('boîte arrondie', () => {
  it('a exactement la forme et les normales de celle de Three.js', () => {
    for (const [w, h, d, segments, radius] of [
      [1.52, 0.382, 0.37, 1, 0.045],
      [0.72, 0.47, 0.055, 2, 0.027],
      // Rayon plus grand que la moitié de l'épaisseur : borné de la même façon.
      [0.65, 0.012, 0.013, 1, 0.025],
    ]) {
      const model = new RoundedBoxGeometry(w, h, d, segments, radius);
      const ours = roundedBox(w, h, d, segments, radius);
      const flat = ours.toNonIndexed();
      expect(ours.attributes.position.count).toBeLessThan(
        model.attributes.position.count / 3
      );
      for (const name of ['position', 'normal'] as const) {
        const [a, b] = [flat, model].map((geo) =>
          Array.from(geo.attributes[name].array)
        );
        expect(a).toHaveLength(b.length);
        const gap = a.reduce(
          (max, x, i) => Math.max(max, Math.abs(x - b[i])),
          0
        );
        expect(gap).toBeLessThan(1e-6);
      }
    }
  });

  it('donne à chaque boîte ses propres données', () => {
    const [a, b] = [roundedBox(1, 1, 1, 2, 0.1), roundedBox(1, 1, 1, 2, 0.1)];
    const before = Array.from(b.attributes.normal.array);
    a.rotateX(1);
    expect(Array.from(b.attributes.normal.array)).toEqual(before);
  });
});

/** Aire, volume et résultante des normales : l'empreinte d'une forme, quel que soit son maillage. */
function footprint(geometry: BufferGeometry) {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  const { position, normal } = flat.attributes;
  const [a, b, c, n] = Array.from({ length: 4 }, () => new Vector3());
  let area = 0;
  let volume = 0;
  let facing = Infinity;
  for (let i = 0; i < position.count; i += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(position, i + k));
    volume += a.dot(n.crossVectors(b, c)) / 6;
    const face = b.clone().sub(a).cross(c.clone().sub(a));
    area += face.length() / 2;
    if (face.length() < 1e-9) continue;
    face.normalize();
    for (let k = 0; k < 3; k++)
      facing = Math.min(facing, face.dot(n.fromBufferAttribute(normal, i + k)));
  }
  return { area, volume, facing };
}

describe('couronne tournée', () => {
  it('occupe le même volume que l’anneau extrudé, normales vers le dehors', () => {
    const outline = new Shape().absarc(0, 0, 0.943, 0, 2 * Math.PI, false);
    outline.holes.push(new Shape().absarc(0, 0, 0.768, 0, 2 * Math.PI, true));
    const model = footprint(
      new ExtrudeGeometry(outline, {
        depth: 0.194,
        bevelSize: 0.004,
        bevelThickness: 0.004,
        bevelSegments: 2,
        curveSegments: 84,
      })
    );
    const ours = footprint(turnedRing(0.943, 0.768, 0.194, 0.004));
    expect(ours.area).toBeCloseTo(model.area, 4);
    expect(ours.volume).toBeCloseTo(model.volume, 4);
    expect(model.facing).toBeGreaterThan(0.999);
    expect(ours.facing).toBeGreaterThan(0.999999);
  });
});

describe('fusion des formes', () => {
  it('réunit des formes indexées ou non, sans perdre un triangle', () => {
    const square = new Shape().moveTo(0, 0).lineTo(1, 0).lineTo(1, 1);
    const forms = [
      new BoxGeometry(),
      new CylinderGeometry(1, 1, 1, 8),
      new ExtrudeGeometry(square),
      roundedBox(1, 1, 1, 1, 0.1),
    ];
    const total = forms.reduce(
      (sum, { index, attributes }) =>
        sum + (index ?? attributes.position).count,
      0
    );
    expect(mergeForms(forms).index!.count).toBe(total);
  });

  it('pose chaque forme à sa place sans toucher à l’originale', () => {
    const cube = new BoxGeometry();
    const before = Array.from(cube.attributes.position.array);
    const place = new Matrix4().makeRotationZ(0.4).setPosition(3, 0, 0);
    const merged = mergeForms([cube, cube], [new Matrix4(), place]);
    const moved = new BoxGeometry().applyMatrix4(place);
    expect(Array.from(cube.attributes.position.array)).toEqual(before);
    for (const name of ['position', 'normal'] as const) {
      const half = merged.attributes[name].array.length / 2;
      Array.from(moved.attributes[name].array).forEach((x, i) =>
        expect(merged.attributes[name].array[half + i]).toBeCloseTo(x, 6)
      );
    }
    expect(footprint(merged).volume).toBeCloseTo(2);
  });
});
