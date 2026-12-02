import { onLocaleChange, t } from '@/i18n';
import { INSTRUMENTS } from './instruments';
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
  for (const share of document.querySelectorAll<HTMLButtonElement>(
    '.chapter__share'
  )) {
    const id = share.closest('article')!.id;
    share.addEventListener('click', async () => {
      const url = new URL('#' + id, window.location.href).href;
      try {
        await navigator.clipboard.writeText(url);
        share.dataset.i18n = 'action.shared';
        share.textContent = t('action.shared');
        window.setTimeout(() => {
          share.dataset.i18n = 'action.share';
          share.textContent = t('action.share');
        }, 1800);
      } catch {
        window.location.hash = id;
      }
    });
  }
  for (const key of Object.keys(INSTRUMENTS) as (keyof typeof INSTRUMENTS)[]) {
    const { id, text } = INSTRUMENTS[key];
    const details = document.getElementById(id) as HTMLDetailsElement | null;
    const mount = details?.querySelector<HTMLElement>('summary + div');
    const status = mount?.querySelector<HTMLElement>('[role=status]');
    if (!details || !mount || !status) continue;
    let loading = false;
    let mounted = false;
    let controller: { reset(): void } | void;
    const toggle = async (): Promise<void> => {
      if (!details.open) {
        controller?.reset();
        return;
      }
      if (loading || mounted) return;
      loading = true;
      try {
        const attach = await loaders[key]();
        if (details.open) {
          controller = attach(mount);
          mounted = true;
        }
      } catch {
        status.dataset.i18n = text + '.error';
        status.textContent = t(text + '.error');
      } finally {
        loading = false;
      }
    };
    details.addEventListener('toggle', toggle);
    if (details.open) void toggle();
  }
}

const loaders = {
  galaxy: () =>
    import('@/visual/GalaxyObservatory').then((m) => m.mountGalaxyObservatory),
  ludora: () =>
    import('@/visual/LudoraSyncLab').then((m) => m.mountLudoraSyncLab),
  magnotes: () =>
    import('@/visual/MagnotesKnowledgeLab').then(
      (m) => m.mountMagnotesKnowledgeLab
    ),
  imagegeneratorlocal: () =>
    import('@/visual/AigenExecutionLab').then((m) => m.mountAigenExecutionLab),
  siteguardian: () =>
    import('@/visual/SiteguardianResilienceLab').then(
      (m) => m.mountSiteguardianResilienceLab
    ),
};
