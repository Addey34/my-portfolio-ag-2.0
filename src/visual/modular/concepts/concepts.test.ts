import { describe, expect, it } from 'vitest';
import { CARTE_CONCEPT } from './carte';
import { COUCHES_CONCEPT } from './couches';
import { CUBE_CONCEPT } from './cube';
import { MECANISME_CONCEPT } from './mecanisme';
import { MODULAIRE_CONCEPT } from './modulaire';
import { Euler, Quaternion, Vector3 } from 'three';
import { gearRadii } from './gear';
import { MOTEUR_CONCEPT } from './moteur';
import { PRODUCT_IDS, PRODUCT_TECHS, techMask } from './productTech';
import { TECH_SLOTS } from '../stackLayout';
import type { ConceptState, StackConcept } from './types';

const CONCEPTS: readonly StackConcept[] = [
  CUBE_CONCEPT,
  CARTE_CONCEPT,
  COUCHES_CONCEPT,
  MOTEUR_CONCEPT,
  MECANISME_CONCEPT,
  MODULAIRE_CONCEPT,
];
const CLOCK_CUBES = 103;

const rest: ConceptState = {
  on: 0,
  signal: 0,
  amount: 0,
  selected: 0,
  component: -1,
  product: -1,
  family: null,
  techOn: null,
  aux: [],
  compact: false,
  time: 0,
};

const busy = (product: number): ConceptState => ({
  on: 1,
  signal: 1,
  amount: 0.8,
  selected: 2,
  component: 3,
  product,
  family: [true, false, true, true],
  techOn: techMask(product),
  aux: [1, 1, 1, 1],
  compact: false,
  time: 4.2,
});

describe('technologies déclarées par produit', () => {
  it('ne retient que des technologies du portfolio, d’après la fiche', () => {
    const names = (id: string): string[] =>
      PRODUCT_TECHS[PRODUCT_IDS.indexOf(id as 'galaxy')].map(
        (index) => TECH_SLOTS[index].name
      );
    expect(names('galaxy')).toEqual([
      'TypeScript',
      'Three.js',
      'astronomy-engine',
      'Playwright',
      'Vite',
    ]);
    // Vite MPA = Vite, Canvas = Canvas 2D ; PWA n'est pas parmi les vingt-quatre.
    expect(names('ludora')).toEqual([
      'TypeScript',
      'Vite',
      'Nakama',
      'Canvas 2D',
    ]);
    expect(names('magnotes')).toEqual([
      'React',
      'TypeScript',
      'MongoDB',
      'Docker',
      'Node.js',
    ]);
  });

  it('masque les technologies non déclarées', () => {
    const mask = techMask(0);
    expect(mask?.filter(Boolean)).toHaveLength(5);
    expect(techMask(-1)).toBeNull();
  });
});

describe.each(CONCEPTS.map((concept) => [concept.id, concept] as const))(
  'concept de Stack « %s »',
  (_id, concept) => {
    it('porte les vingt-quatre technologies et au plus les cubes de l’horloge', () => {
      expect(concept.parts).toHaveLength(24);
      expect(concept.rigCount).toBeLessThanOrEqual(CLOCK_CUBES);
      expect(concept.rigCount).toBeGreaterThanOrEqual(90);
    });

    it('place chaque pièce dans l’emprise annoncée', () => {
      for (const part of concept.parts) {
        const reach = Math.hypot(part.x, part.z);
        expect(part.y).toBeGreaterThanOrEqual(0);
        expect(reach).toBeLessThanOrEqual(
          Math.hypot(concept.box.halfX, concept.box.halfZ) + 1e-6
        );
      }
    });

    it('au repos, tous les cubes sont dans l’emprise et ne se chevauchent pas', () => {
      const cubes = Array.from({ length: concept.rigCount }, (_, i) =>
        concept.rig(i, rest)
      );
      for (const cube of cubes) {
        expect(Number.isFinite(cube.x + cube.y + cube.z + cube.scale)).toBe(
          true
        );
        expect(Math.abs(cube.x)).toBeLessThanOrEqual(concept.box.halfX + 0.51);
        expect(Math.abs(cube.z)).toBeLessThanOrEqual(concept.box.halfZ + 0.51);
        expect(cube.y).toBeGreaterThanOrEqual(0);
        expect(cube.y).toBeLessThanOrEqual(concept.box.height + 1);
      }
      for (let a = 0; a < cubes.length; a += 1)
        for (let b = a + 1; b < cubes.length; b += 1) {
          const gap =
            Math.max(
              Math.abs(cubes[a].x - cubes[b].x),
              Math.abs(cubes[a].y - cubes[b].y),
              Math.abs(cubes[a].z - cubes[b].z)
            ) -
            (cubes[a].scale + cubes[b].scale) / 2;
          expect(gap, `cubes ${a} et ${b}`).toBeGreaterThan(-0.02);
        }
    });

    it('revient exactement au repos sans exploration', () => {
      for (let i = 0; i < concept.parts.length; i += 1) {
        const style = concept.part(i, rest);
        expect(style.dx).toBeCloseTo(0, 9);
        expect(style.dy).toBeCloseTo(0, 9);
        expect(style.dz).toBeCloseTo(0, 9);
        expect(style.dim).toBe(0);
        expect(style.glow).toBe(0);
      }
    });

    it('reste fini et déterministe à pleine exploration', () => {
      for (const product of [-1, 0, 1, 2]) {
        const state = busy(product);
        for (let i = 0; i < concept.parts.length; i += 1) {
          const a = concept.part(i, state);
          const b = concept.part(i, state);
          expect(a).toEqual(b);
          expect(
            [a.dx, a.dy, a.dz, a.yaw, a.dim, a.glow].every(Number.isFinite)
          ).toBe(true);
        }
        for (let i = 0; i < concept.rigCount; i += 1) {
          const cube = concept.rig(i, state);
          expect(
            [cube.x, cube.y, cube.z, cube.scale, cube.light, cube.accent].every(
              Number.isFinite
            )
          ).toBe(true);
          expect(cube.light).toBeLessThanOrEqual(1.0001);
          expect(cube.accent).toBeLessThanOrEqual(1.0001);
        }
      }
    });

    it('n’allume rien sans signal', () => {
      for (let i = 0; i < concept.rigCount; i += 1) {
        const cube = concept.rig(i, { ...busy(0), on: 0, signal: 0 });
        expect(cube.accent).toBe(0);
        expect(cube.light).toBeLessThanOrEqual(0.001);
      }
    });
  }
);

describe('Carte : chemins réels', () => {
  it('allume plus de cubes pour MagNotes (5 technologies) que pour Ludora (4)', () => {
    const lit = (product: number): number => {
      let count = 0;
      for (let i = 0; i < CARTE_CONCEPT.rigCount; i += 1)
        if (CARTE_CONCEPT.rig(i, { ...rest, signal: 1, product }).light > 0.5)
          count += 1;
      return count;
    };
    expect(lit(2)).toBeGreaterThan(lit(1));
    expect(lit(0)).toBeGreaterThan(0);
  });
});

describe('Moteur : construction par produit', () => {
  it('déplace les cubes de la palette vers la représentation du produit', () => {
    const moved = (product: number): number => {
      let count = 0;
      for (let i = 0; i < MOTEUR_CONCEPT.rigCount; i += 1) {
        const a = MOTEUR_CONCEPT.rig(i, rest);
        const b = MOTEUR_CONCEPT.rig(i, {
          ...rest,
          signal: 1,
          product,
          aux: [0, 1, 2].map((p) => (p === product ? 1 : 0)),
        });
        if (Math.hypot(a.x - b.x, a.z - b.z) > 0.5) count += 1;
      }
      return count;
    };
    for (const product of [0, 1, 2]) expect(moved(product)).toBeGreaterThan(20);
  });
});

describe('Mécanisme : engrènement et production', () => {
  const find = (id: string) =>
    MECANISME_CONCEPT.extras.find((e) => e.id === id);

  it('les rotors engrènent la couronne : même module, entraxe = somme des rayons primitifs', () => {
    const core = find('meca-noyau');
    expect(core?.shape.k).toBe('gear');
    for (let f = 0; f < 4; f += 1) {
      const ring = find(`meca-bague-${f}`);
      expect(ring?.shape.k).toBe('gear');
      if (!core || !ring || core.shape.k !== 'gear' || ring.shape.k !== 'gear')
        continue;
      expect(ring.shape.module).toBe(core.shape.module);
      const centers = Math.hypot(ring.x - core.x, ring.y - core.y);
      const sum =
        gearRadii(core.shape.teeth, core.shape.module).pitch +
        gearRadii(ring.shape.teeth, ring.shape.module).pitch;
      expect(centers).toBeCloseTo(sum, 6);
    }
  });

  it('les roues tournent en sens inverse dans le rapport des dents et reviennent à zéro sans mouvement', () => {
    const at = (time: number) => ({ ...rest, time });
    const core = MECANISME_CONCEPT.extra?.('meca-noyau', at(10));
    const ring = MECANISME_CONCEPT.extra?.('meca-bague-0', at(10));
    expect(core && ring).toBeTruthy();
    if (!core || !ring) return;
    expect(core.yaw).toBeGreaterThan(0);
    expect(ring.yaw).toBeLessThan(0);
    expect(-ring.yaw / core.yaw).toBeCloseTo(28 / 20, 9);
    expect(MECANISME_CONCEPT.extra?.('meca-noyau', at(0)).yaw).toBe(0);
  });

  it('une dent de la couronne tombe sur chaque ligne des centres au repos, un creux de rotor en face', () => {
    const core = find('meca-noyau');
    if (!core || core.shape.k !== 'gear') throw new Error('couronne absente');
    const pitch = (Math.PI * 2) / core.shape.teeth;
    for (let f = 0; f < 4; f += 1) {
      const ring = find(`meca-bague-${f}`);
      if (!ring || ring.shape.k !== 'gear') throw new Error('bague absente');
      const phi = Math.atan2(ring.y - core.y, ring.x - core.x);
      const toothOffset = ((phi - core.yaw) / pitch) % 1;
      expect(
        Math.min(Math.abs(toothOffset), Math.abs(1 - Math.abs(toothOffset)))
      ).toBeLessThan(1e-6);
      const rotorPitch = (Math.PI * 2) / ring.shape.teeth;
      const gap = ((((phi + Math.PI - ring.yaw) / rotorPitch) % 1) + 1) % 1;
      expect(Math.abs(gap - 0.5)).toBeLessThan(1e-6);
    }
  });

  it('les cubes de la réserve se mettent en forme pour chaque produit', () => {
    const moved = (product: number): number => {
      let count = 0;
      for (let i = 0; i < MECANISME_CONCEPT.rigCount; i += 1) {
        const a = MECANISME_CONCEPT.rig(i, rest);
        const b = MECANISME_CONCEPT.rig(i, {
          ...rest,
          signal: 1,
          product,
          aux: [0, 1, 2].map((p) => (p === product ? 1 : 0)),
        });
        if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 0.5) count += 1;
      }
      return count;
    };
    for (const product of [0, 1, 2]) expect(moved(product)).toBeGreaterThan(30);
  });

  it('les voyants ne s’allument que pour les technologies déclarées par la fiche', () => {
    const lit = (product: number): number[] => {
      const out: number[] = [];
      for (let i = 0; i < 24; i += 1)
        if (
          MECANISME_CONCEPT.rig(i, {
            ...rest,
            signal: 1,
            product,
            techOn: techMask(product),
            time: 1,
          }).light > 0.4
        )
          out.push(i);
      return out;
    };
    for (const product of [0, 1, 2])
      expect(lit(product)).toEqual(
        [...PRODUCT_TECHS[product]].sort((a, b) => a - b)
      );
  });
});

describe('Modulaire : cardans, noyau et production', () => {
  const at = (time: number, amount = 0): ConceptState => ({
    ...rest,
    time,
    amount,
  });
  const turn = (id: string, state: ConceptState): Quaternion => {
    const t = MODULAIRE_CONCEPT.extra?.(id, state).turn;
    if (!t) throw new Error(`orientation absente : ${id}`);
    return new Quaternion(...t);
  };
  const ringRadius = (c: number): number => {
    const extra = MODULAIRE_CONCEPT.extras.find(
      (e) => e.id === `modu-chaine-${c}`
    );
    if (!extra || extra.shape.k !== 'ring') throw new Error('couronne absente');
    return extra.shape.r;
  };
  const axis = (q: Quaternion, x: number, y: number, z: number): Vector3 =>
    new Vector3(x, y, z).applyQuaternion(q);

  it('emboîte quatre couronnes en coquilles distinctes, chacune porte six technologies', () => {
    for (let c = 0; c < 3; c += 1)
      expect(ringRadius(c) - ringRadius(c + 1)).toBeGreaterThanOrEqual(1.45);
    const centre = MODULAIRE_CONCEPT.rig(0, rest);
    expect(centre).toBeTruthy();
    const per = [0, 0, 0, 0];
    TECH_SLOTS.forEach((slot) => (per[slot.family] += 1));
    expect(per).toEqual([6, 6, 6, 6]);
  });

  it('au repos, les couronnes sont perpendiculaires deux à deux et la dernière retrouve la première', () => {
    const normals = [0, 1, 2, 3].map((c) =>
      axis(turn(`modu-chaine-${c}`, at(0)), 0, 0, 1)
    );
    for (let c = 0; c < 3; c += 1)
      expect(Math.abs(normals[c].dot(normals[c + 1]))).toBeLessThan(1e-9);
    expect(normals[3].dot(normals[0])).toBeCloseTo(1, 9);
  });

  it('chaque couronne pivote autour d’un diamètre de la précédente, à tout instant', () => {
    for (const time of [0, 3.3, 11.7, 25]) {
      for (let c = 1; c < 4; c += 1) {
        const parent = turn(`modu-chaine-${c - 1}`, at(time));
        const child = turn(`modu-chaine-${c}`, at(time));
        // L'axe local y de la fille (ses articulations) est l'axe local x de la mère (ses axes).
        const pivot = axis(child, 0, 1, 0);
        const pin = axis(parent, 1, 0, 0);
        expect(pivot.dot(pin)).toBeCloseTo(1, 9);
      }
    }
  });

  it('se retrouve dans l’alignement de référence à chaque période commune (31,4 s)', () => {
    const period = (Math.PI * 2) / 0.2;
    for (let i = 0; i < 24; i += 1) {
      const style = MODULAIRE_CONCEPT.part(i, at(period));
      expect(Math.hypot(style.dx, style.dy, style.dz)).toBeLessThan(1e-6);
    }
    expect(MODULAIRE_CONCEPT.part(5, at(7)).dx).not.toBeCloseTo(0, 3);
  });

  it('le noyau, en torsion, reste dans la couronne intérieure', () => {
    const inner = ringRadius(3) - 0.76 / 2;
    const centre = new Vector3(0, ringRadius(0) + 1.7, 0);
    for (const time of [0, 1.1, 2.9, 4.4, 6.8, 9.5]) {
      for (let i = 32; i < MODULAIRE_CONCEPT.rigCount; i += 1) {
        const cube = MODULAIRE_CONCEPT.rig(i, at(time));
        const reach =
          new Vector3(cube.x, cube.y, cube.z).sub(centre).length() +
          (cube.scale * Math.sqrt(3)) / 2;
        expect(reach, `cube ${i} à ${time} s`).toBeLessThan(inner);
      }
    }
  });

  it('au repos et sans mouvement, le noyau est un réseau 4 × 4 × 4 régulier', () => {
    const xs = new Set<number>();
    for (let i = 32; i < MODULAIRE_CONCEPT.rigCount; i += 1)
      xs.add(Math.round(MODULAIRE_CONCEPT.rig(i, rest).x * 1000));
    expect(MODULAIRE_CONCEPT.rigCount - 32).toBe(64);
    expect(xs.size).toBeGreaterThanOrEqual(4);
  });

  it('les cubes du noyau se mettent en forme, devant les couronnes redressées, dans le cercle de la plus petite', () => {
    const inner = ringRadius(3) - 0.76 / 2;
    const cy = ringRadius(0) + 1.7;
    for (const product of [0, 1, 2]) {
      let moved = 0;
      let front = 0;
      for (let i = 32; i < MODULAIRE_CONCEPT.rigCount; i += 1) {
        const a = MODULAIRE_CONCEPT.rig(i, rest);
        const b = MODULAIRE_CONCEPT.rig(i, {
          ...rest,
          signal: 1,
          time: 2,
          product,
          aux: [0, 1, 2].map((p) => (p === product ? 1 : 0)),
        });
        if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > 0.5) moved += 1;
        // Vue depuis la caméra de la page, la représentation tient dans le cercle de la couronne intérieure.
        const seen = new Vector3(b.x, b.y - cy, b.z).applyEuler(
          new Euler(0.22, 0.34, 0, 'XYZ')
        );
        const reach = Math.hypot(seen.x, seen.y) + b.scale / 2;
        expect(reach, `produit ${product}, cube ${i}`).toBeLessThan(
          inner + 0.2
        );
        // Ouverte, la production passe devant toutes les couronnes.
        if (b.z > 3) front += 1;
      }
      expect(moved).toBeGreaterThan(30);
      expect(front).toBeGreaterThan(30);
    }
  });

  it('lire un produit redresse les couronnes face à la caméra', () => {
    const state: ConceptState = { ...rest, signal: 1, aux: [1, 0, 0] };
    for (let c = 0; c < 4; c += 1) {
      const normal = axis(turn(`modu-chaine-${c}`, state), 0, 0, 1);
      expect(normal.z).toBeGreaterThan(0.95);
    }
  });

  it('les voyants ne s’allument que pour les technologies déclarées par la fiche', () => {
    for (const product of [0, 1, 2]) {
      const lit: number[] = [];
      for (let i = 0; i < 24; i += 1)
        if (
          MODULAIRE_CONCEPT.rig(i, {
            ...rest,
            signal: 1,
            product,
            techOn: techMask(product),
            time: 1,
          }).light > 0.4
        )
          lit.push(i);
      expect(lit).toEqual([...PRODUCT_TECHS[product]].sort((a, b) => a - b));
    }
  });

  it('déployé, toutes les couronnes regardent la caméra, de la plus grande (au fond) à la plus petite', () => {
    const open = at(5, 1);
    const depth: number[] = [];
    for (let c = 0; c < 4; c += 1) {
      const normal = axis(turn(`modu-chaine-${c}`, open), 0, 0, 1);
      expect(normal.z).toBeCloseTo(1, 9);
      depth.push(MODULAIRE_CONCEPT.extra?.(`modu-chaine-${c}`, open).dz ?? 0);
    }
    expect([...depth].sort((a, b) => a - b)).toEqual(depth);
  });
});
