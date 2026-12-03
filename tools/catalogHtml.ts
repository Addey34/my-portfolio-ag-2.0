import {
  CASE_STUDIES,
  PROJECTS,
  type Project,
  type CaseStudy,
} from '../src/content/projects';
import { catalogText } from '../src/content/catalogText';
import { INSTRUMENTS } from '../src/content/instruments';
import type { Locale } from '../src/i18n/dictionary';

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
  const copy = (entry: Project | CaseStudy, key: string) => {
    const ref = entry.id + '.' + key;
    return `data-catalog="${escape(ref)}">${escape(catalogText(ref, locale))}`;
  };
  const inspection = (kind: string) =>
    `<span class="inspection-entry"><button type="button" class="inspection-launch" disabled data-explore="${kind}" aria-expanded="false" aria-controls="inspection-panel" ${ui('inspect.launch.' + kind)}</button><span class="inspection-availability" hidden ${ui('inspect.fallback')}</span></span>`;
  const number = (index: number) => String(index + 1).padStart(2, '0');
  const href = (value: string) =>
    `href="${escape(value)}"${value.startsWith('http') ? ' target="_blank" rel="noopener noreferrer"' : ''}`;
  const stack = (entry: Project | CaseStudy) =>
    `<ul class="chapter__stack">${entry.stack.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>`;
  const links = (entry: Project | CaseStudy) =>
    entry.links
      .map(
        (link, i) =>
          `<a ${href(link.href)}${i === 0 && 'preview' in entry ? ' class="chapter__link--primary"' : ''} ${copy(entry, 'links.' + i + '.label')}</a>`
      )
      .join('');
  const ledger = (entry: Project | CaseStudy, keys: string[], prefix = '') =>
    `<dl class="ledger">${keys.map((key) => `<div class="ledger__row ledger__row--${key}"><dt class="ledger__label" ${ui('project.' + key)}</dt><dd class="ledger__value" ${copy(entry, prefix + key)}</dd></div>`).join('')}</dl>`;
  const technical = (entry: Project | CaseStudy) => {
    const project = 'preview' in entry;
    const stages = project ? entry.technical.stages : entry.flow;
    const instrument = INSTRUMENTS[entry.id as keyof typeof INSTRUMENTS];
    const details = instrument ? instrumentHtml(instrument) : '';
    return `<figure class="technical technical--${entry.id}${project ? '' : ' study__flow'}" aria-labelledby="${entry.id}-technical">
      <figcaption class="technical__title" id="${entry.id}-technical" ${copy(entry, 'technical.focus')}</figcaption>
      <ol class="technical__stages">${stages.map((_, i) => `<li ${copy(entry, (project ? 'technical.stages.' : 'flow.') + i)}</li>`).join('')}</ol>
      <p class="technical__skill" ${copy(entry, 'technical.skill')}</p>${details}</figure>`;
  };
  function instrumentHtml({
    id,
    css,
    text,
  }: (typeof INSTRUMENTS)[keyof typeof INSTRUMENTS]) {
    return `<details id="${id}" class="${css} instrument-exhibit"><summary class="${css}__summary" ${ui(text + '.open')}</summary><div class="${css}__mount"><p role="status" class="${css}__${css === 'observatory' ? 'status' : 'loading'}" ${ui(text + '.loading')}</p></div></details>`;
  }
  const exhibit = (p: Project) => {
    const i = p.links.findIndex((l) => l.kind === 'demo');
    if (i < 0) return '';
    const link = p.links[i];
    return `<a class="chapter__exhibit" ${href(link.href)}><small class="chapter__exhibit-bar"><span class="chapter__exhibit-host">${escape(new URL(link.href).host)}</span><span class="chapter__exhibit-badge" ${ui('project.capture')}</span></small>
      <img src="${escape(p.preview.src)}" width="1280" height="${p.preview.height}" loading="lazy" decoding="async" data-catalog-alt="${p.id}.preview.alt" alt="${escape(p.preview.alt[locale])}">
      <span class="chapter__exhibit-cta" ${copy(p, 'links.' + i + '.label')}</span></a>`;
  };
  const chapters = PROJECTS.map(
    (
      p,
      i
    ) => `<article id="${p.id}" class="chapter" data-layout="${p.id}" style="--chapter-accent:${escape(p.accent)}"><div class="chapter__inner"><div class="chapter__panel-shell"><div class="chapter__panel" data-reveal-panel>
    <div class="chapter__beat chapter__beat--context"><header class="chapter__head"><div class="chapter__meta"><p class="chapter__index">${number(i)} — <span ${ui('project.label')}</span></p><span class="chapter__status" ${copy(p, 'status')}</span></div>
    <p class="chapter__thesis" ${copy(p, 'thesis')}</p><h3 class="chapter__name">${escape(p.name)}</h3><p class="chapter__tagline" ${copy(p, 'tagline')}</p>${inspection(p.id)}</header>${exhibit(p)}${technical(p)}</div>
    <div class="chapter__beat chapter__beat--outcome">${ledger(p, ['problem', 'role', 'challenge', 'decision', 'result', 'evidence'], 'proof.')}
    <ul class="chapter__highlights">${p.highlights.map((_, i) => `<li ${copy(p, 'highlights.' + i)}</li>`).join('')}</ul>${stack(p)}
    <div class="chapter__links">${links(p)}${p.linkNote ? `<p class="chapter__link-note" ${copy(p, 'linkNote')}</p>` : ''}<button class="chapter__share" type="button" ${ui('action.share')}</button></div></div></div></div></div></article>`
  ).join('');
  const threshold = `<div id="projects-intro" class="project-threshold"><div class="project-threshold__inner"><p class="project-threshold__kicker" data-reveal ${ui('projects.threshold.kicker')}</p><h2 class="project-threshold__title" data-reveal ${ui('projects.threshold.title')}</h2><p class="project-threshold__lead" data-reveal ${ui('projects.threshold.lead')}</p>
    <ol class="project-threshold__list" data-reveal data-i18n-aria="projects.threshold.aria" aria-label="${escape(translate('projects.threshold.aria'))}">${PROJECTS.map((p, i) => `<li style="--chapter-accent:${escape(p.accent)}"><a href="#${p.id}" data-story-focus data-reveal><span class="project-threshold__number">${number(i)}</span><strong class="project-threshold__name">${escape(p.name)}</strong><span class="project-threshold__thesis" ${copy(p, 'thesis')}</span><span class="project-threshold__arrow" aria-hidden="true">↘</span></a></li>`).join('')}</ol></div></div>`;
  const studies = CASE_STUDIES.map(
    (
      s,
      i
    ) => `<article class="study" id="${s.id}" aria-labelledby="${s.id}-title" style="--chapter-accent:${escape(s.accent)}"><header class="study__head"><p class="study__index" aria-hidden="true">${number(i)}</p><h3 class="study__name" id="${s.id}-title">${escape(s.name)}</h3><span class="study__status" ${copy(s, 'status')}</span></header>
    <p class="study__summary" ${copy(s, 'summary')}</p><p class="study__highlight" ${copy(s, 'highlight')}</p>${technical(s)}${ledger(s, ['problem', 'role', 'decision', 'evidence'])}
    <p class="study__limit"><span ${ui('project.limit')}</span> — <span ${copy(s, 'limit')}</span></p>${stack(s)}<p class="chapter__link-note" ${copy(s, 'note')}</p><nav class="study__links" aria-label="${escape(s.name)}">${links(s)}</nav></article>`
  ).join('');
  const hero = `<span class="hero__projects-label" ${ui('hero.projects')}</span><ul>${PROJECTS.map((p) => `<li><a href="#${p.id}">${escape(p.name)}</a></li>`).join('')}</ul>`;
  const lenses =
    `<button type="button" disabled data-lens="" aria-pressed="true" ${ui('folio.stack.all')}</button>` +
    PROJECTS.map(
      (p) =>
        `<button type="button" disabled data-lens="${escape(p.id)}" aria-pressed="false">${escape(p.name)}</button>`
    ).join('');
  return { projects: threshold + chapters, studies, hero, inspection, lenses };
}
