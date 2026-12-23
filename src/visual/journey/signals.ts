import { choose, newMachine, step as stepMachine } from './buildMachine';
import { approachView, automaticView } from './notesView';
import { techMask } from './productTech';

/** Durée de fabrication de chaque prestation par le portique (ms). */
const BUILD_MS = [2660, 2820, 3060, 2940] as const;
/** Constante de temps de la mise en avant d'un projet de la sélection (ms). */
const FOCUS_MS = 170;

/** Avancement d'un lissage exponentiel de constante `tau` pendant `dt` ms. */
export const eased = (dt: number, tau: number): number =>
  1 - Math.exp(-dt / tau);

/**
 * Ce que la page dit aux sculptures : projet survolé, produit lu, formulaire
 * ouvert, prestation choisie. Les valeurs sont lissées ici, une seule fois.
 */
export class PageSignals {
  /** Mise en avant des trois projets de la sélection, de 0 à 1. */
  readonly focus = [0, 0, 0];
  /** Technologies allumées ; `null` pour toutes. */
  mask: readonly boolean[] | null = null;
  /** Formulaire de contact ouvert. */
  draft = false;
  /** Vue de MagNotes, continue et cyclique. */
  notes = 0;
  readonly build = newMachine();

  private focused = -1;
  private readonly abort = new AbortController();

  constructor(private readonly changed: () => void) {
    const { signal } = this.abort;
    const passive = { signal, passive: true };
    const selection = document.getElementById('projects-intro');
    selection?.addEventListener('pointerover', (e) => this.point(e), passive);
    selection?.addEventListener('pointerout', () => this.point(null), passive);
    selection?.addEventListener('focusin', (e) => this.point(e), { signal });
    selection?.addEventListener('focusout', () => this.point(null), { signal });
    window.addEventListener(
      'stack-lens',
      (event) => {
        this.mask = techMask(
          (event as CustomEvent<{ product?: string | null }>).detail?.product
        );
        this.changed();
      },
      { signal }
    );
    // Le visiteur a pu choisir un produit avant l'arrivée de la scène.
    this.mask = techMask(
      document.querySelector<HTMLElement>(
        '.stack-lens [data-lens][aria-pressed="true"]'
      )?.dataset.lens
    );
    const draft = document.querySelector<HTMLDetailsElement>(
      '#contact .contact__disclosure'
    );
    this.draft = draft?.open ?? false;
    draft?.addEventListener(
      'toggle',
      () => {
        this.draft = draft.open;
        this.changed();
      },
      { signal }
    );
  }

  private point(event: Event | null): void {
    const target = event?.target;
    const row =
      target instanceof Element
        ? target.closest('.project-threshold__list a')
        : null;
    const rows = row
      ? Array.from(document.querySelectorAll('.project-threshold__list a'))
      : [];
    const index = row ? rows.indexOf(row) : -1;
    if (index === this.focused) return;
    this.focused = index;
    this.changed();
  }

  /** Prestation à fabriquer par le portique. */
  choose(index: number): void {
    choose(this.build, index, false, BUILD_MS.length);
    this.changed();
  }

  step(input: {
    dt: number;
    /** Secondes ; 0 en mouvement réduit. */
    time: number;
    animated: boolean;
    /** Avancement de l'arrivée dans les prestations. */
    arrival: number;
    /** Vue de MagNotes choisie par le visiteur. */
    view?: number;
    /** La sculpture de MagNotes est à l'écran. */
    notesShown: boolean;
  }): void {
    const { dt, time, animated, arrival, view, notesShown } = input;
    const k = animated ? eased(dt, FOCUS_MS) : 1;
    for (let i = 0; i < this.focus.length; i++)
      this.focus[i] += (Number(i === this.focused) - this.focus[i]) * k;
    stepMachine(this.build, dt, animated, arrival, (index) => BUILD_MS[index]);
    const goal = view ?? automaticView(time);
    this.notes =
      animated && notesShown ? approachView(this.notes, goal, dt / 1000) : goal;
  }

  dispose(): void {
    this.abort.abort();
  }
}
