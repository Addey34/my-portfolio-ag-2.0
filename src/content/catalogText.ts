import { CONTRIBUTIONS } from './contributions';
import { PROJECTS, PUBLIC_STUDIES } from './projects';
import type { Locale } from '../i18n/dictionary';
import { bindWords } from '../i18n/typography';

/** Les références viennent du HTML généré depuis le catalogue. */
export function catalogText(reference: string, locale: Locale): string {
  const [id, ...path] = reference.split('.');
  let value: unknown =
    PROJECTS.find((entry) => entry.id === id) ??
    PUBLIC_STUDIES.find((entry) => entry.id === id) ??
    CONTRIBUTIONS.find((entry) => entry.id === id);
  for (const key of [...path, locale]) {
    if (
      !value ||
      typeof value !== 'object' ||
      !Object.prototype.hasOwnProperty.call(value, key)
    )
      throw new Error('Traduction de catalogue absente : ' + reference);
    value = (value as Record<string, unknown>)[key];
  }
  if (typeof value !== 'string')
    throw new Error('Texte de catalogue invalide : ' + reference);
  return bindWords(value, locale);
}
