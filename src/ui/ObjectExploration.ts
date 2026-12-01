import { applyI18n, onLocaleChange, t } from '@/i18n';
import type { VisualDirector } from '@/visual/VisualDirector';
import {
  EXPLORATION_PART_COUNT,
  type ExplorationKind,
} from '@/visual/explorationState';

/** Cabinet non modal : capture locale, pan vertical natif et commandes HTML équivalentes. */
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
    const host = document.querySelector(
      kind === 'stack'
        ? '.stack__copy'
        : kind === 'contact'
          ? '.contact__primary'
          : `#${kind} .chapter__head`
    );
    if (!host) continue;
    const entry = document.createElement('span');
    entry.className = 'inspection-entry';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'inspection-launch';
    button.dataset.explore = kind;
    button.dataset.i18n = 'inspect.launch.' + kind;
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'inspection-panel');
    const note = document.createElement('span');
    note.className = 'inspection-availability';
    note.dataset.i18n = 'inspect.fallback';
    entry.append(button, note);
    host.append(entry);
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
    <label class="inspection-range"><span data-explore-amount-label></span><input type="range" min="0" max="100" value="0" step="1" data-explore-amount /></label>
    <label class="inspection-range"><span data-i18n="inspect.turn"></span><input type="range" min="-140" max="140" value="0" step="5" data-explore-turn /></label>
    <p class="inspection-reading" aria-live="polite" data-explore-reading></p>
    <button type="button" class="inspection-reset" data-explore-reset data-i18n="inspect.reset"></button>`;
  document.body.append(surface, panel);
  const close = panel.querySelector<HTMLButtonElement>('[data-explore-close]')!;
  const amount = panel.querySelector<HTMLInputElement>(
    '[data-explore-amount]'
  )!;
  const turn = panel.querySelector<HTMLInputElement>('[data-explore-turn]')!;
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
  const refresh = (): void => {
    const state = visual.getState().exploration;
    const kind = state?.kind ?? null;
    if (!kind) {
      release();
      nativePanPending = false;
    }
    surface.hidden = panel.hidden = !kind;
    if (kind) document.body.dataset.exploring = kind;
    else delete document.body.dataset.exploring;
    for (const [id, button] of entries) {
      button.disabled = !visual.canExplore(id);
      button.setAttribute('aria-expanded', String(kind === id));
      const note = button.nextElementSibling;
      if (note instanceof HTMLElement)
        note.hidden = !document.getElementById('world-3d')?.hidden;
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
    const reading =
      kind === 'stack'
        ? (document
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
  };
  const exit = (focus: boolean): void => {
    const kind = visual.getState().exploration?.kind ?? lastKind;
    release();
    visual.exitExploration();
    if (focus && kind) entries.get(kind)?.focus({ preventScroll: true });
  };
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
      const hit = visual.pickExploration(event.clientX, event.clientY);
      if (hit === null) return;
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
      visual.setExploration({ selected: hit });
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
    stopState();
    stopScene();
    stopLocale();
    for (const button of entries.values()) button.parentElement?.remove();
    surface.remove();
    panel.remove();
  };
}
