import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { inLocale, LOCALES } from '../i18n/dictionary';
import { CASE_STUDIES, PROJECTS, PUBLIC_STUDIES } from './projects';

describe('project catalogue', () => {
  it('keeps project identifiers unique and linkable', () => {
    const ids = PROJECTS.map((project) => project.id);
    expect(new Set(ids).size).toBe(ids.length);
    PROJECTS.forEach((project) => {
      expect(project.id).toMatch(/^[a-z0-9-]+$/);
      if (project.links.length === 0) expect(project.linkNote).toBeDefined();
      for (const { href } of project.links)
        for (const locale of LOCALES)
          expect(inLocale(href, locale)).toMatch(/^https:\/\//);
    });
  });

  it('ouvre chaque démo dans la langue du visiteur, avec son aperçu', () => {
    const demos = PROJECTS.map(
      ({ links }) => links.find((link) => link.kind === 'demo')!.href
    );
    expect(demos.map((href) => inLocale(href, 'fr'))).toEqual([
      'https://galaxy.adrianguichard.dev/fr/?tour=cassini-saturn-titan',
      'https://ludora.adrianguichard.dev/fr/',
      'https://magnotes.adrianguichard.dev/app/?demo=1&lang=fr',
    ]);
    expect(demos.map((href) => inLocale(href, 'en'))).toEqual([
      'https://galaxy.adrianguichard.dev/?tour=cassini-saturn-titan',
      'https://ludora.adrianguichard.dev/',
      'https://magnotes.adrianguichard.dev/app/?demo=1&lang=en',
    ]);
    const methodology = PROJECTS[0].links.find(
      ({ label }) => label.fr === 'Méthodologie'
    )!.href;
    expect(LOCALES.map((locale) => inLocale(methodology, locale))).toEqual([
      'https://galaxy.adrianguichard.dev/fr/methodology/',
      'https://galaxy.adrianguichard.dev/methodology/',
    ]);
    for (const { id, preview } of PROJECTS)
      for (const locale of LOCALES) {
        expect(preview.src[locale]).toBe(`/previews/${id}-${locale}.webp`);
        const file = new URL(
          `../../public${preview.src[locale]}`,
          import.meta.url
        );
        expect(existsSync(file)).toBe(true);
      }
  });

  it('donne trois chiffres par projet et une date lisible dans les deux langues', () => {
    for (const { figures } of PROJECTS) {
      expect(figures).toHaveLength(3);
      for (const { value, label } of figures)
        for (const locale of LOCALES) {
          expect(inLocale(value, locale)).toMatch(/\d/);
          expect(label[locale].trim()).not.toBe('');
        }
    }
    for (const { start } of [...PROJECTS, ...PUBLIC_STUDIES])
      for (const locale of LOCALES) {
        const month = new Intl.DateTimeFormat(locale, {
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        }).format(new Date(`${start!.month}-01T00:00:00Z`));
        expect(start!.text[locale]).toContain(month);
      }
  });

  it('provides complete bilingual case-study content', () => {
    PROJECTS.forEach((project) => {
      const localized = [
        project.tagline,
        project.thesis,
        ...Object.values(project.proof),
      ];
      localized.forEach((value) => {
        expect(value.fr.trim()).not.toBe('');
        expect(value.en.trim()).not.toBe('');
      });
    });
  });

  it('keeps complementary case studies bilingual and out of the chapters', () => {
    const ids = new Set(PROJECTS.map((project) => project.id));
    CASE_STUDIES.forEach((study) => {
      expect(ids.has(study.id)).toBe(false);
      [
        study.status,
        study.summary,
        study.highlight,
        study.problem,
        study.role,
        study.decision,
        study.evidence,
        study.limit,
        study.note,
        ...study.links.map((link) => link.label),
      ].forEach((value) => {
        expect(value.fr.trim()).not.toBe('');
        expect(value.en.trim()).not.toBe('');
      });
    });
  });
  it('preserves legacy anchors while presenting AIGen and safe public access', () => {
    expect(CASE_STUDIES.map(({ id, name }) => [id, name])).toEqual([
      ['siteguardian', 'SiteGuardian'],
      ['imagegeneratorlocal', 'AIGen'],
    ]);
    expect(
      CASE_STUDIES.flatMap((study) => study.links.map((link) => link.href))
    ).toEqual([
      'https://siteguardian.adrianguichard.dev/',
      'https://app.adrianguichard.dev/',
    ]);
  });

  it('keeps qualification separate from public availability in both languages', () => {
    const [guardian, aigen] = CASE_STUDIES;
    for (const locale of ['fr', 'en'] as const) {
      expect(guardian.evidence[locale]).toMatch(/2026/);
      expect(guardian.limit[locale]).toMatch(/ficti/);
      expect(aigen.highlight[locale]).toMatch(/sans compte|without an account/);
      expect(aigen.evidence[locale]).toContain('386');
      expect(aigen.evidence[locale]).toContain('DreamShaper LCM');
      expect(aigen.evidence[locale]).toContain('512 × 512');
      expect(aigen.evidence[locale]).toContain('828 s');
      expect(aigen.evidence[locale]).toMatch(/local/);
      expect(aigen.evidence[locale]).toContain('PNG');
      expect(aigen.limit[locale]).toMatch(/service public|public service/);
      expect(aigen.role[locale]).toMatch(/tiers|third-party/);
    }
  });
});
