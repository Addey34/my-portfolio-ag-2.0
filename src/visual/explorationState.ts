export type ExplorationKind =
  'stack' | 'contact' | 'galaxy' | 'ludora' | 'magnotes';

export const EXPLORATION_PART_COUNT: Record<ExplorationKind, number> = {
  stack: 4,
  contact: 1,
  galaxy: 3,
  ludora: 3,
  magnotes: 3,
};

/** Technologies par famille : le cube de la Stack permet de choisir une technologie précise. */
export const STACK_COMPONENT_COUNT = 6;

export interface ExplorationState {
  kind: ExplorationKind | null;
  selected: number;
  /** Technologie choisie dans la famille (Stack seulement), de 0 à 5 ; −1 = aucune. */
  component: number;
  amount: number;
  turn: number;
  dragging: boolean;
  revision: number;
}

const bounded = (value: number, low: number, high: number): number =>
  Number.isFinite(value) ? Math.max(low, Math.min(high, value)) : low;

/** État volontaire distinct du récit et des cinq projections métier. Aucun temps ni DOM. */
export class ExplorationModel {
  private readonly current: ExplorationState = {
    kind: null,
    selected: 0,
    component: -1,
    amount: 0,
    turn: 0,
    dragging: false,
    revision: 0,
  };
  private checkpoint: Pick<
    ExplorationState,
    'selected' | 'component' | 'amount' | 'turn'
  > | null = null;

  get state(): Readonly<ExplorationState> {
    return this.current;
  }

  enter(kind: ExplorationKind): void {
    this.exit();
    this.current.kind = kind;
    this.current.revision++;
  }

  set(
    values: Partial<
      Pick<ExplorationState, 'selected' | 'component' | 'amount' | 'turn'>
    >
  ): void {
    if (!this.current.kind) return;
    if (values.selected !== undefined) {
      const next = Math.round(
        bounded(
          values.selected,
          0,
          EXPLORATION_PART_COUNT[this.current.kind] - 1
        )
      );
      // Changer de famille abandonne la technologie choisie, sauf si elle est donnée.
      if (next !== this.current.selected && values.component === undefined)
        this.current.component = -1;
      this.current.selected = next;
    }
    if (values.component !== undefined)
      this.current.component =
        this.current.kind === 'stack'
          ? Math.round(bounded(values.component, -1, STACK_COMPONENT_COUNT - 1))
          : -1;
    if (values.amount !== undefined)
      this.current.amount = bounded(values.amount, 0, 1);
    if (values.turn !== undefined)
      this.current.turn = bounded(values.turn, -2.4, 2.4);
    this.current.revision++;
  }

  reset(): void {
    this.checkpoint = null;
    this.current.dragging = false;
    this.set({ selected: 0, component: -1, amount: 0, turn: 0 });
  }

  beginGesture(): void {
    if (!this.current.kind || this.checkpoint) return;
    this.checkpoint = {
      selected: this.current.selected,
      component: this.current.component,
      amount: this.current.amount,
      turn: this.current.turn,
    };
    this.current.dragging = true;
    this.current.revision++;
  }

  endGesture(cancel = false): void {
    if (!this.checkpoint) return;
    if (cancel) this.set(this.checkpoint);
    this.checkpoint = null;
    this.current.dragging = false;
    this.current.revision++;
  }

  exit(): void {
    this.checkpoint = null;
    this.current.kind = null;
    this.current.selected = 0;
    this.current.component = -1;
    this.current.amount = 0;
    this.current.turn = 0;
    this.current.dragging = false;
    this.current.revision++;
  }
}

/** Le sceau se décolle, le rabat bascule, puis le papier glisse de la poche. */
export function letterOpening(amount: number): {
  seal: number;
  flap: number;
  paper: number;
} {
  const smooth = (n: number) => {
    const t = bounded(n, 0, 1);
    return t * t * (3 - 2 * t);
  };
  return {
    seal: smooth(amount / 0.24),
    flap: smooth((amount - 0.24) / 0.42),
    paper: smooth((amount - 0.66) / 0.34),
  };
}
