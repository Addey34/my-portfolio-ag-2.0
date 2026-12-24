import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cvHtml } from '../../tools/cvHtml';
import { LOCALES } from '../i18n/dictionary';
import { CONTACT_EMAIL } from './contact';
import { CONTRIBUTIONS } from './contributions';
import { PROJECTS, PUBLIC_STUDIES } from './projects';
import { RESUME, resumePath } from './resume';

const text = (html: string): string =>
  html.replace(/<style>.*?<\/style>/s, '').replace(/<[^>]+>/g, ' ');

describe('CV', () => {
  for (const locale of LOCALES) {
    it(`document publié à jour : ${locale}`, () => {
      const pdf = readFileSync(
        new URL(`../../public${resumePath(locale)}`, import.meta.url)
      ).toString('latin1');
      const mark = createHash('sha256').update(cvHtml(locale)).digest('hex');
      expect(pdf.startsWith('%PDF-')).toBe(true);
      expect(pdf, 'CV périmé : lancer `node tools/cv.mjs`').toContain(
        `%cv ${mark}`
      );
    });

    it(`coordonnées publiques seulement : ${locale}`, () => {
      const page = cvHtml(locale);
      const addresses = page.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) ?? [];
      expect(new Set(addresses)).toEqual(new Set([CONTACT_EMAIL]));
      expect(page).toContain(`mailto:${CONTACT_EMAIL}`);
      expect(text(page)).not.toMatch(/(?:\+33|\b0[1-9])(?:[ .-]?\d{2}){4}/);
      expect(page).not.toMatch(/siteguardian/i);
    });

    it(`lisible par un logiciel de tri : ${locale}`, () => {
      expect(text(cvHtml(locale))).not.toMatch(/[\u00a0\u202f\u00ad\u2019]/);
    });
  }

  it('reprend chaque projet public et chaque contribution du site', () => {
    expect(RESUME.projects.map(({ id }) => id)).toEqual(
      [...PROJECTS, ...PUBLIC_STUDIES].map(({ id }) => id)
    );
    const page = text(cvHtml('fr'));
    for (const { project } of CONTRIBUTIONS) expect(page).toContain(project);
  });

  it('chaque texte existe dans les deux langues', () => {
    const texts = [
      RESUME.title,
      RESUME.profile,
      RESUME.openSource,
      RESUME.other.text,
      ...Object.values(RESUME.contributions),
      ...RESUME.skills.flatMap(({ label, items }) => [label, items]),
      ...RESUME.projects.flatMap(({ subject, points }) => [subject, ...points]),
      ...RESUME.education.flatMap(({ period, text }) => [period, text]),
    ];
    for (const value of texts)
      for (const locale of LOCALES) expect(value[locale].trim()).not.toBe('');
  });
});
