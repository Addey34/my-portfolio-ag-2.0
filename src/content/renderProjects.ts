import { onLocaleChange } from '@/i18n';
import { catalogText } from './catalogText';

/** Les textes et les liens sont déjà présents, y compris sans moteur graphique. */
export function bindCatalog(): void {
  onLocaleChange((locale) => {
    for (const node of document.querySelectorAll<HTMLElement>('[data-catalog]'))
      node.textContent = catalogText(node.dataset.catalog!, locale);
    for (const image of document.querySelectorAll<HTMLImageElement>(
      '[data-catalog-alt]'
    ))
      image.alt = catalogText(image.dataset.catalogAlt!, locale);
  });
}
