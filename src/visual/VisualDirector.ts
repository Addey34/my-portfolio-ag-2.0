import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PROJECTS } from '@/content/projects';
import type { StoryWorld3D, RenderDiagnostics } from '@/visual/StoryWorld3D';
import type { VisualScene, VisualState } from '@/visual/types';
import {
  ExplorationModel,
  type ExplorationKind,
  type ExplorationState,
} from './explorationState';

interface SceneTarget {
  selector: string;
  scene: VisualScene;
  accent: string;
}

type ExplorationSettings = Partial<
  Pick<ExplorationState, 'selected' | 'component' | 'amount' | 'turn'>
>;

/** Univers du récit, dans l'ordre de la page, et couleur que chacun donne à la scène. */
const TARGETS: readonly SceneTarget[] = [
  { selector: '#top', scene: 'identity', accent: '#6ea8ff' },
  { selector: '#stack', scene: 'stack', accent: '#8f7bff' },
  { selector: '#freelance', scene: 'solutions', accent: '#7dd3fc' },
  { selector: '#projects-intro', scene: 'selection', accent: '#ffb35f' },
  ...PROJECTS.map((project) => ({
    selector: `#${project.id}`,
    scene: project.id as VisualScene,
    accent: project.accent,
  })),
  { selector: '#studies', scene: 'studies', accent: '#bda3ff' },
  { selector: '#opensource', scene: 'opensource', accent: '#6fe3c4' },
  { selector: '#contact', scene: 'contact', accent: '#ffb15c' },
];

/** Univers visé par l'adresse : un lien profond l'ouvre directement. */
function targetOfHash(hash: string): SceneTarget | undefined {
  if (hash.length < 2) return undefined;
  const anchor = document.getElementById(hash.slice(1));
  const section = anchor?.closest('.offer-card')
    ? '#freelance'
    : anchor?.closest('#studies')
      ? '#studies'
      : hash === '#projects'
        ? '#projects-intro'
        : hash;
  return TARGETS.find((target) => target.selector === section);
}

/**
 * Source unique de l'état visuel : chapitre courant, accent et vue 3D ouverte.
 * Il ne dessine rien ; la scène 3D et l'interface lisent son état.
 */
export class VisualDirector {
  private readonly triggers: ScrollTrigger[] = [];
  private readonly sceneListeners = new Set<(scene: VisualScene) => void>();
  private readonly explorationListeners = new Set<() => void>();
  private readonly exploration = new ExplorationModel();
  private readonly state: VisualState;
  private field: StoryWorld3D | null = null;
  private paused = false;
  private interactive = true;
  private animated = true;
  private liteMode = false;

  constructor() {
    const { scene, accent } = targetOfHash(location.hash) ?? TARGETS[0];
    this.state = {
      scene,
      accent,
      exploration: this.exploration.state,
    };
    for (const target of TARGETS)
      this.triggers.push(
        ScrollTrigger.create({
          trigger: target.selector,
          start: 'top center',
          end: 'bottom center',
          onEnter: () => this.activate(target),
          onEnterBack: () => this.activate(target),
        })
      );
  }

  attachField(field: StoryWorld3D): void {
    this.field = field;
    field.setLiteMode(this.liteMode);
    field.setInteractive(this.interactive);
    field.setAnimated(this.animated);
    field.setVisualState(this.state);
    field.setPaused(this.paused);
    this.explorationChanged();
  }

  getState(): Readonly<VisualState> {
    return this.state;
  }

  onSceneChange(listener: (scene: VisualScene) => void): () => void {
    this.sceneListeners.add(listener);
    listener(this.state.scene);
    return () => this.sceneListeners.delete(listener);
  }

  private activate({ scene, accent }: SceneTarget): void {
    if (this.state.scene === scene) return;
    this.exitExploration();
    this.state.scene = scene;
    this.state.accent = accent;
    this.field?.setVisualState(this.state);
    for (const listener of this.sceneListeners) listener(scene);
  }

  // ---------------------------------------------------------------- vue 3D

  canExplore(kind: ExplorationKind): boolean {
    return (
      !this.paused &&
      this.interactive &&
      this.state.scene === kind &&
      !!this.field?.canExplore(kind)
    );
  }

  onExplorationChange(listener: () => void): () => void {
    this.explorationListeners.add(listener);
    return () => this.explorationListeners.delete(listener);
  }

  private explorationChanged(): void {
    this.field?.invalidate();
    for (const listener of this.explorationListeners) listener();
  }

  enterExploration(kind: ExplorationKind): boolean {
    if (!this.canExplore(kind)) return false;
    this.exploration.enter(kind);
    this.explorationChanged();
    return true;
  }

  setExploration(values: ExplorationSettings): void {
    this.exploration.set(values);
    this.explorationChanged();
  }

  resetExploration(): void {
    this.exploration.reset();
    this.explorationChanged();
  }

  exitExploration(): void {
    if (!this.exploration.state.kind) return;
    this.exploration.exit();
    this.explorationChanged();
  }

  beginExplorationGesture(): void {
    this.exploration.beginGesture();
    this.explorationChanged();
  }

  endExplorationGesture(cancel = false): void {
    this.exploration.endGesture(cancel);
    this.explorationChanged();
  }

  /** Partie touchée et, pour la baie, technologie touchée (−1 sinon). */
  pickExploration(
    x: number,
    y: number
  ): { part: number; component: number } | null {
    return this.field?.pick(x, y) ?? null;
  }

  // --------------------------------------------------------------- réglages

  setPaused(paused: boolean): void {
    if (paused) this.exitExploration();
    this.paused = paused;
    this.field?.setPaused(paused);
    this.explorationChanged();
  }

  setInteractive(on: boolean): void {
    if (!on) this.exitExploration();
    this.interactive = on;
    this.field?.setInteractive(on);
    this.explorationChanged();
  }

  setAnimated(on: boolean): void {
    this.exitExploration();
    this.animated = on;
    this.field?.setAnimated(on);
  }

  setLiteMode(on: boolean): void {
    this.liteMode = on;
    this.field?.setLiteMode(on);
  }

  isLiteMode(): boolean {
    return this.liteMode;
  }

  getRenderDiagnostics(): RenderDiagnostics | null {
    return this.field?.getRenderDiagnostics() ?? null;
  }

  // ----------------------------------------------------------------- ticker

  render(time: number): void {
    this.field?.render(time);
  }

  destroy(): void {
    for (const trigger of this.triggers) trigger.kill();
    this.sceneListeners.clear();
    this.explorationListeners.clear();
    this.field?.destroy();
  }
}
