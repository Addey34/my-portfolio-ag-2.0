import {
  Color,
  Mesh,
  PerspectiveCamera,
  SRGBColorSpace,
  Scene,
  Texture,
  Vector4,
  WebGLRenderer,
  type Object3D,
} from 'three';
import { prefersReducedMotion } from '@/core/motion';
import type { ExplorationKind } from './explorationState';
import { FrameGovernor } from './journey/FrameGovernor';
import { JourneyDirector } from './journey/JourneyDirector';
import {
  CAMERA_DISTANCE,
  CAMERA_FOV,
  COLUMN_MIN_WIDTH,
} from './journey/layout';
import { revealAll, type PartHit } from './journey/pieces';
import { eased } from './journey/signals';
import type { PieceId } from './journey/story';
import type { VisualState } from './types';

/** Définition maximale du tampon (pixels) et densité maximale par disposition. */
const PIXEL_BUDGET = 3_700_000;
const ECONOMY_BUDGET = 1_000_000;
const MAX_DENSITY = 2;
/** Un geste récent repousse les préparations d'avance (ms). */
const QUIET_MS = 180;
/** Retour du regard au repos, et passage d'un accent à l'autre (ms). */
const POINTER_MS = 240;
const ACCENT_MS = 400;
/** Point regardé quand aucun pointeur ne guide la sculpture. */
const REST_POINTER = { x: 0.72, y: 0.42 } as const;
/** Au-delà, la scène se montre même si le pilote n'a pas confirmé ses programmes (ms). */
const PATIENCE_MS = 8000;

export interface RenderDiagnostics {
  /** Images dessinées depuis l'ouverture. */
  frames: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  pixelRatio: number;
  /** Palier de définition et rafraîchissement mesurés par le régulateur. */
  level: number;
  refresh: number;
}

/** WebKit sous Windows ne recompose pas une surface réallouée : la première taille y reste. */
const fixedSurface = (): boolean =>
  /^Win/.test(navigator.platform) &&
  /AppleWebKit\//.test(navigator.userAgent) &&
  !/(?:Chrome|Chromium|Edg|OPR)\//.test(navigator.userAgent);

/**
 * Moteur unique de la scène : un renderer, un canvas, aucune boucle propre.
 * Il possède le tampon, la caméra, la cadence et la préparation des pièces ;
 * `JourneyDirector` décide de ce qui s'affiche.
 *
 * Sans WebGL, la toile est masquée et le contenu HTML reste complet.
 */
export class StoryWorld3D {
  private readonly renderer: WebGLRenderer | null;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(
    CAMERA_FOV,
    1,
    0.1,
    CAMERA_DISTANCE * 4
  );
  private readonly journey: JourneyDirector | null = null;
  private readonly governor = new FrameGovernor();
  private readonly probe = document.createElement('div');
  private readonly abort = new AbortController();
  private readonly reduced = prefersReducedMotion();
  private readonly fixed = fixedSurface();
  private readonly pointer = { ...REST_POINTER } as { x: number; y: number };
  private readonly aim = { ...REST_POINTER } as { x: number; y: number };
  private readonly accent = new Color('#6ea8ff');
  private readonly accentGoal = new Color('#6ea8ff');
  private state: VisualState | null = null;
  private animated = true;
  private interactive = false;
  private economy = false;
  private paused = false;
  private lost = false;
  private stale = true;
  private sized = false;
  /** Dernier écran mesuré : largeur, hauteur, densité et mode. */
  private screen = '';
  private density = 1;
  private level = 0;
  private lastTime = 0;
  private lastDraw = 0;
  private lastScroll = Number.NaN;
  private quietAt = 0;
  private moving = false;
  /** Pièce en cours de préparation ; `opened` quand la première est à l'écran. */
  private preparing = false;
  private opened = false;
  private complete = false;
  private epoch = 0;
  private patience = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly options: {
      /** Économie de données : les pièces ne se préparent qu'à l'approche. */
      saveData?: boolean;
    } = {}
  ) {
    this.renderer = this.createRenderer();
    if (!this.renderer) return;
    this.camera.position.set(0, 0, CAMERA_DISTANCE);
    this.probe.style.cssText =
      'position:fixed;inset:0 auto auto 0;width:0;height:100svh;visibility:hidden;pointer-events:none';
    document.body.append(this.probe);
    canvas.style.visibility = 'hidden';
    this.journey = new JourneyDirector(
      this.scene,
      this.camera,
      canvas,
      this.renderer,
      () => this.invalidate()
    );
    this.listen();
    this.resize();
    this.waitForOpening();
    if (
      import.meta.env.DEV ||
      new URLSearchParams(location.search).has('trace')
    )
      window.__journey = {
        state: () => this.journey!.state(),
        stats: () => this.getRenderDiagnostics(),
      };
  }

  private createRenderer(): WebGLRenderer | null {
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({
        canvas: this.canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      this.canvas.hidden = true;
      return null;
    }
    // Lire le journal de compilation est synchrone et gèle le fil principal :
    // seul le développement s'en sert.
    renderer.debug.checkShaderErrors =
      import.meta.env.DEV &&
      !new URLSearchParams(location.search).has('no-shader-log');
    renderer.setClearColor('#000000', 0);
    renderer.outputColorSpace = SRGBColorSpace;
    return renderer;
  }

  private listen(): void {
    const { signal } = this.abort;
    const passive = { passive: true, signal };
    window.addEventListener('resize', () => this.resize(), passive);
    const quiet = () => (this.quietAt = this.lastTime);
    window.addEventListener('pointerdown', quiet, passive);
    window.addEventListener('keydown', quiet, passive);
    window.addEventListener(
      'pointermove',
      (event) => {
        if (!this.interactive || this.reduced || event.pointerType === 'touch')
          return;
        this.aim.x = event.clientX / Math.max(1, window.innerWidth);
        this.aim.y = event.clientY / Math.max(1, window.innerHeight);
      },
      passive
    );
    document.documentElement.addEventListener(
      'pointerleave',
      () => Object.assign(this.aim, REST_POINTER),
      passive
    );
    document.addEventListener(
      'visibilitychange',
      () => {
        this.lastTime = 0;
        this.governor.settle(performance.now());
        this.invalidate();
      },
      { signal }
    );
    this.canvas.addEventListener(
      'webglcontextlost',
      (event) => {
        event.preventDefault();
        this.lost = true;
        this.epoch += 1;
        this.preparing = false;
        this.canvas.style.visibility = 'hidden';
      },
      { signal }
    );
    this.canvas.addEventListener(
      'webglcontextrestored',
      () => {
        // Three recrée ses programmes et ses tampons ; il reste à tout transférer de nouveau.
        this.lost = false;
        this.opened = this.complete = false;
        this.screen = '';
        this.journey?.restore();
        this.resize();
        this.waitForOpening();
      },
      { signal }
    );
  }

  /** Demande une image, même quand rien ne bouge. */
  invalidate(): void {
    this.stale = true;
  }

  setVisualState(state: VisualState): void {
    // La première couleur est celle du chapitre d'arrivée, sans fondu.
    if (!this.state) this.accent.set(state.accent);
    this.state = state;
    this.accentGoal.set(state.accent);
    this.invalidate();
  }

  canExplore(kind: ExplorationKind): boolean {
    return (
      this.opened && !this.lost && !this.paused && !!this.journey?.isReady(kind)
    );
  }

  /** Partie de la sculpture sous un point de l'écran. */
  pick(clientX: number, clientY: number): PartHit | null {
    const box = this.canvas.getBoundingClientRect();
    if (!box.width || !box.height) return null;
    return (
      this.journey?.pick(
        ((clientX - box.left) * 2) / box.width - 1,
        1 - ((clientY - box.top) * 2) / box.height
      ) ?? null
    );
  }

  getRenderDiagnostics(): RenderDiagnostics | null {
    if (!this.renderer) return null;
    const { render, memory } = this.renderer.info;
    return {
      frames: render.frame,
      calls: render.calls,
      triangles: render.triangles,
      geometries: memory.geometries,
      textures: memory.textures,
      pixelRatio: this.density,
      level: this.governor.level,
      refresh: this.governor.refresh,
    };
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.canvas.toggleAttribute('data-paused', paused);
    this.canvas.style.visibility = paused || !this.opened ? 'hidden' : '';
    this.lastTime = 0;
    this.governor.settle(performance.now());
    this.invalidate();
  }

  setAnimated(on: boolean): void {
    this.animated = on;
    this.invalidate();
  }

  setInteractive(on: boolean): void {
    this.interactive = on;
    if (!on) Object.assign(this.aim, REST_POINTER);
  }

  /** Appareil modeste ou économie de données : définition et cadence réduites. */
  setLiteMode(on: boolean): void {
    if (this.economy === on) return;
    this.economy = on;
    this.governor.setEconomy(on);
    this.resize();
  }

  /**
   * Nouvel écran, annoncé par `world-resized`. Sur téléphone, la barre d'adresse
   * qui se replie envoie des redimensionnements sans changer l'écran de
   * référence : ceux-là ne réallouent rien et laissent la vue 3D ouverte.
   */
  resize(): void {
    const { renderer, journey, camera } = this;
    if (!renderer || !journey) return;
    const width = Math.max(1, document.documentElement.clientWidth);
    const height = Math.max(
      1,
      (width < COLUMN_MIN_WIDTH && this.probe.offsetHeight) ||
        window.innerHeight
    );
    const { devicePixelRatio } = window;
    const screen = [width, height, devicePixelRatio, this.economy].join();
    if (screen === this.screen) return;
    this.screen = screen;
    const frame = journey.resize(width, height);
    camera.aspect = frame.width / frame.height;
    camera.setViewOffset(
      frame.width,
      frame.height,
      frame.left,
      frame.top,
      frame.canvasWidth,
      frame.canvasHeight
    );
    this.allocate(frame.canvasWidth, frame.canvasHeight);
    this.governor.settle(performance.now());
    this.invalidate();
    window.dispatchEvent(new Event('world-resized'));
  }

  /** Tampon à la bonne définition. */
  private allocate(width: number, height: number): void {
    const { renderer } = this;
    this.level = this.governor.level;
    if (!renderer || (this.fixed && this.sized)) return;
    const limited = this.economy || this.fixed;
    const budget = limited ? ECONOMY_BUDGET : PIXEL_BUDGET;
    const density =
      Math.min(
        limited ? 1 : MAX_DENSITY,
        window.devicePixelRatio || 1,
        Math.sqrt(budget / (width * height))
      ) * this.governor.scale;
    this.density = density;
    this.sized = true;
    renderer.setPixelRatio(density);
    renderer.setSize(width, height, false);
  }

  /** Appelée par le ticker unique, `time` en millisecondes. */
  render(time: number): void {
    const { journey, renderer } = this;
    if (!renderer || !journey || this.paused || this.lost) return;
    if (document.hidden) return;
    const dt = this.lastTime ? Math.min(100, time - this.lastTime) : 16;
    this.lastTime = time;
    const scrollY = window.scrollY;
    const scrolled = Math.abs(scrollY - this.lastScroll) > 0.5;
    this.lastScroll = scrollY;
    if (scrolled) this.quietAt = time;
    this.prepare(time);
    if (!this.opened) return;

    const alive = this.animated && !this.reduced;
    const guided = this.follow(alive ? dt : 1000);
    const exploring = !!this.state?.exploration.kind;
    const active = scrolled || guided || exploring || this.moving;
    // Sans animation, seules les interactions et l'heure affichée redessinent.
    const due = alive
      ? this.governor.tick(time, active)
      : active || time - this.lastDraw >= 1000;
    if (!due && !this.stale) return;
    this.stale = false;
    if (this.governor.level !== this.level)
      this.allocate(journey.frame.canvasWidth, journey.frame.canvasHeight);

    const elapsed = this.lastDraw ? Math.min(250, time - this.lastDraw) : 16;
    this.lastDraw = time;
    const view = journey.update({
      dt: elapsed,
      time: alive ? time / 1000 : 0,
      scrollY,
      animated: alive,
      pointer: this.pointer,
      accent: this.accent,
      exploration: this.state?.exploration,
      density: this.density,
      explorable: this.interactive ? (this.state?.scene ?? null) : null,
    });
    this.moving = view.moving;
    if (!view.visible) return;
    journey.bake();
    renderer.render(this.scene, this.camera);
  }

  /** Rapproche le regard et l'accent de leurs cibles ; vrai tant qu'ils bougent. */
  private follow(dt: number): boolean {
    const k = eased(dt, POINTER_MS);
    const dx = this.aim.x - this.pointer.x;
    const dy = this.aim.y - this.pointer.y;
    this.pointer.x += dx * k;
    this.pointer.y += dy * k;
    const { accent, accentGoal } = this;
    const tint =
      Math.abs(accent.r - accentGoal.r) +
      Math.abs(accent.g - accentGoal.g) +
      Math.abs(accent.b - accentGoal.b);
    if (tint > 0.004) accent.lerp(accentGoal, eased(dt, ACCENT_MS));
    else accent.copy(accentGoal);
    return Math.abs(dx) + Math.abs(dy) > 0.004 || tint > 0.004;
  }

  // ------------------------------------------------------------ préparation

  /**
   * Une pièce à la fois : celle que le lecteur regarde passe devant, les autres
   * attendent un moment calme. Chacune est construite, compilée puis transférée
   * avant de pouvoir apparaître : aucune image ne gèle à son arrivée.
   */
  private prepare(time: number): void {
    const { journey } = this;
    if (!journey || this.preparing || this.complete) return;
    const [next] = journey.waiting();
    if (!next) {
      this.complete = true;
      window.dispatchEvent(new Event('world-resources-ready'));
      return;
    }
    const wanted = next === journey.state().piece || !this.opened;
    const calm = time - this.quietAt > QUIET_MS;
    if (!wanted && (!calm || this.options.saveData)) return;
    void this.preparePiece(next);
  }

  private async preparePiece(id: PieceId): Promise<void> {
    const { journey, renderer, epoch } = this;
    if (!journey || !renderer) return;
    this.preparing = true;
    const current = () => epoch === this.epoch && !this.lost;
    try {
      const { root } = journey.build(id);
      // Les lumières viennent de la scène, les matières de la seule pièce.
      await Promise.all([
        renderer.compileAsync(root, this.camera, this.scene),
        this.opened ? undefined : journey.prepareSet(),
      ]);
      if (!current()) return;
      // Les étiquettes se peignent avant l'envoi : leurs textures ne partent qu'une fois.
      journey.stagePiece(id, this.density);
      for (const texture of texturesOf(root)) {
        await nextTask();
        if (!current()) return;
        renderer.initTexture(texture);
      }
      await nextTask();
      if (!current()) return;
      this.transfer(id);
    } catch {
      // Un pilote peut refuser la compilation anticipée : le premier dessin s'en chargera.
    }
    if (!current()) return;
    journey.markReady(id, this.opened ? 0 : 1);
    if (!this.opened) this.open();
    window.dispatchEvent(new Event('object-exploration-ready'));
    // Relâché en dernier : la pièce suivante se construit dans une autre tâche.
    this.preparing = false;
  }

  /** Dessine la pièce dans un seul pixel : ses tampons rejoignent la carte graphique. */
  private transfer(id: PieceId): void {
    const { journey, renderer } = this;
    if (!journey || !renderer) return;
    journey.stagePiece(id, this.density);
    const restoreView = revealAll(journey.build(id).root);
    const scissor = renderer.getScissor(new Vector4());
    renderer.setScissorTest(true);
    renderer.setScissor(0, 0, 1, 1);
    renderer.render(this.scene, this.camera);
    renderer.setScissor(scissor);
    renderer.setScissorTest(false);
    restoreView();
    this.invalidate();
  }

  /** Un pilote qui ne confirme jamais ses programmes ne garde pas la scène cachée. */
  private waitForOpening(): void {
    window.clearTimeout(this.patience);
    this.patience = window.setTimeout(() => this.open(), PATIENCE_MS);
  }

  /** Première image : la scène peut être montrée. */
  private open(): void {
    if (this.opened || !this.renderer) return;
    window.clearTimeout(this.patience);
    this.opened = true;
    this.governor.settle(performance.now());
    window.dispatchEvent(new Event('world-ready'));
    this.invalidate();
    this.render(this.lastTime || performance.now());
    this.canvas.style.visibility = this.paused ? 'hidden' : '';
    window.dispatchEvent(new Event('world-settled'));
  }

  destroy(): void {
    this.epoch += 1;
    window.clearTimeout(this.patience);
    this.abort.abort();
    this.probe.remove();
    this.journey?.dispose();
    this.renderer?.dispose();
    delete window.__journey;
  }
}

/** Rend la main au navigateur entre deux étapes. */
const nextTask = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

function texturesOf(root: Object3D): Set<Texture> {
  const textures = new Set<Texture>();
  root.traverse((node) => {
    if (!(node instanceof Mesh)) return;
    const list = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of list)
      for (const value of Object.values(material))
        if (value instanceof Texture) textures.add(value);
  });
  return textures;
}

declare global {
  interface Window {
    /** Lecture seule, pour les tests et les mesures (développement ou `?trace`). */
    __journey?: {
      state(): ReturnType<JourneyDirector['state']>;
      stats(): RenderDiagnostics | null;
    };
  }
}
