import { readFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  parse,
  serialize,
  defaultTreeAdapter as tree,
  type DefaultTreeAdapterMap,
} from 'parse5';
import { localizedHtml } from '../../tools/localizedHtml';
import { localizedSitemap, securityTxt } from '../../tools/siteFiles';
import { DICTIONARIES, inLocale, LOCALES } from './dictionary';
import { LANGUAGE_PATHS, ORIGIN, SEO, localeFromPath } from './seo';
import { bindWords } from './typography';
import { CONTRIBUTIONS } from '../content/contributions';
import { PROJECTS, PUBLIC_STUDIES } from '../content/projects';

type Node = DefaultTreeAdapterMap['node'];
function elements(node: Node): DefaultTreeAdapterMap['element'][] {
  return [
    tree.isElementNode(node) ? [node] : [],
    'childNodes' in node ? node.childNodes.flatMap(elements) : [],
  ].flat();
}
const source = (name: string) =>
  readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8');
const template = source('index.html');
function textContent(node: Node): string {
  return node.nodeName === '#text' && 'value' in node
    ? node.value
    : 'childNodes' in node
      ? node.childNodes.map(textContent).join('')
      : '';
}

describe('documents localisés', () => {
  it('commence par son doctype, sans marque d’ordre des octets', () => {
    // Un BOM fait basculer tout le <head> dans <body> sur le serveur de développement.
    expect(template.startsWith('<!doctype html>')).toBe(true);
  });

  for (const locale of LOCALES)
    it(`contenu, attributs et ressources : ${locale}`, () => {
      const html = localizedHtml(template, locale);
      const nodes = elements(parse(html));
      const attr = (node: (typeof nodes)[number], key: string) =>
        node.attrs.find((item) => item.name === key)?.value;
      const find = (key: string, value: string) =>
        nodes.find((node) => attr(node, key) === value)!;
      expect(
        attr(
          nodes.find((node) => node.tagName === 'html')!,
          'lang'
        )
      ).toBe(locale);
      expect(serialize(nodes.find((node) => node.tagName === 'title')!)).toBe(
        SEO[locale].title
      );
      expect(attr(find('rel', 'canonical'), 'href')).toBe(
        ORIGIN + LANGUAGE_PATHS[locale]
      );
      expect(attr(find('name', 'description'), 'content')).toBe(
        SEO[locale].description
      );
      expect(attr(find('property', 'og:url'), 'content')).toBe(
        ORIGIN + LANGUAGE_PATHS[locale]
      );
      for (const lang of ['fr', 'en', 'x-default'])
        expect(attr(find('hreflang', lang), 'href')).toBe(
          ORIGIN + LANGUAGE_PATHS[lang === 'en' ? 'en' : 'fr']
        );
      for (const node of nodes) {
        const key = attr(node, 'data-i18n');
        if (key) expect(textContent(node)).toBe(DICTIONARIES[locale][key]);
        const address = attr(node, 'data-i18n-href');
        if (address)
          expect(attr(node, 'href')).toBe(DICTIONARIES[locale][address]);
        for (const name of ['src', 'href']) {
          const value = attr(node, name);
          if (value) expect(value).toMatch(/^(\/|#|https:|mailto:)/);
        }
      }
      expect(html).not.toMatch(/siteguardian/i);
      expect(PROJECTS.map((p) => p.id)).toEqual([
        'galaxy',
        'ludora',
        'magnotes',
      ]);
      for (const project of PROJECTS) {
        expect(textContent(find('id', project.id))).toContain(
          bindWords(project.proof.evidence[locale], locale)
        );
      }
      expect(PUBLIC_STUDIES.map((study) => study.name)).toEqual(['AIGen']);
      for (const study of PUBLIC_STUDIES) {
        const content = textContent(find('id', study.id));
        for (const text of [study.highlight, study.evidence, study.limit])
          expect(content).toContain(bindWords(text[locale], locale));
      }
      const openSource = textContent(find('id', 'opensource'));
      for (const { project, status, title, text, links } of CONTRIBUTIONS) {
        for (const part of [
          project,
          status[locale],
          title[locale],
          text[locale],
        ])
          expect(openSource).toContain(bindWords(part, locale));
        for (const { href } of links) expect(find('href', href)).toBeDefined();
      }
      const graph: Record<string, unknown>[] = JSON.parse(
        serialize(find('type', 'application/ld+json'))
      )['@graph'];
      const typed = (type: string) =>
        graph.filter((node) => node['@type'] === type);
      const [person] = typed('Person');
      expect(
        nodes.filter((node) =>
          attr(node, 'class')?.split(' ').includes('instrument-exhibit')
        )
      ).toHaveLength(0);
      expect(html).not.toContain('technical__skill');
      expect(html).not.toContain('chapter__share');
      expect(html).not.toContain('data-github-profile');
      expect(
        nodes
          .filter((node) =>
            attr(node, 'class')?.split(' ').includes('hero__cta')
          )
          .map((node) => attr(node, 'href'))
      ).toEqual(['#projects-intro', '#contact']);
      expect(
        nodes.filter((node) => attr(node, 'data-lens') !== undefined)
      ).toHaveLength(PROJECTS.length + 1);
      expect(person['@id']).toBe(ORIGIN + '/#person');
      expect(person.url).toBe(ORIGIN + '/');
      const [profile] = typed('ProfilePage');
      expect(profile.url).toBe(ORIGIN + LANGUAGE_PATHS[locale]);
      expect(profile.mainEntity).toEqual({ '@id': person['@id'] });
      expect(typed('CreativeWork').map(({ name, url }) => [name, url])).toEqual(
        PROJECTS.map((project) => [
          project.name,
          inLocale(project.links[0].href, locale),
        ])
      );
      expect(html).not.toContain('<!-- PROJETS STATIQUES -->');
    });

  it.each(LOCALES)(
    'tient dans le premier envoi du réseau, sans rien du source : %s',
    (locale) => {
      const html = localizedHtml(template, locale);
      expect(html.match(/<!--|\n[ \t]/g)).toBeNull();
      // Un envoi porte environ 14,6 Ko. Les en-têtes en prennent un, les liens
      // ajoutés par le build le reste : au-delà, un aller-retour de plus.
      const { BROTLI_PARAM_QUALITY } = constants;
      const { length } = brotliCompressSync(html, {
        params: { [BROTLI_PARAM_QUALITY]: 4 },
      });
      expect(length).toBeLessThan(13_200);
    }
  );

  it('sitemap déterministe et chemins linguistiques explicites', () => {
    const xml = localizedSitemap('2026-12-22');
    expect(xml.match(/<url>/g)).toHaveLength(2);
    expect(xml.match(/<lastmod>2026-12-22<\/lastmod>/g)).toHaveLength(2);
    expect(xml.match(/<xhtml:link/g)).toHaveLength(6);
    expect(localeFromPath('/en/')).toBe('en');
    expect(localeFromPath('/en/index.html')).toBe('en');
    expect(localeFromPath('/')).toBe('fr');
    expect(localeFromPath('/english')).toBe('fr');
  });

  it('aucun code en ligne : la politique de sécurité le bloquerait en production', () => {
    for (const html of [template, source('404.html')]) {
      const nodes = elements(parse(html));
      const attributes = nodes.flatMap((node) => node.attrs);
      const scripts = nodes
        .filter((node) => node.tagName === 'script')
        .map((node) =>
          Object.fromEntries(node.attrs.map((a) => [a.name, a.value]))
        )
        .filter(({ type }) => type !== 'application/ld+json');
      for (const { src } of scripts) expect(src).toMatch(/^\/src\//);
      expect(nodes.some((node) => node.tagName === 'style')).toBe(false);
      expect(attributes.filter(({ name }) => /^on/.test(name))).toEqual([]);
    }
  });

  it('même politique de sécurité sur Cloudflare et sur l’hébergement de secours', () => {
    const cloudflare = source('public/_headers')
      .split(/^\/\*$/m)[1]
      .split(/\n\s*\n/)[0]
      .trim()
      .split('\n')
      .map((line) => line.trim());
    const { hosting } = JSON.parse(source('firebase.json')) as {
      hosting: {
        headers: {
          source: string;
          headers: { key: string; value: string }[];
        }[];
      };
    };
    const everywhere = hosting.headers.find((rule) => rule.source === '**');
    expect(
      everywhere?.headers.map(({ key, value }) => `${key}: ${value}`).sort()
    ).toEqual(cloudflare.sort());
  });

  it('page introuvable : une réponse par langue, jamais indexée', () => {
    const nodes = elements(parse(source('404.html')));
    const values = (name: string) =>
      nodes.flatMap(({ attrs }) =>
        attrs.filter((attr) => attr.name === name).map(({ value }) => value)
      );
    expect(values('content')).toContain('noindex');
    expect(values('lang')).toEqual(['fr', 'en']);
    expect(values('href')).toEqual(
      expect.arrayContaining(LOCALES.map((locale) => LANGUAGE_PATHS[locale]))
    );
  });

  it('contact de sécurité valable moins d’un an après la version', () => {
    const text = securityTxt('2026-12-22');
    expect(text).toContain('Contact: mailto:contact@adrianguichard.dev\n');
    expect(text).toContain('Expires: 2027-12-17T00:00:00Z\n');
    expect(text).toContain(`Canonical: ${ORIGIN}/.well-known/security.txt\n`);
  });
});
