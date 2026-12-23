import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/** Feuilles de la page principale ; l'impression et la 404 ont leurs tailles. */
const SHEETS = [
  '../style.css',
  'cinematic.css',
  'editorial.css',
  'exploration.css',
  'folio.css',
  'journey.css',
  'stacks-solutions.css',
];
const rules = (name: string) =>
  readFileSync(new URL(name, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@font-face\s*\{[^}]*\}/g, '');
const values = (css: string, property: string) =>
  [...css.matchAll(new RegExp(`(?<![-\\w])${property}:\\s*([^;}]+)`, 'g'))].map(
    (match) => match[1]?.trim() ?? ''
  );

describe('échelle typographique', () => {
  it.each(SHEETS)(
    '%s : le texte courant prend ses tailles aux rôles',
    (name) => {
      const css = rules(name);
      const sizes = [...values(css, 'font-size'), ...values(css, 'font')];
      // À partir de 20 px, ce sont des titres et des signes, réglés sur place.
      const stray = sizes.filter((value) =>
        /^(\d{3} )?(0?\.\d+|1(\.[01]\d*)?)(rem|em)\b|^(\d{3} )?1?\d(\.\d+)?px/.test(
          value
        )
      );
      expect(stray).toEqual([]);
    }
  );

  it('se limite aux graisses des deux polices', () => {
    const css = SHEETS.map(rules).join('\n');
    const weights = [
      ...values(css, 'font-weight'),
      ...values(css, 'font').map((value) => /^\d{3}/.exec(value)?.[0] ?? '400'),
    ];
    expect([...new Set(weights)].sort()).toEqual(['400', '500', '600']);
  });
});
