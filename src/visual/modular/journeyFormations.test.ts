import { describe, expect, it } from 'vitest';
import {
  CLOCK_WALL,
  FORMATION_BOUNDS,
  JOURNEY_MODULES,
  orientedSize,
  type FormationIndex,
} from './journeyFormations';

const EPS = 1e-6;

function box(index: FormationIndex, id: string) {
  const module = JOURNEY_MODULES.find((item) => item.id === id)!;
  const pose = module.poses[index];
  const [w, h, d] = orientedSize(module.size, pose.orient);
  return {
    id,
    min: [pose.x - w / 2, pose.y - h / 2, pose.z - d / 2],
    max: [pose.x + w / 2, pose.y + h / 2, pose.z + d / 2],
  };
}

describe('formations du parcours modulaire', () => {
  it('compte quarante modules aux identifiants uniques', () => {
    expect(JOURNEY_MODULES).toHaveLength(40);
    expect(new Set(JOURNEY_MODULES.map((m) => m.id)).size).toBe(40);
    const kinds = (kind: string) =>
      JOURNEY_MODULES.filter((m) => m.kind === kind).length;
    // Seize blocs du monogramme et vingt-quatre technologies (le concept par défaut n'a aucun décor).
    expect(kinds('block')).toBe(16);
    expect(kinds('part')).toBe(24);
    expect(JOURNEY_MODULES.filter((m) => m.tech >= 0)).toHaveLength(24);
  });

  it('présente les seize blocs au Hero, et seulement eux', () => {
    const present = JOURNEY_MODULES.filter((m) => m.poses[0].present);
    expect(present).toHaveLength(16);
    expect(present.every((m) => m.kind === 'block')).toBe(true);
  });

  it("ne garde aucun bloc dans l'Approche ni dans la Stack : les cubes de l'horloge les remplacent", () => {
    for (const index of [1, 2] as const)
      expect(
        JOURNEY_MODULES.filter(
          (m) => m.kind === 'block' && m.poses[index].present
        )
      ).toHaveLength(0);
    // Aucun module dans l'Approche ; les vingt-quatre technologies sont toutes dans la Stack.
    expect(JOURNEY_MODULES.filter((m) => m.poses[1].present)).toHaveLength(0);
    const tech = JOURNEY_MODULES.filter((m) => m.kind !== 'block');
    expect(tech).toHaveLength(24);
    expect(tech.every((m) => m.poses[2].present)).toBe(true);
  });

  it("fait naître chaque technologie au mur de l'horloge : une pose positionnée, pas au centre", () => {
    for (const module of JOURNEY_MODULES.filter((m) => m.kind !== 'block')) {
      const start = module.poses[1];
      expect(start.present).toBe(false);
      expect(Math.abs(start.x)).toBeLessThan(9);
      expect(start.y).toBeGreaterThan(0);
    }
  });

  it.each([0, 1, 2] as FormationIndex[])(
    'ne superpose aucun module dans la formation %i',
    (index) => {
      const boxes = JOURNEY_MODULES.filter((m) => m.poses[index].present).map(
        (m) => box(index, m.id)
      );
      const clashes: string[] = [];
      for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
          const a = boxes[i];
          const b = boxes[j];
          const overlap = [0, 1, 2].every(
            (axis) =>
              Math.min(a.max[axis], b.max[axis]) -
                Math.max(a.min[axis], b.min[axis]) >
              EPS
          );
          if (overlap) clashes.push(`${a.id} x ${b.id}`);
        }
      }
      expect(clashes).toEqual([]);
    }
  );

  it("pose le Hero sur le sol, centré ; l'Approche et la Stack suivent l'emprise de leurs cubes", () => {
    for (const index of [0] as FormationIndex[]) {
      const boxes = JOURNEY_MODULES.filter((m) => m.poses[index].present).map(
        (m) => box(index, m.id)
      );
      expect(Math.min(...boxes.map((b) => b.min[1]))).toBeCloseTo(0, 6);
      const left = Math.min(...boxes.map((b) => b.min[0]));
      const right = Math.max(...boxes.map((b) => b.max[0]));
      expect((left + right) / 2).toBeCloseTo(0, 6);
      expect(right - left).toBeCloseTo(FORMATION_BOUNDS[index].width, 6);
    }
    expect(FORMATION_BOUNDS[1].width).toBeCloseTo(17, 6);
    expect(FORMATION_BOUNDS[1].height).toBeCloseTo(7, 6);
    expect(CLOCK_WALL.baseY).toBeCloseTo(0, 6);
    expect(FORMATION_BOUNDS[2].width).toBeCloseTo(13, 6);
    expect(FORMATION_BOUNDS[2].height).toBeCloseTo(14, 6);
  });

  it('reste dans des proportions lisibles à taille réelle', () => {
    for (const bounds of FORMATION_BOUNDS) {
      expect(bounds.width / bounds.height).toBeGreaterThan(0.9);
      expect(bounds.width / bounds.height).toBeLessThan(2.8);
      expect(bounds.height).toBeGreaterThan(6);
      expect(bounds.height).toBeLessThanOrEqual(14);
    }
  });

  it("replie chaque bloc absent de l'Approche à sa place (jamais au centre)", () => {
    for (const block of JOURNEY_MODULES.filter((m) => m.kind === 'block')) {
      expect(block.poses[1].present).toBe(false);
    }
  });

  it('replie un composant absent sur son hôte', () => {
    const cube = JOURNEY_MODULES.find((m) => m.id === 'deploy-3')!;
    const host = JOURNEY_MODULES.find((m) => m.id === cube.host)!;
    expect(cube.poses[0].present).toBe(false);
    expect(cube.poses[0].x).toBeCloseTo(host.poses[0].x, 6);
    expect(cube.poses[0].y).toBeCloseTo(host.poses[0].y, 6);
  });
});
