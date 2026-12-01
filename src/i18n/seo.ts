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
    title: 'Adrian Guichard — Développeur full-stack TypeScript',
    description:
      'Adrian Guichard, développeur full-stack TypeScript. Sites professionnels, outils métiers et expériences 3D. Missions à distance, du besoin à la mise en ligne.',
    socialDescription:
      'Sites professionnels, outils métiers et 3D interactive. Découvrez mes projets personnels Galaxy, Ludora et MagNotes et les missions que je propose à distance.',
    ogLocale: 'fr_FR',
    imageAlt:
      'Adrian Guichard, développeur full-stack TypeScript : pendentif AG sous une lampe, thème titane et laiton.',
    jobTitle: 'Développeur full-stack TypeScript',
  },
  en: {
    title: 'Adrian Guichard — Full-stack TypeScript developer',
    description:
      'Adrian Guichard, full-stack TypeScript developer for remote projects. Business websites, internal tools and interactive 3D, from design to launch.',
    socialDescription:
      'Business websites, internal tools and interactive 3D. Explore my personal projects Galaxy, Ludora and MagNotes and the work I take on remotely.',
    ogLocale: 'en_US',
    imageAlt:
      'Adrian Guichard, full-stack TypeScript developer: AG pendant beneath a lamp, in titanium and brass.',
    jobTitle: 'Full-stack TypeScript developer',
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
      'WebGL',
      'full-stack development',
      'real-time systems',
      'product engineering',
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
