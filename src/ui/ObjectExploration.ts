import { applyI18n, onLocaleChange, t } from '@/i18n';
import type { VisualDirector } from '@/visual/VisualDirector';
import { STACK_FAMILIES } from '@/visual/modular/stackLayout';
import {
  EXPLORATION_PART_COUNT,
  type ExplorationKind,
} from '@/visual/explorationState';

/** Un seul réglage visible. Les listes réutilisent les actions propres à chaque œuvre. */
export function lensToolbar(
  panel: HTMLElement,
  dialog: HTMLDialogElement,
  reset: HTMLElement
) {
  const tool = document.createElement('select');
  tool.className = 'ag-tool';
  const choice = document.createElement('select');
  choice.className = 'ag-choice';
  const close = panel.querySelector<HTMLButtonElement>('header button')!;
  panel.prepend(tool, choice);
  reset.classList.add('ag-reset');
  const tones = ['studio', 'amber', 'ice'];
  let tone = 'studio';
  function light(value: string) {
    tone = value;
    window.dispatchEvent(new CustomEvent('lens-tone', { detail: tone }));
    window.dispatchEvent(new Event('lens-change'));
  }
  let controls: HTMLElement[] = [];
  const ranges = Array.from(
    panel.querySelectorAll<HTMLElement>('.inspection-range')
  );
  let current = '';
  function draw() {
    const key = [
      tool.selectedIndex,
      tone,
      ...Array.from(
        panel.querySelectorAll('.inspection-parts button'),
        (b) => (b.textContent ?? '') + b.getAttribute('aria-pressed')
      ),
    ].join('|');
    if (current === key) return;
    current = key;
    const active = controls[tool.selectedIndex];
    for (const range of ranges)
      range.classList.toggle('ag-active', range === active);
    choice.hidden = !!active?.matches('label');
    if (choice.hidden) return;
    choice.setAttribute('aria-label', tool.selectedOptions[0].text);
    const buttons = Array.from(
      active?.querySelectorAll<HTMLButtonElement>('button:not([hidden])') ?? []
    );
    if (active) {
      choice.replaceChildren(
        ...buttons.map(
          (b) => new Option((b.textContent ?? '').replace(/^0\d\s+/, ''))
        )
      );
      choice.selectedIndex = buttons.findIndex(
        (b) => b.getAttribute('aria-pressed') === 'true'
      );
      const offset = choice.selectedIndex < 0 ? 1 : 0;
      if (offset) {
        const placeholder = new Option('—', '', true, true);
        placeholder.disabled = true;
        choice.add(placeholder, 0);
      }
      choice.onchange = () => buttons[choice.selectedIndex - offset]?.click();
    } else {
      choice.replaceChildren(
        ...tones.map((id) => new Option(t('inspect.light.' + id), id))
      );
      choice.value = tone;
      choice.onchange = () => light(choice.value);
    }
  }
  tool.onchange = draw;
  reset.addEventListener('click', () => {
    light('studio');
    current = '';
    queueMicrotask(draw);
  });
  dialog.addEventListener('close', () => light('studio'));
  return (piece: string) => {
    current = '';
    const en = document.documentElement.lang.startsWith('en');
    const names: Record<string, string> = en
      ? {
          freelance: 'Service',
          stack: 'Family',
          galaxy: 'Scale',
          ludora: 'Game',
          magnotes: 'View',
        }
      : {
          freelance: 'Prestation',
          stack: 'Famille',
          galaxy: 'Échelle',
          ludora: 'Jeu',
          magnotes: 'Vue',
        };
    const labels = [
      names[piece],
      en ? 'Technology' : 'Technologie',
      en ? 'Project' : 'Projet',
    ];
    tool.setAttribute('aria-label', en ? '3D control' : 'Réglage 3D');
    controls = Array.from(
      panel.querySelectorAll<HTMLElement>(
        '.inspection-parts:not([hidden]),.inspection-range:not([hidden])'
      )
    );
    tool.replaceChildren(
      ...controls.map(
        (el, i) =>
          new Option(
            el.querySelector('[data-explore-turn]')
              ? en
                ? 'Rotation'
                : 'Orientation'
              : piece === 'stack' && el.querySelector('input')
                ? en
                  ? 'Depth'
                  : 'Avancée'
                : el.matches('label')
                  ? el.textContent?.trim()
                  : labels[i]
          )
      ),
      new Option(t('inspect.light'))
    );
    reset.title = reset.textContent ?? '';
    close.title = close.textContent ?? '';
    draw();
    return draw;
  };
}
export function initObjectExploration(visual: VisualDirector): () => void {
  const abort = new AbortController();
  const signal = abort.signal;
  const entries = new Map<ExplorationKind, HTMLButtonElement>();
  for (const kind of [
    'stack',
    'galaxy',
    'ludora',
    'magnotes',
    'contact',
  ] as const) {
    const button = document.querySelector<HTMLButtonElement>(
      `[data-explore="${kind}"]`
    );
    if (!button) continue;
    entries.set(kind, button);
    button.addEventListener(
      'click',
      () => {
        if (visual.enterExploration(kind)) close.focus({ preventScroll: true });
      },
      { signal }
    );
  }
  const surface = document.createElement('div');
  surface.className = 'inspection-stage';
  surface.hidden = true;
  surface.tabIndex = 0;
  surface.setAttribute('role', 'group');
  surface.dataset.i18nAria = 'inspect.stage';
  surface.setAttribute('aria-describedby', 'inspection-hint');
  surface.innerHTML =
    '<span class="inspection-stage__caption" data-i18n="inspect.gesture"></span><span class="inspection-stage__corner" aria-hidden="true">↔</span>';
  const panel = document.createElement('section');
  panel.id = 'inspection-panel';
  panel.className = 'inspection-panel';
  panel.hidden = true;
  panel.dataset.lenisPrevent = '';
  panel.setAttribute('aria-labelledby', 'inspection-title');
  panel.innerHTML = `
    <header class="inspection-panel__head"><h3 id="inspection-title"></h3><button type="button" data-explore-close data-i18n="inspect.close"></button></header>
    <p id="inspection-hint" class="inspection-hint"></p>
    <div class="inspection-parts" role="group" data-i18n-aria="inspect.parts">
      <button type="button" data-explore-part="0" data-i18n="inspect.part.0"></button>
      <button type="button" data-explore-part="1" data-i18n="inspect.part.1"></button>
      <button type="button" data-explore-part="2" data-i18n="inspect.part.2"></button>
      <button type="button" data-explore-part="3" data-i18n="inspect.part.3"></button>
    </div>
    <div class="inspection-parts inspection-techs" role="group" data-i18n-aria="inspect.techs" data-explore-techs hidden></div>
    <div class="inspection-parts inspection-products" role="group" data-i18n-aria="folio.stack.lens" data-explore-products hidden></div>
    <label class="inspection-range"><span data-explore-amount-label></span><input type="range" min="0" max="100" value="0" step="1" data-explore-amount /></label>
    <label class="inspection-range"><span data-i18n="inspect.turn"></span><input type="range" min="-140" max="140" value="0" step="5" data-explore-turn /></label>
    <p class="inspection-reading" aria-live="polite" data-explore-reading></p>
    <button type="button" class="inspection-reset" data-explore-reset data-i18n="inspect.reset"></button>`;
  const cabinet = document.createElement('dialog');
  cabinet.className = 'ag-view';
  cabinet.setAttribute('aria-labelledby', 'inspection-title');
  let prepare: ReturnType<typeof lensToolbar> | undefined;
  let redraw: (() => void) | undefined;
  cabinet.dataset.lenisPrevent = '';
  document.body.append(surface, panel, cabinet);
  window.addEventListener('lens-change', () => visual.invalidateLens(), {
    signal,
  });
  const close = panel.querySelector<HTMLButtonElement>('[data-explore-close]')!;
  // Réutiliser les commandes de la page pour garder le même filtre dans la vue 3D.
  const products = panel.querySelector<HTMLElement>('[data-explore-products]')!;
  const choices = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.stack-lens [data-lens]')
  );
  const copies = choices.map((choice) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.exploreProduct = choice.dataset.lens;
    button.addEventListener('click', () => choice.click(), { signal });
    products.append(button);
    return button;
  });
  const paintProducts = () =>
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
  window.addEventListener('stack-lens', paintProducts, { signal });
  const amount = panel.querySelector<HTMLInputElement>(
    '[data-explore-amount]'
  )!;
  const turn = panel.querySelector<HTMLInputElement>('[data-explore-turn]')!;
  let lastKind: ExplorationKind | null = null;
  // Focus à rendre au bouton d'entrée dès qu'il est de nouveau actif (il peut être grisé un instant).
  let pendingFocus: ExplorationKind | null = null;
  let pendingTimer = 0;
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
  const launcher = (kind: ExplorationKind) =>
    document.querySelector<HTMLButtonElement>(
      '.ag-lens[data-piece=' + kind + ']'
    ) ?? entries.get(kind);
  const refresh = (): void => {
    const state = visual.getState().exploration;
    const kind = state?.kind ?? null;
    if (!kind) {
      release();
      nativePanPending = false;
    }
    surface.hidden = panel.hidden = !kind;
    if (
      kind &&
      !cabinet.open &&
      document.documentElement.dataset.parcours === 'modulaire'
    ) {
      prepare ??= lensToolbar(
        panel,
        cabinet,
        panel.querySelector('.inspection-reset')!
      );
      cabinet.append(surface, panel);
      cabinet.show();
      panel.scrollTop = 0;
    } else if (!kind && cabinet.open) {
      cabinet.close();
      redraw = undefined;
    }
    document
      .querySelector('.ag-lens[aria-controls="inspection-panel"]')
      ?.setAttribute('aria-expanded', String(cabinet.open));
    if (kind && !cabinet.open) document.body.dataset.exploring = kind;
    else delete document.body.dataset.exploring;
    for (const [id, button] of entries) {
      button.disabled = !visual.canExplore(id);
      if (pendingFocus === id && !button.disabled) {
        pendingFocus = null;
        window.clearTimeout(pendingTimer);
        launcher(id)?.focus({ preventScroll: true });
      }
      button.setAttribute('aria-expanded', String(kind === id));
      const note = button.parentElement?.querySelector(
        '.inspection-availability'
      );
      if (note instanceof HTMLElement)
        note.hidden =
          !!canvas && !canvas.hidden && !canvas.hasAttribute('data-paused');
    }
    if (!kind || !state) return;
    lastKind = kind;
    panel.querySelector('#inspection-title')!.textContent = t(
      'inspect.title.' + kind
    );
    panel.querySelector('#inspection-hint')!.textContent = t(
      'inspect.hint.' + kind
    );
    panel.querySelector('[data-explore-amount-label]')!.textContent = t(
      'inspect.amount.' + kind
    );
    panel.querySelector<HTMLElement>('.inspection-parts')!.hidden =
      kind === 'contact';
    const parts = panel.querySelector<HTMLElement>('.inspection-parts')!;
    parts.setAttribute(
      'aria-label',
      t(kind === 'stack' ? 'inspect.parts' : 'inspect.parts.product')
    );
    panel
      .querySelectorAll<HTMLButtonElement>('[data-explore-part]')
      .forEach((button) => {
        const index = Number(button.dataset.explorePart);
        button.hidden = index >= EXPLORATION_PART_COUNT[kind];
        if (!button.hidden)
          button.textContent = t(
            kind === 'stack'
              ? `inspect.part.${index}`
              : `inspect.${kind}.part.${index}`
          );
        button.setAttribute(
          'aria-pressed',
          String(Number(button.dataset.explorePart) === state.selected)
        );
      });
    amount.value = String(Math.round(state.amount * 100));
    turn.value = String(Math.round((state.turn * 180) / Math.PI));
    // Technologies de la famille choisie : une par module du cube, dans l'ordre du HTML.
    const techs = panel.querySelector<HTMLElement>('[data-explore-techs]')!;
    techs.hidden = kind !== 'stack';
    products.hidden = kind !== 'stack';
    if (kind === 'stack') paintProducts();
    if (kind === 'stack') {
      const names = STACK_FAMILIES[state.selected]?.techs ?? [];
      if (techs.dataset.family !== String(state.selected)) {
        techs.dataset.family = String(state.selected);
        techs.replaceChildren(
          ...names.map((name, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.exploreTech = String(index);
            button.textContent = name;
            return button;
          })
        );
      }
      techs
        .querySelectorAll<HTMLButtonElement>('[data-explore-tech]')
        .forEach((button) =>
          button.setAttribute(
            'aria-pressed',
            String(Number(button.dataset.exploreTech) === state.component)
          )
        );
    }
    const reading =
      kind === 'stack'
        ? (state.component >= 0
            ? `${STACK_FAMILIES[state.selected]?.techs[state.component] ?? ''} · `
            : '') +
          (document
            .querySelectorAll('.stack-family__decision')
            .item(state.selected)
            ?.textContent?.trim() ?? '')
        : kind === 'contact'
          ? t(
              state.amount > 0.8
                ? 'inspect.letter.open'
                : 'inspect.letter.closed'
            )
          : t(`inspect.${kind}.reading.${state.selected}`);
    const live = panel.querySelector('[data-explore-reading]')!;
    if (live.textContent !== reading) live.textContent = reading;
    if (cabinet.open && prepare) {
      if (!redraw) redraw = prepare(kind);
      else redraw();
    }
  };
  const exit = (focus: boolean): void => {
    const kind = visual.getState().exploration?.kind ?? lastKind;
    release();
    visual.exitExploration();
    if (!focus || !kind) return;
    const entry = launcher(kind);
    if (entry && !entry.disabled) {
      entry.focus({ preventScroll: true });
      return;
    }
    // Bouton momentanément grisé : le focus lui est rendu dès son réveil (3 s au plus).
    pendingFocus = kind;
    window.clearTimeout(pendingTimer);
    pendingTimer = window.setTimeout(() => {
      pendingFocus = null;
    }, 3000);
  };
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (cabinet.open && !cabinet.contains(e.target as Node)) exit(false);
    },
    { signal }
  );
  cabinet.addEventListener(
    'cancel',
    (event) => {
      event.preventDefault();
      exit(true);
    },
    { signal }
  );
  close.addEventListener('click', () => exit(true), { signal });
  panel.querySelector('[data-explore-reset]')!.addEventListener(
    'click',
    () => {
      release();
      visual.resetExploration();
    },
    { signal }
  );
  panel
    .querySelectorAll<HTMLButtonElement>('[data-explore-part]')
    .forEach((button) =>
      button.addEventListener(
        'click',
        () =>
          visual.setExploration({
            selected: Number(button.dataset.explorePart),
          }),
        { signal }
      )
    );
  panel.addEventListener(
    'click',
    (event) => {
      const button = (event.target as Element).closest<HTMLButtonElement>(
        '[data-explore-tech]'
      );
      if (!button) return;
      const index = Number(button.dataset.exploreTech);
      const current = visual.getState().exploration?.component ?? -1;
      // Un second clic relâche la technologie : retour à la famille entière.
      visual.setExploration({ component: current === index ? -1 : index });
    },
    { signal }
  );
  amount.addEventListener(
    'input',
    () => visual.setExploration({ amount: Number(amount.value) / 100 }),
    { signal }
  );
  turn.addEventListener(
    'input',
    () => visual.setExploration({ turn: (Number(turn.value) * Math.PI) / 180 }),
    { signal }
  );
  surface.addEventListener(
    'pointerdown',
    (event) => {
      if (event.button !== 0 || gesture) return;
      // Le glissement conserve le jeu ou la projection choisi dans le cabinet.
      const current = visual.getState().exploration;
      const picked =
        (current?.kind === 'ludora' || current?.kind === 'magnotes') &&
        !document.documentElement.hasAttribute('data-before004')
          ? { part: current.selected, component: -1 }
          : visual.pickExplorationDetail(event.clientX, event.clientY);
      if (picked === null) return;
      const hit = picked.part;
      const state = visual.getState().exploration!;
      gesture = {
        id: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        turn: state.turn,
        amount: state.amount,
        moved: false,
      };
      visual.beginExplorationGesture();
      visual.setExploration({ selected: hit, component: picked.component });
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
      if (visual.getState().exploration?.kind === 'stack')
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
      if (!state?.kind) return;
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
      if (event.key === 'Escape' && visual.getState().exploration?.kind) {
        event.preventDefault();
        exit(true);
      }
    },
    { signal }
  );
  // Aucune interception des ancres : la navigation reste l'autorité et ferme le cabinet.
  document.addEventListener(
    'click',
    (event) => {
      if (
        visual.getState().exploration?.kind &&
        (event.target as Element | null)?.closest('a[href]')
      )
        exit(false);
    },
    { signal, capture: true }
  );
  window.addEventListener('blur', cancelGesture, { signal });
  window.addEventListener('resize', () => exit(false), { signal });
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) exit(false);
    },
    { signal }
  );
  window.addEventListener('world-ready', refresh, { signal });
  window.addEventListener('world-settled', refresh, { signal });
  // Un modèle peut finir son analyse après la transition et le premier préchauffage.
  window.addEventListener('object-exploration-ready', refresh, { signal });
  // Le contexte peut échouer après le montage des boutons, sans événement ready.
  const canvas = document.getElementById('world-3d');
  const availability = new MutationObserver(refresh);
  if (canvas)
    availability.observe(canvas, {
      attributes: true,
      attributeFilter: ['hidden', 'data-paused'],
    });
  document
    .getElementById('world-3d')
    ?.addEventListener('webglcontextlost', () => exit(false), { signal });
  const stopState = visual.onExplorationChange(refresh);
  const stopScene = visual.onSceneChange(refresh);
  const stopLocale = onLocaleChange(() => {
    exit(false);
    applyI18n(panel);
    applyI18n(surface);
    refresh();
  });
  for (const button of entries.values()) applyI18n(button.parentElement!);
  applyI18n(panel);
  applyI18n(surface);
  refresh();
  return () => {
    exit(false);
    abort.abort();
    availability.disconnect();
    stopState();
    stopScene();
    stopLocale();
    for (const button of entries.values()) button.parentElement?.remove();
    cabinet.remove();
    surface.remove();
    panel.remove();
  };
}
