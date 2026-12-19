import type { Locale } from './dictionary';

export const ORIGIN = 'https://www.adrianguichard.dev';
export const LANGUAGE_PATHS: Record<Locale, string> = { fr: '/', en: '/en/' };
export const SEO: Record<
  Locale,
  {
    title: string;
    description: string;
    socialDescription: string;
    ogLocale: string;
    imageAlt: string;
    jobTitle: string;
  }
> = {
  fr: {
    title: 'Adrian Guichard — Développeur full-stack, 3D et IA locale',
    description:
      'Adrian Guichard, développeur full-stack à Montpellier : produits web TypeScript et Python, 3D temps réel, IA locale et automatisation. Missions à distance.',
    socialDescription:
      'Développeur full-stack : produits web, 3D temps réel, IA locale et automatisation. Une ingénierie assistée par IA, vérifiée par des tests.',
    ogLocale: 'fr_FR',
    imageAlt: 'Monogramme AG éclairé par une lampe sur fond sombre.',
    jobTitle: 'Développeur full-stack TypeScript et Python',
  },
  en: {
    title: 'Adrian Guichard — Full-stack developer, 3D and local AI',
    description:
      'Adrian Guichard, full-stack developer in Montpellier, France: TypeScript and Python web products, real-time 3D, local AI and automation. Remote projects.',
    socialDescription:
      'Full-stack developer: web products, real-time 3D, local AI and automation, built with AI-assisted engineering and verified by tests.',
    ogLocale: 'en_US',
    imageAlt: 'A lamp lights the AG monogram against a dark background.',
    jobTitle: 'Full-stack TypeScript and Python developer',
  },
};

export function localeFromPath(path: string): Locale {
  return path === '/en' || path === '/en/' || path === '/en/index.html'
    ? 'en'
    : 'fr';
}

/** Même identité dans les deux représentations du portfolio. */
export function personData(locale: Locale): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    '@id': `${ORIGIN}/#person`,
    url: `${ORIGIN}/`,
    name: 'Adrian Guichard',
    jobTitle: SEO[locale].jobTitle,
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

export function seoMeta(locale: Locale): Record<string, string> {
  const content = SEO[locale];
  return {
    description: content.description,
    'og:title': content.title,
    'og:description': content.socialDescription,
    'og:url': ORIGIN + LANGUAGE_PATHS[locale],
    'og:locale': content.ogLocale,
    'og:locale:alternate': SEO[locale === 'fr' ? 'en' : 'fr'].ogLocale,
    'og:image:alt': content.imageAlt,
    'twitter:title': content.title,
    'twitter:description': content.socialDescription,
    'twitter:image:alt': content.imageAlt,
  };
}

export function syncSeo(locale: Locale): void {
  document.title = SEO[locale].title;
  document.documentElement.lang = locale;
  for (const [key, value] of Object.entries(seoMeta(locale))) {
    document
      .querySelector<HTMLMetaElement>(
        `meta[name="${key}"], meta[property="${key}"]`
      )
      ?.setAttribute('content', value);
  }
  document
    .querySelector('link[rel="canonical"]')
    ?.setAttribute('href', ORIGIN + LANGUAGE_PATHS[locale]);
  const person = document.querySelector('script[type="application/ld+json"]');
  if (person) person.textContent = JSON.stringify(personData(locale));
}
