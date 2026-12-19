import { describe, expect, it } from 'vitest';
import {
  CORE_SIZE,
  CORE_Y,
  FAMILY_COUNT,
  PITCH,
  RIG_CUBES,
  STACK_BOX,
  STACK_FAMILIES,
  TECH_COUNT,
  TECH_SIZE,
  TECH_SLOTS,
  assignRig,
  faceYaw,
  lensMatches,
  rigOffset,
  techOffset,
} from './stackLayout';
import { CLOCK_CUBES } from './clockLayout';
import { DICTIONARIES } from '@/i18n/dictionary';
import { SKILL_FAMILIES, SKILL_SLOTS, slotNames } from '@/content/skills';
import { skillsHtml } from '../../../tools/skillsHtml';

const html = skillsHtml((key) => DICTIONARIES.fr[key] ?? key);

describe('cube technologique', () => {
  it('porte les vingt-quatre technologies, six par famille, sans doublon', () => {
    expect(TECH_SLOTS).toHaveLength(TECH_COUNT);
    expect(new Set(TECH_SLOTS.map((s) => s.id)).size).toBe(24);
    expect(new Set(TECH_SLOTS.map((s) => s.name)).size).toBe(24);
    for (let f = 0; f < FAMILY_COUNT; f += 1)
      expect(TECH_SLOTS.filter((s) => s.family === f)).toHaveLength(6);
  });

  it('reprend exactement les technologies de la page, famille par famille', () => {
    for (const family of STACK_FAMILIES) {
      const block = html.slice(
        html.indexOf(`<li class="stack-family" data-layer="${family.id}"`)
      );
      const section = block.slice(0, block.indexOf('</ul>'));
      const names = [
        ...section.matchAll(
          /<li\s+class="stack-node"[^>]*>\s*([^<]+?)\s*(?:<span|<\/li>)/g
        ),
      ].map((m) => m[1].replace(/&amp;/g, '&'));
      // La page liste toute la famille ; la façade du cube en garde les six premières.
      expect(names.slice(0, SKILL_SLOTS)).toEqual([...family.techs]);
      const primaries = [...section.matchAll(/data-weight="primary"/g)].length;
      expect(primaries).toBe(family.primary);
    }
  });

  it("occupe vingt-quatre cases d'un réseau 3 × 3 × 3 dont le puits central est vide", () => {
    const cells = new Set(
      TECH_SLOTS.map(
        (s) =>
          `${Math.round(s.x / PITCH)}:${Math.round(s.z / PITCH)}:${s.level}`
      )
    );
    expect(cells.size).toBe(24);
    expect([...cells].some((c) => c.startsWith('0:0:'))).toBe(false);
  });

  it("n'avance aucune technologie dans le puits ni hors du cube", () => {
    for (const slot of TECH_SLOTS) {
      expect(Math.max(Math.abs(slot.x), Math.abs(slot.z))).toBeGreaterThan(0);
      expect(Math.abs(slot.x) + TECH_SIZE / 2).toBeLessThan(
        RIG_CUBES[0].x * 0 + 6
      );
    }
  });

  it("ne superpose aucune technologie à l'ossature ni au puits", () => {
    // Tailles réelles : chaque module perd le jeu de 0,05 unité (1/6 de cellule).
    const joint = 0.05 / 0.3;
    const half = (TECH_SIZE - joint) / 2;
    const rigHalf = (1 - joint) / 2;
    const clashes: string[] = [];
    for (const slot of TECH_SLOTS) {
      for (const cube of RIG_CUBES) {
        const h = (cube.role === 'core' ? CORE_SIZE * rigHalf : rigHalf) + half;
        if (
          Math.abs(slot.x - cube.x) < h &&
          Math.abs(slot.y - cube.y) < h &&
          Math.abs(slot.z - cube.z) < h
        )
          clashes.push(`${slot.id} x ${cube.role}${cube.index}`);
      }
    }
    expect(clashes).toEqual([]);
  });

  it("n'utilise que des cubes de l'horloge pour l'ossature : cent cubes sur cent trois", () => {
    expect(RIG_CUBES).toHaveLength(100);
    expect(RIG_CUBES.length).toBeLessThanOrEqual(CLOCK_CUBES);
    expect(RIG_CUBES.filter((c) => c.role === 'core')).toHaveLength(4);
    expect(RIG_CUBES.filter((c) => c.role === 'post')).toHaveLength(48);
    expect(RIG_CUBES.filter((c) => c.role === 'ring')).toHaveLength(48);
    // Les noyaux descendent du navigateur au déploiement.
    expect([...CORE_Y]).toEqual([...CORE_Y].sort((a, b) => b - a));
    // Le cube tient dans son emprise.
    for (const cube of RIG_CUBES) {
      expect(Math.abs(cube.x)).toBeLessThanOrEqual(STACK_BOX.halfX);
      expect(cube.y).toBeLessThan(STACK_BOX.height);
    }
  });

  it('associe chaque cube de ossature à un cube distinct de horloge', () => {
    const clock = Array.from({ length: CLOCK_CUBES }, (_, i) => ({
      x: i % 17,
      y: Math.floor(i / 17),
    }));
    const map = assignRig(clock);
    const used = map.filter((m) => m >= 0);
    expect(new Set(used).size).toBe(used.length);
    expect(used).toHaveLength(RIG_CUBES.length);
    expect(map.filter((m) => m < 0)).toHaveLength(CLOCK_CUBES - 100);
  });

  it('déplie sans collision et revient exactement au repos (réversible)', () => {
    for (const slot of TECH_SLOTS) {
      expect(
        Math.hypot(
          ...techOffset(slot, { amount: 0, selected: 2, component: 3 })
        )
      ).toBe(0);
      const open = techOffset(slot, { amount: 1, selected: 0, component: -1 });
      const family = STACK_FAMILIES[slot.family];
      // Le panneau s'écarte le long de la normale de sa face.
      const along = open[0] * family.normal[0] + open[2] * family.normal[1];
      expect(along).toBeGreaterThan(4.9);
    }
    for (const cube of RIG_CUBES)
      expect(
        Math.hypot(
          ...rigOffset(cube, { amount: 0, selected: 0, component: -1 })
        )
      ).toBe(0);
  });

  it('ne rapproche jamais deux technologies lors du déploiement', () => {
    for (const amount of [0.25, 0.5, 0.75, 1]) {
      for (const selected of [0, 1, 2, 3]) {
        const pos = TECH_SLOTS.map((s) => {
          const o = techOffset(s, { amount, selected, component: 2 });
          return [s.x + o[0], s.y + o[1], s.z + o[2]];
        });
        for (let i = 0; i < pos.length; i += 1)
          for (let j = i + 1; j < pos.length; j += 1) {
            const overlap = [0, 1, 2].every(
              (a) => Math.abs(pos[i][a] - pos[j][a]) < TECH_SIZE
            );
            expect(overlap, `${i}/${j} à ${amount}`).toBe(false);
          }
      }
    }
  });

  it('ramène la face choisie vers la caméra', () => {
    for (let f = 0; f < FAMILY_COUNT; f += 1) {
      const [nx, nz] = STACK_FAMILIES[f].normal;
      const theta = faceYaw(f);
      const z = -nx * Math.sin(theta) + nz * Math.cos(theta);
      const x = nx * Math.cos(theta) + nz * Math.sin(theta);
      expect(z).toBeCloseTo(1, 6);
      expect(x).toBeCloseTo(0, 6);
    }
  });

  it('lit « par produit » : un produit allume les familles qui le citent', () => {
    const proofs = [
      ['magnotes', 'ludora'],
      ['galaxy', 'ludora'],
      ['magnotes', 'ludora', 'siteguardian'],
      ['magnotes', 'galaxy', 'siteguardian'],
    ];
    expect(lensMatches(proofs, null)).toEqual([true, true, true, true]);
    expect(lensMatches(proofs, 'galaxy')).toEqual([false, true, false, true]);
    expect(lensMatches(proofs, 'siteguardian')).toEqual([
      false,
      false,
      true,
      true,
    ]);
  });
});

describe('défilement des compétences', () => {
  it('change un seul logement à la fois, sans doublon, en montrant toute la famille', () => {
    for (const family of SKILL_FAMILIES) {
      const pool = family.skills.slice(family.primary).map((s) => s.name);
      const seen = new Set<string>();
      let before = slotNames(family, 0);
      for (let swaps = 1; swaps <= pool.length * SKILL_SLOTS; swaps += 1) {
        const names = slotNames(family, swaps);
        expect(names).toHaveLength(SKILL_SLOTS);
        expect(new Set(names).size).toBe(SKILL_SLOTS);
        expect(names.slice(0, family.primary)).toEqual(
          family.skills.slice(0, family.primary).map((s) => s.name)
        );
        const changed = names.filter((name, j) => name !== before[j]);
        expect(changed).toHaveLength(1);
        names.slice(family.primary).forEach((name) => seen.add(name));
        before = names;
      }
      expect([...seen].sort()).toEqual([...pool].sort());
    }
  });

  it('montre la façade de base au rang zéro', () => {
    for (const [f, family] of SKILL_FAMILIES.entries())
      expect(slotNames(family, 0)).toEqual([...STACK_FAMILIES[f].techs]);
  });

  it('nomme chaque technologie une seule fois dans tout le système', () => {
    const all = SKILL_FAMILIES.flatMap((f) => f.skills.map((s) => s.name));
    expect(new Set(all).size).toBe(all.length);
    for (const family of SKILL_FAMILIES)
      expect(family.skills.length).toBeGreaterThanOrEqual(SKILL_SLOTS);
  });
});
