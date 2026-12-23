import { SKILL_FAMILIES, baseSkills } from '@/content/skills';
import { applyI18n, onLocaleChange, t } from '@/i18n';
import { closesView, createLensToolbar } from '@/ui/lensToolbar';
import type { VisualDirector } from '@/visual/VisualDirector';
import {
  EXPLORATION_PART_COUNT,
  type ExplorationKind,
} from '@/visual/explorationState';

const PANEL = `
  <header class="inspection-panel__head"><h3 id="inspection-title"></h3><button type="button" data-explore-close data-i18n="inspect.close"></button></header>
  <p id="inspection-hint" class="inspection-hint"></p>
  <div class="inspection-parts" role="group" data-explore-parts>
    <button type="button" data-explore-part="0"></button>
    <button type="button" data-explore-part="1"></button>
    <button type="button" data-explore-part="2"></button>
    <button type="button" data-explore-part="3"></button>
  </div>
  <div class="inspection-parts" role="group" data-tool="sculpture.tool.technology" data-i18n-aria="inspect.techs" data-explore-techs></div>
  <div class="inspection-parts" role="group" data-tool="sculpture.tool.product" data-i18n-aria="folio.stack.lens" data-explore-products></div>
  <label class="inspection-range" data-explore-range><span data-explore-amount-label></span><input type="range" min="0" max="100" value="0" step="1" data-explore-amount /></label>
  <label class="inspection-range" data-tool="sculpture.tool.turn"><span data-i18n="inspect.turn"></span><input type="range" min="-140" max="140" value="0" step="5" data-explore-turn /></label>
  <p class="inspection-reading" aria-live="polite" data-explore-reading></p>
  <button type="button" class="inspection-reset" data-explore-reset data-i18n="inspect.reset"></button>`;

/** Technologies d'une famille : une par module de la baie, dans l'ordre de la page. */
const techsOf = (family: number): string[] =>
  SKILL_FAMILIES[family] ? baseSkills(SKILL_FAMILIES[family]) : [];

/**
 * Vue 3D des chapitres dont la sculpture a des parties à choisir : baie de
 * compétences, Galaxy, Ludora et MagNotes. Le bouton près de la sculpture
 * demande l'ouverture par l'événement `lens-chapter` ; la page derrière reste
 * lisible et utilisable, et la quitter ferme la vue.
 */
export function initObjectExploration(visual: VisualDirector): () => void {
  const abort = new AbortController();
  const signal = abort.signal;
  const cabinet = document.createElement('dialog');
  cabinet.className = 'ag-view';
  cabinet.setAttribute('aria-labelledby', 'inspection-title');
  cabinet.dataset.lenisPrevent = '';
  const surface = document.createElement('div');
  surface.className = 'inspection-stage';
  surface.tabIndex = 0;
  surface.setAttribute('role', 'group');
  surface.dataset.i18nAria = 'inspect.stage';
  surface.setAttribute('aria-describedby', 'inspection-hint');
  const panel = document.createElement('section');
  panel.id = 'inspection-panel';
  panel.className = 'inspection-panel';
  panel.setAttribute('aria-labelledby', 'inspection-title');
  panel.innerHTML = PANEL;
  cabinet.append(surface, panel);
  document.body.append(cabinet);

  const find = <T extends HTMLElement>(name: string): T =>
    panel.querySelector<T>(`[data-explore-${name}]`)!;
  const close = find<HTMLButtonElement>('close');
  const reset = find<HTMLButtonElement>('reset');
  const parts = find('parts');
  const techs = find('techs');
  const products = find('products');
  const range = find('range');
  const amount = find<HTMLInputElement>('amount');
  const turn = find<HTMLInputElement>('turn');
  const partButtons = Array.from(
    parts.querySelectorAll<HTMLButtonElement>('button')
  );
  const toolbar = createLensToolbar(panel, cabinet, reset);

  // Réutiliser les commandes de la page pour garder le même filtre dans la vue 3D.
  const choices = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.stack-lens [data-lens]')
  );
  const copies = choices.map((choice) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.addEventListener('click', () => choice.click(), { signal });
    products.append(button);
    return button;
  });
  const paintProducts = (): void =>
    copies.forEach((button, index) => {
      const choice = choices[index];
      button.textContent = choice.dataset.lens
        ? choice.textContent
        : t('folio.stack.all');
      button.setAttribute(
        'aria-pressed',
        choice.getAttribute('aria-pressed') ?? 'false'
      );
    });

  let lastKind: ExplorationKind | null = null;
  let nativePanPending = false;
  let gesture: {
    id: number;
    x: number;
    y: number;
    turn: number;
    amount: number;
    moved: boolean;
  } | null = null;
  const release = (): void => {
    const previous = gesture;
    gesture = null;
    if (previous && surface.hasPointerCapture(previous.id))
      surface.releasePointerCapture(previous.id);
  };

  const paintTechs = (family: number, chosen: number): void => {
    if (techs.dataset.family !== String(family)) {
      techs.dataset.family = String(family);
      techs.replaceChildren(
        ...techsOf(family).map((name, index) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.dataset.exploreTech = String(index);
          button.textContent = name;
          return button;
        })
      );
    }
    for (const button of techs.querySelectorAll<HTMLElement>('button'))
      button.setAttribute(
        'aria-pressed',
        String(Number(button.dataset.exploreTech) === chosen)
      );
  };
  /** Phrase lue par les lecteurs d'écran à chaque choix. */
  const readingOf = (
    kind: ExplorationKind,
    selected: number,
    component: number
  ): string => {
    if (kind !== 'stack') return t(`inspect.${kind}.reading.${selected}`);
    const decision = document
      .querySelectorAll('.stack-family__decision')
      .item(selected)
      ?.textContent?.trim();
    return [techsOf(selected)[component], decision].filter(Boolean).join(' · ');
  };

  const refresh = (): void => {
    const state = visual.getState().exploration;
    const { kind } = state;
    if (!kind) {
      release();
      nativePanPending = false;
      cabinet.close();
      return;
    }
    lastKind = kind;
    const stack = kind === 'stack';
    panel.querySelector('#inspection-title')!.textContent = t(
      `inspect.title.${kind}`
    );
    panel.querySelector('#inspection-hint')!.textContent = t(
      `inspect.hint.${kind}`
    );
    find('amount-label').textContent = t(`inspect.amount.${kind}`);
    range.dataset.tool = stack
      ? 'sculpture.tool.depth'
      : `inspect.amount.${kind}`;
    parts.dataset.tool = `sculpture.tool.${kind}`;
    parts.setAttribute(
      'aria-label',
      t(stack ? 'inspect.parts' : 'inspect.parts.product')
    );
    partButtons.forEach((button, index) => {
      button.hidden = index >= EXPLORATION_PART_COUNT[kind];
      if (button.hidden) return;
      button.textContent = t(
        stack ? `inspect.part.${index}` : `inspect.${kind}.part.${index}`
      );
      button.setAttribute('aria-pressed', String(index === state.selected));
    });
    amount.value = String(Math.round(state.amount * 100));
    turn.value = String(Math.round((state.turn * 180) / Math.PI));
    techs.hidden = products.hidden = !stack;
    if (stack) {
      paintProducts();
      paintTechs(state.selected, state.component);
    }
    const live = find('reading');
    const reading = readingOf(kind, state.selected, state.component);
    if (live.textContent !== reading) live.textContent = reading;
    if (cabinet.open) {
      toolbar.refresh();
      return;
    }
    toolbar.rebuild();
    cabinet.show();
    panel.scrollTop = 0;
  };
  const exit = (focus: boolean): void => {
    const kind = visual.getState().exploration.kind ?? lastKind;
    release();
    visual.exitExploration();
    if (focus && kind)
      document
        .querySelector<HTMLButtonElement>(`.ag-lens[data-piece="${kind}"]`)
        ?.focus({ preventScroll: true });
  };

  window.addEventListener(
    'lens-chapter',
    (event) => {
      const kind = (event as CustomEvent<ExplorationKind>).detail;
      if (visual.enterExploration(kind)) close.focus({ preventScroll: true });
    },
    { signal }
  );
  window.addEventListener('stack-lens', paintProducts, { signal });
  document.addEventListener(
    'pointerdown',
    (event) => {
      if (cabinet.open && !cabinet.contains(event.target as Node)) exit(false);
    },
    { signal }
  );
  close.addEventListener('click', () => exit(true));
  reset.addEventListener('click', () => {
    release();
    visual.resetExploration();
  });
  partButtons.forEach((button, index) =>
    button.addEventListener('click', () =>
      visual.setExploration({ selected: index })
    )
  );
  techs.addEventListener('click', (event) => {
    const button = (event.target as Element).closest<HTMLElement>('button');
    if (!button) return;
    const index = Number(button.dataset.exploreTech);
    // Un second clic relâche la technologie : retour à la famille entière.
    const same = visual.getState().exploration.component === index;
    visual.setExploration({ component: same ? -1 : index });
  });
  amount.addEventListener('input', () =>
    visual.setExploration({ amount: Number(amount.value) / 100 })
  );
  turn.addEventListener('input', () =>
    visual.setExploration({ turn: (Number(turn.value) * Math.PI) / 180 })
  );
  surface.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || gesture) return;
      // Le geste part de toute la zone ; saisir une partie la choisit aussi,
      // sauf pour Ludora et MagNotes, dont le choix se fait dans la barre.
      const state = visual.getState().exploration;
      const hit =
        state.kind === 'ludora' || state.kind === 'magnotes'
          ? null
          : visual.pickExploration(event.clientX, event.clientY);
      gesture = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        turn: state.turn,
        amount: state.amount,
        moved: false,
      };
      visual.beginExplorationGesture();
      if (hit)
        visual.setExploration({ selected: hit.part, component: hit.component });
      surface.setPointerCapture(event.pointerId);
    },
    { signal }
  );
  surface.addEventListener(
    'pointermove',
    (event) => {
      if (!gesture || gesture.id !== event.pointerId) return;
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (!gesture.moved && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
        visual.endExplorationGesture(true);
        release();
        // Garder la surface pendant le pan natif : ni disparition sous le doigt,
        // ni reprise de l'aimantation Lenis avant le relâchement.
        if (event.pointerType === 'touch') nativePanPending = true;
        else exit(false);
        return;
      }
      if (Math.abs(dx) > 5) gesture.moved = true;
      if (!gesture.moved) return;
      // pan-y arbitre le geste : ne pas annuler les événements tactiles natifs.
      if (visual.getState().exploration.kind === 'stack')
        visual.setExploration({ turn: gesture.turn + dx / 85 });
      else visual.setExploration({ amount: gesture.amount + dx / 150 });
    },
    { signal }
  );
  surface.addEventListener(
    'pointerup',
    (event) => {
      if (gesture?.id !== event.pointerId) return;
      visual.endExplorationGesture();
      release();
    },
    { signal }
  );
  const cancelGesture = (event?: Event): void => {
    if (gesture) {
      const nativePan = event?.type === 'pointercancel' && !gesture.moved;
      visual.endExplorationGesture(true);
      release();
      if (nativePan) nativePanPending = true;
    }
  };
  surface.addEventListener('pointercancel', cancelGesture, { signal });
  surface.addEventListener('lostpointercapture', cancelGesture, { signal });
  const finishNativePan = (): void => {
    if (nativePanPending) exit(false);
  };
  surface.addEventListener('touchend', finishNativePan, {
    signal,
    passive: true,
  });
  surface.addEventListener('touchcancel', finishNativePan, {
    signal,
    passive: true,
  });
  surface.addEventListener('wheel', () => exit(false), {
    signal,
    passive: true,
  });
  surface.addEventListener(
    'keydown',
    (event) => {
      const state = visual.getState().exploration;
      if (!state.kind) return;
      if (event.key === 'Home') {
        event.preventDefault();
        visual.resetExploration();
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        visual.setExploration(
          state.kind === 'stack'
            ? { turn: state.turn + direction * 0.15 }
            : { amount: state.amount + direction * 0.1 }
        );
      }
    },
    { signal }
  );
  document.addEventListener(
    'keydown',
    (event) => {
      if (!visual.getState().exploration.kind || !closesView(event)) return;
      event.preventDefault();
      exit(true);
    },
    { signal, capture: true }
  );
  // Aucune interception des ancres : la navigation reste l'autorité et ferme le cabinet.
  document.addEventListener(
    'click',
    (event) => {
      if (
        visual.getState().exploration.kind &&
        (event.target as Element | null)?.closest('a[href]')
      )
        exit(false);
    },
    { signal, capture: true }
  );
  window.addEventListener('blur', cancelGesture, { signal });
  window.addEventListener('world-resized', () => exit(false), { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) exit(false);
    },
    { signal }
  );
  document
    .getElementById('world-3d')
    ?.addEventListener('webglcontextlost', () => exit(false), { signal });
  const stopState = visual.onExplorationChange(refresh);
  const stopLocale = onLocaleChange(() => {
    exit(false);
    delete techs.dataset.family;
    applyI18n(cabinet);
  });
  applyI18n(cabinet);
  return () => {
    exit(false);
    abort.abort();
    stopState();
    stopLocale();
    cabinet.remove();
  };
}
