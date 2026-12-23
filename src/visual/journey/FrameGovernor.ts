/**
 * Cadence et définition du rendu, décidées d'après ce que l'appareil tient
 * réellement et non d'après sa largeur d'écran.
 *
 * - En activité (défilement, passage, vue 3D) : environ 60 images par seconde,
 *   toujours un diviseur entier de l'écran pour éviter les à-coups. Au repos,
 *   la moitié suffit aux respirations lentes.
 * - La définition part au plus haut et descend par paliers si l'affichage
 *   ralentit. Si même le dernier palier ne change rien, la définition n'était
 *   pas en cause (mode économie d'énergie) : on la rétablit.
 *
 * Module pur : le temps est fourni par le ticker unique.
 */
export const QUALITY_LEVELS = [1, 0.8, 0.64, 0.5] as const;

/** Tics observés avant chaque décision : environ 0,8 s à 60 Hz. */
const WINDOW = 48;
/** Part des tics retenue : une pause isolée ne compte pas. */
const KEPT = Math.floor(WINDOW * 0.9);
/** Ralentissement toléré par rapport au rafraîchissement de l'écran. */
const SLOW = 1.3;
/** Au-delà, ce n'est plus une image lente mais une interruption (onglet, veille). */
const INTERRUPTION_MS = 400;
/** Délai après lequel une scène immobile passe à demi-cadence. */
const REST_MS = 4000;
/** Mise en route, redimensionnement : les premières images ne sont pas représentatives. */
const SETTLE_MS = 1200;
/** Stabilité exigée avant l'unique nouvel essai en haute définition. */
const RETRY_MS = 20000;

export class FrameGovernor {
  private readonly deltas: number[] = [];
  private previous = 0;
  private refreshMs = 1000 / 60;
  private levelIndex = 0;
  private count = 0;
  private busyUntil = 0;
  private ignoreUntil = 0;
  private reference = 0;
  private lowered = 0;
  private retried = false;
  private conceded = false;

  constructor(
    /** Appareil modeste ou économie de données : demi-cadence, sans repos plein régime. */
    private economy = false
  ) {}

  /** Facteur appliqué à la définition de base. */
  get scale(): number {
    return QUALITY_LEVELS[this.levelIndex];
  }

  get level(): number {
    return this.levelIndex;
  }

  /** Durée d'un rafraîchissement de l'écran (ms). */
  get refresh(): number {
    return this.refreshMs;
  }

  setEconomy(on: boolean): void {
    this.economy = on;
  }

  /** Ignore les prochaines images : la charge du moment n'est pas celle du rendu. */
  settle(now: number): void {
    this.deltas.length = 0;
    this.previous = 0;
    this.ignoreUntil = now + SETTLE_MS;
  }

  /** Nombre de rafraîchissements par image dessinée. */
  stride(now: number): number {
    const base = Math.max(1, Math.floor(1000 / this.refreshMs / 60 + 0.35));
    const resting = now >= this.busyUntil;
    return this.economy || resting ? base * 2 : base;
  }

  /** Appelé à chaque tic ; vrai quand il faut dessiner. */
  tick(now: number, active: boolean): boolean {
    if (active) this.busyUntil = now + (this.economy ? 0 : REST_MS);
    this.observe(now);
    this.count += 1;
    if (this.count < this.stride(now)) return false;
    this.count = 0;
    return true;
  }

  private observe(now: number): void {
    const delta = now - this.previous;
    const first = this.previous === 0;
    this.previous = now;
    if (first || now < this.ignoreUntil) return;
    if (delta <= 0 || delta > INTERRUPTION_MS) {
      this.deltas.length = 0;
      return;
    }
    this.deltas.push(delta);
    if (this.deltas.length < WINDOW) return;
    const sorted = this.deltas.sort((a, b) => a - b);
    const median = sorted[WINDOW >> 1];
    let sum = 0;
    for (let i = 0; i < KEPT; i++) sum += sorted[i];
    this.deltas.length = 0;
    this.decide(now, median, sum / KEPT);
  }

  private decide(now: number, median: number, average: number): void {
    // Un écran plus rapide que supposé se reconnaît à ses tics plus serrés.
    if (median < this.refreshMs * 0.93) this.refreshMs = Math.max(4, median);
    if (average <= this.refreshMs * SLOW) {
      if (
        this.levelIndex > 0 &&
        !this.retried &&
        now - this.lowered > RETRY_MS
      ) {
        this.retried = true;
        this.levelIndex -= 1;
        this.settle(now);
      }
      return;
    }
    if (this.conceded) return;
    if (this.levelIndex === 0) this.reference = average;
    if (this.levelIndex < QUALITY_LEVELS.length - 1) {
      this.levelIndex += 1;
      this.lowered = now;
      this.settle(now);
      return;
    }
    this.conceded = true;
    // Aucun gain du premier au dernier palier : l'écran lui-même est ralenti.
    if (average > this.reference * 0.92) {
      this.levelIndex = 0;
      this.refreshMs = median;
      this.settle(now);
    } else this.economy = true;
  }
}
