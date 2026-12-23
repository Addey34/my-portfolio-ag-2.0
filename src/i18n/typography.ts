import type { Locale } from './dictionary';

const NBSP = '\u00a0';

/**
 * Coupures de ligne interdites : un nombre garde le mot qu'il compte et, en
 * français, « ; : ? ! » gardent le mot qui les précède.
 */
export function bindWords(text: string, locale: Locale): string {
  const counted = text
    .replace(/(\d) (?=[\p{Ll}×])/gu, `$1${NBSP}`)
    .replace(/× (?=\d)/g, `×${NBSP}`);
  if (locale !== 'fr') return counted;
  return counted.replace(/ (?=[;:?!»])/g, NBSP).replace(/« /g, `«${NBSP}`);
}
