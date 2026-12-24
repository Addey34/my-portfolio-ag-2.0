import { CONTACT_EMAIL } from '../src/content/contact';
import { CONTRIBUTIONS } from '../src/content/contributions';
import { PROJECTS, PUBLIC_STUDIES } from '../src/content/projects';
import { RESUME } from '../src/content/resume';
import { inLocale, type Locale, type Localized } from '../src/i18n/dictionary';
import { LANGUAGE_PATHS, ORIGIN } from '../src/i18n/seo';
import { bindWords } from '../src/i18n/typography';
import { escape } from './catalogHtml';

const LABELS = {
  fr: {
    document: 'CV Adrian Guichard, développeur logiciel full-stack',
    profile: 'Profil',
    skills: 'Compétences',
    projects: 'Expérience : projets personnels',
    now: 'aujourd’hui',
    opensource: 'Contributions open source',
    other: 'Autre expérience',
    education: 'Formation',
    colon: ' : ',
    more: 'Démos, détails techniques et liens de vérification',
  },
  en: {
    document: 'Adrian Guichard résumé, full-stack software developer',
    profile: 'Profile',
    skills: 'Skills',
    projects: 'Experience: personal projects',
    now: 'present',
    opensource: 'Open source contributions',
    other: 'Other experience',
    education: 'Education',
    colon: ': ',
    more: 'Live demos, technical details and supporting links',
  },
} as const;

/**
 * Une seule colonne, chaque titre sur sa ligne : des titres placés à côté du
 * texte sortent en tas, loin de leur contenu, dans les logiciels de tri.
 * Les couleurs sont celles de l'impression du site (`print.css`).
 */
const STYLE = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html { color: #16181d; background: #fff; font: 400 8.9pt/1.4 Inter, sans-serif; }
body { width: 210mm; min-height: 297mm; padding: 10mm 16mm 8mm; display: flex; flex-direction: column; gap: 2.9mm; }
p, li { text-wrap: pretty; }
a { color: inherit; text-decoration: none; }
ul { list-style: none; }
.keep { white-space: nowrap; }
h1, h2, h3, .title { font-family: 'Space Grotesk', sans-serif; font-weight: 600; }
h1 { font-size: 24pt; line-height: 1; letter-spacing: -.02em; }
.title { margin-top: 1.8mm; color: #76591c; font-size: 12pt; line-height: 1.25; }
.reach { margin-top: 1.6mm; font-size: 8.5pt; }
h2 { margin-bottom: 1.2mm; padding-bottom: .6mm; border-bottom: .3mm solid #b48d3f; color: #76591c; font-size: 10.6pt; line-height: 1.3; }
.entry { break-inside: avoid; }
.entry + .entry { margin-top: 1.6mm; }
h3 { font-size: 10pt; line-height: 1.35; }
.meta { color: #4d535d; font-size: 8.3pt; }
.points li { padding-left: 3.2mm; text-indent: -3.2mm; }
.points li::before { content: '•'; display: inline-block; width: 3.2mm; color: #b48d3f; text-indent: 0; }
.lines li + li { margin-top: .6mm; }
.lines strong { font-weight: 600; }
p + .lines { margin-top: .8mm; }
footer { margin-top: auto; padding-top: 2mm; border-top: .25mm solid #c9ccd2; color: #4d535d; font-size: 8.3pt; }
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

/**
 * Texte lu par un logiciel comme par un œil : des espaces ordinaires et des
 * mots entiers, sans coupure au milieu de « full-stack » ou devant un deux-points.
 */
const plain = (text: string, locale: Locale): string =>
  escape(bindWords(text, locale)).replace(
    /[^ ]*(?:[\u00a0\u202f]|\w-\w)[^ ]*/g,
    (group) =>
      `<span class="keep">${group.replace(/[\u00a0\u202f]/g, ' ')}</span>`
  );

/**
 * Une page A4 : texte réel et sélectionnable, dans l'ordre où il se lit.
 * Apostrophes droites : pypdf et pdfminer lisent la courbe comme une lettre
 * (U+02BC), et « aujourd’hui » devient un mot inconnu.
 */
export function cvHtml(locale: Locale, fonts?: CvFonts): string {
  const label = LABELS[locale];
  const say = (value: Localized): string => plain(value[locale], locale);
  const link = (href: string, text: string): string =>
    `<a href="${escape(href)}">${escape(text)}</a>`;
  const home = ORIGIN + LANGUAGE_PATHS[locale];
  const month = (value: string): string =>
    new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(`${value}-01T00:00:00Z`));

  const projects = RESUME.projects.map(({ id, subject, points }) => {
    const entry = [...PROJECTS, ...PUBLIC_STUDIES].find((p) => p.id === id);
    if (!entry?.start) throw new Error(`Projet du CV sans fiche : ${id}`);
    const address = inLocale(entry.links[0].href, locale);
    const since = month(entry.start.month);
    const dates = `${since[0].toUpperCase()}${since.slice(1)} – ${label.now}`;
    return `<article class="entry"><h3>${link(address, entry.name)}${label.colon}${say(subject)}</h3>
<p class="meta">${dates} | ${link(address, new URL(address).host)} | ${escape(entry.stack.join(', '))}</p>
<ul class="points">${points.map((point) => `<li>${say(point)}</li>`).join('')}</ul></article>`;
  });
  const contributions = CONTRIBUTIONS.map(({ id, project, status, links }) => {
    const finding = RESUME.contributions[id];
    if (!finding) throw new Error(`Contribution absente du CV : ${id}`);
    return `<li><strong>${link(links[0].href, project)}</strong>${label.colon}${say(finding)}. ${say(status)}.</li>`;
  });
  const skills = RESUME.skills.map(
    ({ label: name, items }) =>
      `<li><strong>${say(name)}</strong>${label.colon}${say(items)}</li>`
  );
  const education = RESUME.education.map(
    ({ period, text }) =>
      `<li><strong>${say(period)}</strong>${label.colon}${say(text)}</li>`
  );
  const reach = [
    ['Montpellier, France', link(`mailto:${CONTACT_EMAIL}`, CONTACT_EMAIL)],
    [
      link(home, 'www.adrianguichard.dev'),
      link('https://github.com/Addey34', 'github.com/Addey34'),
      link(
        'https://www.linkedin.com/in/adrianguichard/',
        'linkedin.com/in/adrianguichard'
      ),
    ],
  ].map((line) => `<p>${line.join(' | ')}</p>`);
  const section = (title: string, body: string): string =>
    `<section><h2>${title}</h2>${body}</section>`;

  const page = `<!doctype html>
<html lang="${locale}"><head><meta charset="utf-8"><title>${label.document}</title><style>${fonts ? face('Inter', '400 600', fonts.inter) + face('Space Grotesk', '500 700', fonts.grotesk) : ''}${STYLE}</style></head>
<body>
<header><h1>Adrian Guichard</h1><p class="title">${say(RESUME.title)}</p><div class="reach">${reach.join('')}</div></header>
${section(label.profile, `<p>${say(RESUME.profile)}</p>`)}
${section(label.skills, `<ul class="lines">${skills.join('')}</ul>`)}
${section(label.projects, projects.join('\n'))}
${section(label.opensource, `<p>${say(RESUME.openSource)}</p><ul class="lines">${contributions.join('')}</ul>`)}
${section(label.other, `<p class="lines"><strong>${say(RESUME.other.period)}</strong>${label.colon}${say(RESUME.other.text)}</p>`)}
${section(label.education, `<ul class="lines">${education.join('')}</ul>`)}
<footer>${label.more}${label.colon}${link(home, 'www.adrianguichard.dev')}</footer>
</body></html>`;
  return page.replace(/’/g, "'");
}
