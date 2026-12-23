import address from '../functions/address.json';
import { LOCALES } from '../src/i18n/dictionary';
import { LANGUAGE_PATHS, ORIGIN } from '../src/i18n/seo';

/** Plan du site : les deux langues, leurs équivalents et la date de la version. */
export function localizedSitemap(release: string): string {
  const alternates = [...LOCALES, 'x-default']
    .map(
      (locale) =>
        `<xhtml:link rel="alternate" hreflang="${locale}" href="${ORIGIN}${LANGUAGE_PATHS[locale === 'en' ? 'en' : 'fr']}"/>`
    )
    .join('');
  const urls = LOCALES.map(
    (locale) =>
      `<url><loc>${ORIGIN}${LANGUAGE_PATHS[locale]}</loc><lastmod>${release}</lastmod>${alternates}</url>`
  ).join('');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls}</urlset>\n`;
}

/** Point de contact sécurité (RFC 9116), valable moins d'un an après la version. */
export function securityTxt(release: string): string {
  const expires = new Date(`${release}T00:00:00Z`);
  expires.setUTCDate(expires.getUTCDate() + 360);
  return [
    `Contact: mailto:${address.email}`,
    `Expires: ${expires.toISOString().replace('.000', '')}`,
    'Preferred-Languages: fr, en',
    `Canonical: ${ORIGIN}/.well-known/security.txt`,
    '',
  ].join('\n');
}
