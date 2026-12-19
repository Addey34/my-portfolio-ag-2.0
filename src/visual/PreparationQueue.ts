import type { VisualScene } from './types';

const ORDER: VisualScene[] = [
  'identity',
  'stack',
  'solutions',
  'selection',
  'galaxy',
  'ludora',
  'magnotes',
  'studies',
  'contact',
];

export interface PreparationJob {
  key: string;
  scene?: VisualScene;
  idleOnly?: boolean;
  run: () => void | Promise<void>;
}

/** Une tranche sur le ticker existant ; aucune minuterie ni boucle propre. */
export class PreparationQueue {
  private readonly jobs = new Map<string, PreparationJob & { at: number }>();
  private running = false;
  private generation = 0;
  private stopped = false;
  private lastActivity = -Infinity;
  private cooldown = 0;
  private lastTick = 0;
  private frameInterval = 16.7;

  constructor(
    private readonly now: () => number,
    private readonly onIdle?: () => void
  ) {}

  enqueue(job: PreparationJob): void {
    if (this.stopped) return;
    const previous = this.jobs.get(job.key);
    this.jobs.set(job.key, { ...job, at: previous?.at ?? this.now() });
  }

  get pending(): number {
    return this.jobs.size + Number(this.running);
  }

  tick(
    time: number,
    scene: VisualScene,
    interacting: boolean,
    suspended = false
  ): void {
    if (this.stopped) return;
    if (interacting) this.lastActivity = time;
    if (this.lastTick) {
      const interval = time - this.lastTick;
      if (interval > Math.max(40, this.frameInterval * 2))
        this.cooldown = time + 100;
      this.frameInterval += (interval - this.frameInterval) * 0.1;
    }
    this.lastTick = time;
    if (suspended || this.running || !this.jobs.size || time < this.cooldown)
      return;
    const index = ORDER.indexOf(scene);
    const score = (job: PreparationJob): number => {
      if (!job.scene) return -100;
      const distance = ORDER.indexOf(job.scene) - index;
      return distance === 0 ? 0 : distance === 1 ? 10 : 20 + Math.abs(distance);
    };
    let next: (PreparationJob & { at: number }) | undefined;
    for (const job of this.jobs.values()) {
      // Ne jamais forcer un préchargement spéculatif pendant un geste.
      if (job.idleOnly && time - this.lastActivity < 180) continue;
      if (!next || score(job) < score(next)) next = job;
    }
    if (!next) return;
    const essential = !next.scene || next.scene === scene;
    // Le fond ne force jamais son passage pendant un geste. Seule la ressource
    // demandée dispose d'une échéance, pour éviter sa famine en scroll continu.
    if (
      time - this.lastActivity < 180 &&
      next.scene &&
      !(essential && time - next.at >= 1500)
    )
      return;
    this.jobs.delete(next.key);
    this.running = true;
    const generation = this.generation;
    const started = this.now();
    let result: void | Promise<void>;
    try {
      result = next.run();
    } catch {
      result = undefined;
    }
    const cost = this.now() - started;
    if (cost > 8) this.cooldown = time + Math.min(200, cost * 2);
    void Promise.resolve(result)
      .catch(() => undefined)
      .finally(() => {
        if (generation === this.generation) {
          this.running = false;
          if (!this.jobs.size && !this.stopped) this.onIdle?.();
        }
      });
  }

  clear(): void {
    this.generation++;
    this.running = false;
    this.jobs.clear();
    this.resetClock();
  }

  resetClock(): void {
    this.lastTick = 0;
    this.frameInterval = 16.7;
    this.cooldown = 0;
  }

  destroy(): void {
    this.clear();
    this.stopped = true;
  }
}
