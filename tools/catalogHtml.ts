import {
  PUBLIC_STUDIES,
  PROJECTS,
  type Project,
  type CaseStudy,
} from '../src/content/projects';
import { catalogText } from '../src/content/catalogText';
import { CONTRIBUTIONS } from '../src/content/contributions';
import { inLocale, type Locale, type Localized } from '../src/i18n/dictionary';

export const escape = (value: string): string =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ]!
  );

/** Un seul balisage pour la lecture native et la visite animée. */
export function catalogHtml(
  locale: Locale,
  translate: (key: string) => string
) {
  const ui = (key: string) =>
    `data-i18n="${escape(key)}">${escape(translate(key))}`;
  const copy = (entry: { id: string }, key: string) => {
    const ref = entry.id + '.' + key;
    return `data-catalog="${escape(ref)}">${escape(catalogText(ref, locale))}`;
  };
  /** Attribut du catalogue ; sa référence n'est écrite que s'il change avec la langue. */
  const attribute = (
    name: 'href' | 'src' | 'alt',
    value: string | Localized,
    ref: string
  ) =>
    `${name}="${escape(inLocale(value, locale))}"${typeof value === 'string' ? '' : ` data-catalog-${name}="${escape(ref)}"`}`;
  const href = (value: string | Localized, ref: string) =>
    `${attribute('href', value, ref)} target="_blank" rel="noopener noreferrer"`;
  const stack = (entry: Project | CaseStudy) =>
    `<ul class="chapter__stack">${entry.stack.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>`;
  /** Le détail se lit après l'action principale ; Folio.ts relie ce bouton à sa fiche. */
  const details = `<button type="button" class="case-open" aria-haspopup="dialog" ${ui('project.more')}</button>`;
  const links = (entry: Project | CaseStudy) => {
    const [main, ...others] = entry.links.map(
      (link, i) =>
        `<a ${href(link.href, `${entry.id}.links.${i}.href`)}${i === 0 && 'preview' in entry ? ' class="chapter__link--primary"' : ''} ${copy(entry, 'links.' + i + '.label')}</a>`
    );
    return [main, details, ...others].join('');
  };
  const ledger = (entry: Project | CaseStudy, keys: string[], prefix = '') =>
    `<dl class="ledger">${keys.map((key) => `<div class="ledger__row ledger__row--${key}"><dt class="ledger__label" ${ui('project.' + key)}</dt><dd class="ledger__value" ${copy(entry, prefix + key)}</dd></div>`).join('')}</dl>`;
  const exhibit = (p: Project) => {
    const i = p.links.findIndex((l) => l.kind === 'demo');
    if (i < 0) return '';
    const link = p.links[i];
    return `<a class="chapter__exhibit" ${href(link.href, `${p.id}.links.${i}.href`)}><small class="chapter__exhibit-bar"><span class="chapter__exhibit-host">${escape(new URL(inLocale(link.href, locale)).host)}</span><span class="chapter__exhibit-badge" ${ui('project.capture')}</span></small>
      <img ${attribute('src', p.preview.src, `${p.id}.preview.src`)} width="1280" height="800" loading="lazy" decoding="async" ${attribute('alt', p.preview.alt, `${p.id}.preview.alt`)}></a>`;
  };
  const start = (entry: Project | CaseStudy) =>
    entry.start
      ? `<time class="chapter__start" datetime="${entry.start.month}" ${copy(entry, 'start.text')}</time>`
      : '';
  const figures = (p: Project) =>
    `<ul class="figures">${p.figures.map((_, i) => `<li><strong ${copy(p, `figures.${i}.value`)}</strong> <span ${copy(p, `figures.${i}.label`)}</span></li>`).join('')}</ul>`;
  const chapters = PROJECTS.map(
    (
      p
    ) => `<article id="${p.id}" class="chapter" data-layout="${p.id}" style="--chapter-accent:${escape(p.accent)}"><div class="chapter__inner"><div class="chapter__panel-shell"><div class="chapter__panel" data-reveal-panel>
    <div class="chapter__beat chapter__beat--context"><header class="chapter__head"><div class="chapter__meta"><span class="chapter__status" ${copy(p, 'status')}</span>${start(p)}</div>
    <h3 class="chapter__name">${escape(p.name)}</h3><p class="chapter__tagline" ${copy(p, 'tagline')}</p></header>${exhibit(p)}${figures(p)}</div>
    <div class="chapter__beat chapter__beat--outcome">${ledger(p, ['problem', 'role', 'challenge', 'decision', 'result', 'evidence'], 'proof.')}
    ${stack(p)}
    <div class="chapter__links">${links(p)}${p.linkNote ? `<p class="chapter__link-note" ${copy(p, 'linkNote')}</p>` : ''}</div></div></div></div></div></article>`
  ).join('');
  const threshold = `<div id="projects-intro" class="project-threshold"><div class="project-threshold__inner"><p class="project-threshold__kicker" data-reveal ${ui('projects.threshold.kicker')}</p><h2 class="project-threshold__title" data-reveal ${ui('projects.threshold.title')}</h2>
    <ol class="project-threshold__list" data-reveal data-i18n-aria="projects.threshold.aria" aria-label="${escape(translate('projects.threshold.aria'))}">${PROJECTS.map((p, i) => `<li style="--chapter-accent:${escape(p.accent)}"><a href="#${p.id}" data-story-focus data-reveal><span class="project-threshold__number">${String(i + 1).padStart(2, '0')}</span><strong class="project-threshold__name">${escape(p.name)}</strong><span class="project-threshold__thesis" ${copy(p, 'thesis')}</span><span class="project-threshold__stack">${escape(p.stack.slice(0, 3).join(' · '))}</span><span class="project-threshold__arrow" aria-hidden="true">↘</span></a></li>`).join('')}</ol></div></div>`;
  const lenses =
    `<button type="button" disabled data-lens="" aria-pressed="true" ${ui('folio.stack.all')}</button>` +
    PROJECTS.map(
      (p) =>
        `<button type="button" disabled data-lens="${escape(p.id)}" aria-pressed="false">${escape(p.name)}</button>`
    ).join('');
  const studies = PUBLIC_STUDIES.map(
    (
      s
    ) => `<article class="study" id="${s.id}" aria-labelledby="${s.id}-title" style="--chapter-accent:${escape(s.accent)}"><header class="study__head"><h3 class="study__name" id="${s.id}-title">${escape(s.name)}</h3><span class="study__status" ${copy(s, 'status')}</span>${start(s)}</header>
    <p class="study__summary" ${copy(s, 'summary')}</p><p class="study__highlight" ${copy(s, 'highlight')}</p>${ledger(s, ['problem', 'role', 'decision', 'evidence'])}
    <p class="study__limit"><span ${ui('project.limit')}</span> — <span ${copy(s, 'limit')}</span></p>${stack(s)}<p class="chapter__link-note" ${copy(s, 'note')}</p><nav class="study__links" aria-label="${escape(s.name)}">${links(s)}</nav></article>`
  ).join('');
  const contributions = CONTRIBUTIONS.map(
    (
      c
    ) => `<li class="finding" data-outcome="${c.outcome}" data-reveal><p class="finding__source"><strong>${escape(c.project)}</strong><span class="finding__status" ${copy(c, 'status')}</span></p>
    <h3 class="finding__title" ${copy(c, 'title')}</h3><p class="finding__text" ${copy(c, 'text')}</p>
    <p class="finding__links">${c.links.map((link, i) => `<a ${href(link.href, `${c.id}.links.${i}.href`)} ${copy(c, 'links.' + i + '.label')}</a>`).join(' ')}</p></li>`
  ).join('');
  return { projects: threshold + chapters, studies, lenses, contributions };
}
