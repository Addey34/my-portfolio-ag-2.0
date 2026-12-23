import { describe, expect, it } from 'vitest';
import { PROJECTS } from '@/content/projects';
import { SKILL_FAMILIES, SKILL_SLOTS, baseSkills } from '@/content/skills';
import { DICTIONARIES } from '@/i18n/dictionary';
import { skillsHtml } from '../../../tools/skillsHtml';
import { PRODUCT_IDS, TECH_NAMES, techMask } from './productTech';

describe('technologies de la baie', () => {
  it('en porte vingt-quatre, six par famille, sans doublon', () => {
    expect(TECH_NAMES).toHaveLength(SKILL_FAMILIES.length * SKILL_SLOTS);
    expect(new Set(TECH_NAMES).size).toBe(24);
  });

  it('reprend celles de la page, famille par famille', () => {
    const html = skillsHtml((key) => DICTIONARIES.fr[key] ?? key);
    for (const family of SKILL_FAMILIES) {
      const block = html.slice(html.indexOf(`data-layer="${family.id}"`));
      const list = block.slice(0, block.indexOf('</ul>'));
      const names = Array.from(
        list.matchAll(/class="stack-node"[^>]*>\s*([^<]+?)\s*</g),
        ([, name]) => name.replace(/&amp;/g, '&')
      );
      expect(names.slice(0, SKILL_SLOTS)).toEqual(baseSkills(family));
      expect([...list.matchAll(/data-weight="primary"/g)]).toHaveLength(
        family.primary
      );
    }
  });

  it('n’allume pour un produit que ce que sa fiche déclare', () => {
    expect(techMask(null)).toBeNull();
    expect(techMask('')).toBeNull();
    for (const id of PRODUCT_IDS) {
      const stack = PROJECTS.find((project) => project.id === id)!.stack;
      const lit = TECH_NAMES.filter((_, index) => techMask(id)![index]);
      expect(lit.length).toBeGreaterThan(0);
      expect(lit.length).toBeLessThanOrEqual(stack.length);
    }
  });
});
