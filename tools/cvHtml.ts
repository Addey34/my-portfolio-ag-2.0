import { CONTACT_EMAIL } from '../src/content/contact';
import { CONTRIBUTIONS } from '../src/content/contributions';
import { PROJECTS, PUBLIC_STUDIES } from '../src/content/projects';
import { RESUME } from '../src/content/resume';
import { SKILL_FAMILIES } from '../src/content/skills';
import {
  DICTIONARIES,
  inLocale,
  type Locale,
  type Localized,
} from '../src/i18n/dictionary';
import { LANGUAGE_PATHS, ORIGIN } from '../src/i18n/seo';
import { bindWords } from '../src/i18n/typography';
import { escape } from './catalogHtml';

const LABELS = {
  fr: {
    document: 'CV',
    profile: 'Profil',
    projects: 'Projets',
    opensource: 'Open source',
    skills: 'Compétences',
    education: 'Formation',
    exploring: 'en exploration',
    more: 'Démos, détails techniques et liens de vérification :',
  },
  en: {
    document: 'Résumé',
    profile: 'Profile',
    projects: 'Projects',
    opensource: 'Open source',
    skills: 'Skills',
    education: 'Education',
    exploring: 'exploring',
    more: 'Demos, technical details and links to check them:',
  },
} as const;

/** Les couleurs de l'impression du site (`print.css`) : encre, laiton foncé, filets. */
const STYLE = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html { color: #16181d; background: #fff; font: 400 8.9pt/1.42 Inter, sans-serif; }
body { width: 210mm; min-height: 297mm; padding: 13mm 15mm 11mm; display: flex; flex-direction: column; gap: 4.4mm; }
p, li { text-wrap: pretty; }
a { color: inherit; text-decoration: none; }
ul { list-style: none; }
header { display: grid; grid-template-columns: 1fr auto; align-items: end; padding-bottom: 4mm; border-bottom: .5mm solid #b48d3f; }
h1, h2, h3, .title { font-family: 'Space Grotesk', sans-serif; font-weight: 600; }
h1 { font-size: 25pt; line-height: 1; letter-spacing: -.02em; }
.title { margin-top: 2mm; color: #76591c; font-size: 12pt; line-height: 1.2; }
.reach { display: grid; gap: .5mm; text-align: right; font-size: 8.4pt; }
section { display: grid; grid-template-columns: 27mm 1fr; }
h2 { color: #76591c; font-size: 9.2pt; line-height: 1.5; }
.entries { display: grid; gap: 2.9mm; }
.entry { break-inside: avoid; }
.head { display: flex; align-items: baseline; gap: 2mm; }
h3 { font-size: 11pt; line-height: 1.3; }
.subject { font-weight: 600; }
.when { margin-left: auto; color: #4d535d; font-size: 8.2pt; white-space: nowrap; }
.points { margin-top: .5mm; }
.points li { padding-left: 3.2mm; text-indent: -3.2mm; }
.points li::before { content: '–'; display: inline-block; width: 3.2mm; color: #b48d3f; text-indent: 0; }
.tools { margin-top: .5mm; color: #4d535d; font-size: 8.2pt; }
.lines { display: grid; gap: 1mm; }
.lines strong { font-weight: 600; }
.lines em { color: #4d535d; font-style: normal; }
.years li { display: grid; grid-template-columns: 12mm 1fr; }
footer { margin-top: auto; padding-top: 2.4mm; border-top: .25mm solid #c9ccd2; color: #4d535d; font-size: 8.2pt; }
footer a { color: #16181d; font-weight: 600; }
`;

/** Polices en base64 : la mise en page seule sert à dater le document. */
export interface CvFonts {
  inter: string;
  grotesk: string;
}

const face = (family: string, weight: string, data: string): string =>
  data
    ? `@font-face { font-family: '${family}'; font-weight: ${weight}; src: url(data:font/woff2;base64,${data}) format('woff2'); }`
    : '';

/** Une page A4 : texte réel et sélectionnable, dans l'ordre où il se lit. */
export function cvHtml(locale: Locale, fonts?: CvFonts): string {
  const label = LABELS[locale];
  const say = (value: Localized): string =>
    escape(bindWords(value[locale], locale));
  const link = (href: string, text: string): string =>
    `<a href="${escape(href)}">${escape(text)}</a>`;
  const home = ORIGIN + LANGUAGE_PATHS[locale];

  const projects = RESUME.projects.map(({ id, subject, points }) => {
    const entry = [...PROJECTS, ...PUBLIC_STUDIES].find((p) => p.id === id);
    if (!entry?.start) throw new Error(`Projet du CV sans fiche : ${id}`);
    const address = inLocale(entry.links[0].href, locale);
    return `<article class="entry"><div class="head"><h3>${link(address, entry.name)}</h3><span class="subject">${say(subject)}</span><span class="when">${say(entry.start.text)} · ${link(address, new URL(address).host)}</span></div>
<ul class="points">${points.map((point) => `<li>${say(point)}</li>`).join('')}</ul>
<p class="tools">${escape(entry.stack.join(' · '))}</p></article>`;
  });
  const contributions = CONTRIBUTIONS.map(
    (c) =>
      `<li><strong>${link(c.links[0].href, c.project)}</strong> · ${say(c.title)} <em>(${say(c.status)})</em></li>`
  );
  const skills = SKILL_FAMILIES.map(
    (family) =>
      `<li><strong>${escape(DICTIONARIES[locale][`stack.part.${family.id}`])}</strong> · ${escape(family.skills.map((skill) => (skill.exploring ? `${skill.name} (${label.exploring})` : skill.name)).join(', '))}</li>`
  );
  const education = RESUME.education.map(
    ({ year, text }) =>
      `<li><strong>${year}</strong><span>${say(text)}</span></li>`
  );
  const section = (title: string, body: string): string =>
    `<section><h2>${title}</h2>${body}</section>`;

  return `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8"><title>Adrian Guichard – ${label.document}</title><style>${fonts ? face('Inter', '400 600', fonts.inter) + face('Space Grotesk', '500 700', fonts.grotesk) : ''}${STYLE}</style></head>
<body>
<header><div><h1>Adrian Guichard</h1><p class="title">${say(RESUME.title)}</p></div>
<ul class="reach"><li>Montpellier, France</li><li>${link(`mailto:${CONTACT_EMAIL}`, CONTACT_EMAIL)}</li><li>${link(home, 'www.adrianguichard.dev')}</li><li>${link('https://github.com/Addey34', 'github.com/Addey34')}</li><li>${link('https://www.linkedin.com/in/adrianguichard/', 'linkedin.com/in/adrianguichard')}</li></ul></header>
${section(label.profile, `<p>${say(RESUME.profile)}</p>`)}
${section(label.projects, `<div class="entries">${projects.join('\n')}</div>`)}
${section(label.opensource, `<div class="lines"><p>${say(RESUME.openSource)}</p><ul class="lines">${contributions.join('')}</ul></div>`)}
${section(label.skills, `<ul class="lines">${skills.join('')}</ul>`)}
${section(label.education, `<ul class="lines years">${education.join('')}</ul>`)}
<footer>${label.more} ${link(home, 'www.adrianguichard.dev')}</footer>
</body></html>`;
}
