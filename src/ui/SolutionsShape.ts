import { prefersReducedMotion } from '@/core/motion';
import { onLocaleChange, t } from '@/i18n';

/**
 * Solutions (PORT-3D-SOLUTIONS-001-R2) : le constructeur 3D se met à l'œuvre
 * pour la prestation choisie. Le choix se fait aux boutons (souris, toucher,
 * clavier) ou en survolant, focalisant ou touchant une carte ; choisir de
 * nouveau la prestation affichée rejoue sa construction. Rien ne tourne seul
 * après la construction d'arrivée : le constructeur attend une intention. Le
 * texte et les liens du chapitre ne changent pas. Un bouton discret mène
 * directement à l'état final tant que le constructeur travaille, puis permet
 * de rejouer la construction ; un nouveau choix réoriente aussitôt. Les commandes n'existent que
 * si la matière 3D est active, donc sans WebGL la page reste celle du HTML.
 */
const CARD_KEYS = [
  'freelance.card.product.title',
  'freelance.card.system.title',
  'freelance.card.automation.title',
  'freelance.card.delivery.title',
] as const;
/** Un survol de carte ne déclenche la construction qu'après cette pause (ms) : traverser la liste en défilant ne lance rien. */
const HOVER_MS = 380;

export function initSolutionsShape(): () => void {
  const section = document.querySelector<HTMLElement>('#freelance');
  const copy = section?.querySelector<HTMLElement>('.section-copy');
  const cards = Array.from(
    section?.querySelectorAll<HTMLElement>('.offer-card') ?? []
  );
  if (!section || !copy || cards.length !== CARD_KEYS.length)
    return () => undefined;

  let mounted = false;
  let current = 0;
  let hover = 0;
  const cleanups: Array<() => void> = [];
  let group: HTMLElement | null = null;
  const tabs: HTMLButtonElement[] = [];
  let status: HTMLElement | null = null;
  let action: HTMLButtonElement | null = null;
  let busy = false;

  const title = (index: number): string => t(CARD_KEYS[index]);

  const paint = (announce: boolean): void => {
    tabs.forEach((tab, index) => {
      tab.setAttribute('aria-pressed', String(index === current));
      tab.tabIndex = index === current ? 0 : -1;
      tab.setAttribute('aria-label', `${index + 1}. ${title(index)}`);
    });
    cards.forEach((card, index) => {
      card.dataset.shapeActive = String(index === current);
    });
    if (status && announce)
      status.textContent = `${t('solutions.shape.status')} ${title(current)}`;
    paintAction();
  };

  /** Le bouton mène à l'état final pendant le travail, rejoue ensuite ; absent en mouvement réduit. */
  const paintAction = (): void => {
    if (!action) return;
    action.hidden = prefersReducedMotion();
    action.textContent = t(
      busy ? 'solutions.shape.skip' : 'solutions.shape.replay'
    );
    action.dataset.mode = busy ? 'skip' : 'replay';
  };
  const onPhase = (event: Event): void => {
    busy = Boolean((event as CustomEvent<{ busy?: boolean }>).detail?.busy);
    paintAction();
  };

  const select = (index: number, replay = false): void => {
    window.clearTimeout(hover);
    const next = ((index % tabs.length) + tabs.length) % tabs.length;
    const again = next === current;
    current = next;
    paint(true);
    if (again && status && !replay) return;
    window.dispatchEvent(
      new CustomEvent('solutions-config', {
        detail: { index: current, replay: again },
      })
    );
  };

  const mount = (): void => {
    if (mounted) return;
    mounted = true;
    const lead = copy.querySelector('.stack__lead');
    group = document.createElement('div');
    group.className = 'solution-shape';
    group.setAttribute('role', 'group');
    group.setAttribute('aria-labelledby', 'solution-shape-label');
    const label = document.createElement('p');
    label.id = 'solution-shape-label';
    label.className = 'solution-shape__label';
    label.dataset.i18n = 'solutions.shape.label';
    label.textContent = t('solutions.shape.label');
    const row = document.createElement('div');
    row.className = 'solution-shape__tabs';
    for (let index = 0; index < CARD_KEYS.length; index += 1) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = 'solution-shape__tab';
      const number = document.createElement('span');
      number.setAttribute('aria-hidden', 'true');
      number.textContent = `0${index + 1}`;
      const name = document.createElement('span');
      name.dataset.i18n = `solutions.shape.${index}`;
      name.textContent = t(`solutions.shape.${index}`);
      tab.append(number, name);
      tab.addEventListener('click', () => select(index, true));
      tab.addEventListener('keydown', (event) => {
        const move =
          event.key === 'ArrowRight' || event.key === 'ArrowDown'
            ? 1
            : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
              ? -1
              : event.key === 'Home'
                ? -index
                : event.key === 'End'
                  ? tabs.length - 1 - index
                  : 0;
        if (!move) return;
        event.preventDefault();
        select(index + move);
        tabs[current]?.focus();
      });
      tabs.push(tab);
      row.append(tab);
    }
    status = document.createElement('p');
    status.className = 'solution-shape__status';
    status.setAttribute('aria-live', 'polite');
    action = document.createElement('button');
    action.type = 'button';
    action.className = 'solution-shape__action';
    action.addEventListener('click', () => {
      if (busy)
        window.dispatchEvent(
          new CustomEvent('solutions-config', {
            detail: { index: current, finish: true },
          })
        );
      else select(current, true);
    });
    group.append(label, row, action, status);
    lead?.insertAdjacentElement('afterend', group);
    paint(false);
    // Une carte survolée (avec une pause), focalisée ou touchée appelle sa construction.
    cards.forEach((card, index) => {
      const choose = (): void => {
        if (index !== current) select(index);
      };
      const linger = (): void => {
        window.clearTimeout(hover);
        if (index !== current) hover = window.setTimeout(choose, HOVER_MS);
      };
      const leave = (): void => window.clearTimeout(hover);
      card.addEventListener('pointerenter', linger);
      card.addEventListener('pointerleave', leave);
      card.addEventListener('focusin', choose);
      card.addEventListener('click', choose);
      cleanups.push(() => {
        card.removeEventListener('pointerenter', linger);
        card.removeEventListener('pointerleave', leave);
        card.removeEventListener('focusin', choose);
        card.removeEventListener('click', choose);
      });
    });
    // La matière vient d'être créée : elle reprend la forme choisie.
    window.dispatchEvent(
      new CustomEvent('solutions-config', { detail: { index: current } })
    );
  };

  window.addEventListener('solutions-phase', onPhase);
  const ready = (): void => mount();
  if (document.documentElement.dataset.solutions === 'modulaire') mount();
  else window.addEventListener('solutions-ready', ready, { once: true });

  const stopLocale = onLocaleChange(() => paint(false));

  return () => {
    window.clearTimeout(hover);
    window.removeEventListener('solutions-phase', onPhase);
    window.removeEventListener('solutions-ready', ready);
    stopLocale();
    cleanups.forEach((fn) => fn());
    group?.remove();
  };
}
