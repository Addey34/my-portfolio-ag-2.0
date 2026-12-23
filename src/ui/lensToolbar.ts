import { t } from '@/i18n';

/** Lumières proposées par la vue 3D, communes à toutes les sculptures. */
const TONES = ['studio', 'amber', 'ice'];

/** Ce qui peut s'ouvrir par-dessus une vue 3D, au clavier. */
const LAYERS =
  '.palette:not([hidden]), .controls:not([hidden]), .rail.is-map-open, .contact__disclosure:focus-within';

/**
 * Échap ferme une couche à la fois : la vue 3D attend que la palette, les
 * réglages, le plan ou le formulaire soient refermés. À écouter en phase de
 * capture, tant que la couche du dessus est encore ouverte.
 */
export const closesView = (event: KeyboardEvent): boolean =>
  event.key === 'Escape' && !document.querySelector(LAYERS);

export interface LensToolbar {
  /** Relit les réglages offerts par la sculpture affichée. */
  rebuild(): void;
  /** Accorde les listes à l'état courant. */
  refresh(): void;
}

/**
 * Barre d'une vue 3D. Un seul réglage est visible à la fois : la première liste
 * choisit lequel, la seconde en propose les valeurs. Ces valeurs reprennent les
 * boutons du panneau, qui restent le seul chemin vers chaque action ; un curseur
 * se montre tel quel. Chaque réglage donne la clé de son nom dans `data-tool`.
 */
export function createLensToolbar(
  panel: HTMLElement,
  dialog: HTMLDialogElement,
  reset: HTMLButtonElement
): LensToolbar {
  const tool = document.createElement('select');
  tool.className = 'ag-tool';
  const choice = document.createElement('select');
  choice.className = 'ag-choice';
  panel.prepend(tool, choice);
  reset.classList.add('ag-reset');
  let controls: HTMLElement[] = [];
  let tone = TONES[0];
  let painted = '';

  const light = (value: string): void => {
    tone = value;
    window.dispatchEvent(new CustomEvent('lens-tone', { detail: tone }));
  };
  const offer = (
    labels: string[],
    selected: number,
    pick: (index: number) => void
  ): void => {
    choice.replaceChildren(...labels.map((label) => new Option(label)));
    choice.selectedIndex = selected;
    const offset = selected < 0 ? 1 : 0;
    if (offset) {
      const none = new Option('—', '', true, true);
      none.disabled = true;
      choice.add(none, 0);
    }
    choice.onchange = () => pick(choice.selectedIndex - offset);
  };
  const refresh = (): void => {
    const active: HTMLElement | undefined = controls[tool.selectedIndex];
    const buttons = Array.from(
      active?.querySelectorAll<HTMLButtonElement>('button:not([hidden])') ?? []
    );
    const pressed = buttons.findIndex(
      (button) => button.getAttribute('aria-pressed') === 'true'
    );
    const names = buttons.map((button) =>
      (button.textContent ?? '').replace(/^0\d\s+/, '')
    );
    const key = [tool.selectedIndex, tone, pressed, ...names].join('|');
    if (key === painted) return;
    painted = key;
    for (const control of controls)
      control.classList.toggle('ag-active', control === active);
    choice.hidden = !!active?.matches('label');
    if (choice.hidden) return;
    choice.setAttribute('aria-label', tool.selectedOptions[0]?.text ?? '');
    if (active) offer(names, pressed, (index) => buttons[index]?.click());
    else
      offer(
        TONES.map((id) => t(`inspect.light.${id}`)),
        TONES.indexOf(tone),
        (index) => light(TONES[index])
      );
  };

  tool.onchange = refresh;
  reset.addEventListener('click', () => {
    light(TONES[0]);
    queueMicrotask(refresh);
  });
  dialog.addEventListener('close', () => light(TONES[0]));
  return {
    refresh,
    rebuild() {
      controls = Array.from(
        panel.querySelectorAll<HTMLElement>('[data-tool]:not([hidden])')
      );
      tool.setAttribute('aria-label', t('sculpture.tools'));
      tool.replaceChildren(
        ...controls.map((control) => new Option(t(control.dataset.tool!))),
        // Le dernier réglage n'a pas de panneau : c'est la lumière.
        new Option(t('inspect.light'))
      );
      for (const button of panel.querySelectorAll('header button, .ag-reset'))
        button.setAttribute('title', button.textContent ?? '');
      painted = '';
      refresh();
    },
  };
}
