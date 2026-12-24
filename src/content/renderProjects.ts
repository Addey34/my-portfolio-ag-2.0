import { onLocaleChange } from '@/i18n';
import { catalogText } from './catalogText';

/** Les textes et les liens sont déjà présents, y compris sans moteur graphique. */
export function bindCatalog(): void {
  onLocaleChange((locale) => {
    for (const node of document.querySelectorAll<HTMLElement>('[data-catalog]'))
      node.textContent = catalogText(node.dataset.catalog!, locale);
    for (const name of ['href', 'src', 'alt'])
      for (const node of document.querySelectorAll(`[data-catalog-${name}]`))
        node.setAttribute(
          name,
          catalogText(node.getAttribute(`data-catalog-${name}`)!, locale)
        );
  });
}
