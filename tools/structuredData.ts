import { PROJECTS } from '../src/content/projects';
import { inLocale, type Locale } from '../src/i18n/dictionary';
import { LANGUAGE_PATHS, ORIGIN, SEO } from '../src/i18n/seo';

const PERSON = { '@id': `${ORIGIN}/#person` };
const SITE = { '@id': `${ORIGIN}/#website` };

/** Même identité (mêmes @id) dans les deux représentations du portfolio. */
function personData(locale: Locale): Record<string, unknown> {
  return {
    '@type': 'Person',
    ...PERSON,
    url: `${ORIGIN}/`,
    name: 'Adrian Guichard',
    jobTitle: SEO[locale].jobTitle,
    description: SEO[locale].socialDescription,
    address: {
      '@type': 'PostalAddress',
      addressLocality: 'Montpellier',
      addressCountry: 'FR',
    },
    sameAs: [
      'https://github.com/Addey34',
      'https://www.linkedin.com/in/adrianguichard/',
    ],
    knowsAbout: [
      'TypeScript',
      'Python',
      'FastAPI',
      'WebGL',
      'full-stack development',
      'real-time systems',
      'Three.js',
      'React',
      'Node.js',
      'Docker',
      'GLSL',
      'Blender',
      'PyTorch',
      'Playwright',
      'local AI',
      'automation',
      'AI-assisted software engineering',
    ],
  };
}

/**
 * Données structurées de la page : la personne, le site, la page de profil et
 * les projets du catalogue. Rien ici qui ne se lise aussi dans la page.
 */
export function structuredData(locale: Locale): Record<string, unknown> {
  const url = ORIGIN + LANGUAGE_PATHS[locale];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      personData(locale),
      {
        '@type': 'WebSite',
        ...SITE,
        url: `${ORIGIN}/`,
        name: 'Adrian Guichard',
        inLanguage: Object.keys(LANGUAGE_PATHS),
        publisher: PERSON,
      },
      {
        '@type': 'ProfilePage',
        '@id': `${url}#page`,
        url,
        name: SEO[locale].title,
        description: SEO[locale].description,
        inLanguage: locale,
        isPartOf: SITE,
        mainEntity: PERSON,
      },
      ...PROJECTS.map(
        ({ id, name, tagline, links, preview, stack, start }) => ({
          '@type': 'CreativeWork',
          '@id': `${ORIGIN}/#${id}`,
          name,
          description: tagline[locale],
          url: inLocale(
            links.find((link) => link.kind === 'demo')?.href ?? `${url}#${id}`,
            locale
          ),
          image: ORIGIN + preview.src[locale],
          keywords: stack.join(', '),
          dateCreated: start.month,
          inLanguage: locale,
          creator: PERSON,
        })
      ),
    ],
  };
}
