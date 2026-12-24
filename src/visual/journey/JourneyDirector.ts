import {
  Group,
  Raycaster,
  Vector2,
  type Color,
  type PerspectiveCamera,
  type Scene,
  type WebGLRenderer,
} from 'three';
import type { ExplorationState } from '../explorationState';
import { disposeSculpture } from '../sculptures/kit';
import { SculptureDescriptions } from './descriptions';
import { STILL, gestureAt, type Gesture } from './gestures';
import {
  REACH,
  pixelsPerUnit,
  restSpot,
  stageFrame,
  toWorld,
  type Spot,
  type StageFrame,
} from './layout';
import { LensPanel, isChapterPiece } from './LensPanel';
import { LightRig } from './LightRig';
import { measurePage, type PageMap } from './page';
import {
  SIZES,
  buildPiece,
  galaxyZoom,
  viewRadius,
  type PartHit,
  type Piece,
} from './pieces';
import { poseOf } from './poses';
import { PageSignals, eased } from './signals';
import {
  PIECE_IDS,
  bandStoryAt,
  lerp,
  opening,
  presenceScale,
  readingOrder,
  storyAt,
  type PieceId,
  type Story,
} from './story';
import { Studio } from './Studio';

/** Constantes de temps : cadrage de la vue 3D, puis réglages du visiteur (ms). */
const WEIGHT_MS = 85;
const CONTROL_MS = 110;
/** Apparition d'une pièce prête après l'arrivée du lecteur (ms). */
const APPEAR_MS = 320;
/** Présence à partir de laquelle une pièce peut être explorée. */
const USABLE = 0.12;

/**
 * Face douce du studio : décalage vertical de sa visée par rapport au centre
 * de chaque pièce (unités du monde). Les pièces posées bas sont éclairées par
 * en dessous, celles qui flottent de face.
 */
const LIGHT_DROP: Record<PieceId, number> = {
  top: -1.74,
  intro: -2.11,
  stack: -0.31,
  freelance: -0.83,
  'projects-intro': 0.16,
  galaxy: 0,
  ludora: 0.25,
  magnotes: -0.12,
  imagegeneratorlocal: 0,
  opensource: 0,
  contact: 0,
};

export interface JourneyInput {
  /** Temps écoulé depuis l'image précédente (ms). */
  dt: number;
  /** Horloge des animations (s) ; 0 en mouvement réduit. */
  time: number;
  scrollY: number;
  animated: boolean;
  pointer: { x: number; y: number };
  accent: Color;
  exploration?: Readonly<ExplorationState>;
  /** Pixels physiques par pixel CSS. */
  density: number;
  /** Chapitre dont la sculpture peut s'ouvrir ; `null` quand les gestes sont coupés. */
  explorable: string | null;
}

export interface JourneyView {
  piece: PieceId;
  /** Une valeur glisse encore : garder la pleine cadence. */
  moving: boolean;
  /** La toile est à l'écran. */
  visible: boolean;
}

/** Emprise d'une sculpture sur l'écran de référence (px). */
interface Extent {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Target {
  x: number;
  y: number;
  radius: number;
  /** Largeur offerte (px), pour la baie qui s'élargit. */
  width: number;
}

/**
 * Mise en scène du parcours : choisit la sculpture d'après le défilement, la
 * pose à sa place, l'éclaire et la confie à la vue 3D. Une seule sculpture est
 * visible à la fois. Aucune boucle propre : `update` est appelée par le ticker.
 */
export class JourneyDirector {
  private readonly cast = new Group();
  private readonly pieces = new Map<PieceId, Piece>();
  private readonly ready = new Map<PieceId, number>();
  private readonly signals: PageSignals;
  private readonly lens: LensPanel;
  private readonly descriptions = new SculptureDescriptions();
  private readonly observer: ResizeObserver;
  private readonly ray = new Raycaster();
  private readonly rail = document.querySelector<HTMLElement>('.rail');
  private readonly spots = new Map<PieceId, Spot>();
  private lights: LightRig;
  private studio: Studio | null = null;
  private stage: StageFrame;
  private page: PageMap = { tops: {}, slots: {} };
  private homes: Partial<Record<PieceId, number>> = {};
  private stalePage = true;
  private story: Story = opening();
  private shown: PieceId = 'top';
  /** Pièce tenue par la vue 3D, et cadrage à rejoindre. */
  private explored: PieceId | null = null;
  private byChapter = false;
  private target: Target | null = null;
  private weight = 0;
  private amount = 0;
  private turn = 0;
  private yaw = 0;
  private tilt = 0;
  private swell = -1;
  private pose = '';
  /** Emprise de la sculpture affichée : une pièce en préparation n'y touche pas. */
  private box: Extent = { left: 0, right: 0, top: 0, bottom: 0 };

  constructor(
    private readonly scene: Scene,
    private readonly camera: PerspectiveCamera,
    private readonly canvas: HTMLCanvasElement,
    private readonly renderer: WebGLRenderer,
    private readonly changed: () => void
  ) {
    this.signals = new PageSignals(changed);
    this.lens = new LensPanel({
      opened: () => {
        // En bande, la vue s'ouvre sur le chapitre à sa position de lecture.
        const start =
          this.stage.arrangement === 'band'
            ? this.page.tops[this.shown]
            : undefined;
        window.dispatchEvent(new CustomEvent('lens-open', { detail: start }));
        return window.scrollY;
      },
      choose: (index) => this.signals.choose(index),
      explore: (kind) =>
        window.dispatchEvent(new CustomEvent('lens-chapter', { detail: kind })),
      changed,
    });
    this.stage = stageFrame(1, 1);
    this.lights = new LightRig(false);
    scene.add(this.cast, this.lights.group);
    window.addEventListener('lens-tone', this.onTone);
    // Police chargée, formulaire ouvert, langue changée : la page se remesure d'elle-même.
    this.observer = new ResizeObserver(() => {
      this.stalePage = true;
      changed();
    });
    const root = document.getElementById('scroll-root');
    if (root) this.observer.observe(root);
    const hero = document.querySelector('#top .hero__inner');
    if (hero) this.observer.observe(hero);
  }

  private readonly onTone = (event: Event): void => {
    const tone = (event as CustomEvent<string>).detail;
    this.lights.setTone(tone);
    this.studio?.setTone(tone);
    this.changed();
  };

  get frame(): StageFrame {
    return this.stage;
  }

  /** Nouvel écran : disposition, décor et places. */
  resize(width: number, height: number): StageFrame {
    const frame = (this.stage = stageFrame(width, height));
    if (frame.studio !== !!this.studio) {
      this.studio?.dispose();
      this.studio = frame.studio ? new Studio(this.renderer) : null;
      if (this.studio) this.scene.add(this.studio.backdrop);
      this.lights.dispose();
      this.lights = new LightRig(frame.studio);
      this.scene.add(this.lights.group);
    }
    this.studio?.resize(frame.canvasWidth, frame.canvasHeight);
    this.stalePage = true;
    return frame;
  }

  /** Compile le décor avant la première image. */
  async prepareSet(): Promise<void> {
    await this.studio?.compile(this.renderer, this.camera);
  }

  /** Décor recalculé si nécessaire, avant l'image. */
  bake(): void {
    this.studio?.bake(this.renderer, this.camera);
  }

  /** Le contexte graphique a été recréé. */
  restore(): void {
    this.studio?.invalidate();
    this.ready.clear();
  }

  /** Pièces à préparer, la pièce à l'écran d'abord. */
  waiting(): PieceId[] {
    if (this.stalePage) this.measure();
    const { piece } = this.locate(window.scrollY, false);
    return [piece, ...readingOrder(piece, this.page.tops)].filter(
      (id) => !this.ready.has(id)
    );
  }

  isReady(id: PieceId): boolean {
    return this.ready.has(id);
  }

  build(id: PieceId): Piece {
    let piece = this.pieces.get(id);
    if (!piece) {
      piece = buildPiece(id);
      piece.root.visible = false;
      this.pieces.set(id, piece);
      this.cast.add(piece.root);
    }
    return piece;
  }

  /** `entrance` : 1 pour une pièce montrée d'emblée, 0 pour la voir apparaître. */
  markReady(id: PieceId, entrance: number): void {
    this.ready.set(id, entrance);
    this.changed();
  }

  /**
   * Pose une pièce comme elle le sera à l'écran, seule et entière, le temps de
   * la transférer au processeur graphique.
   */
  stagePiece(id: PieceId, density: number): void {
    const piece = this.build(id);
    for (const other of this.pieces.values()) other.root.visible = false;
    piece.root.visible = true;
    this.compose(piece, id, 1, {
      dt: 0,
      time: 0,
      scrollY: 0,
      animated: false,
      pointer: { x: 0.5, y: 0.5 },
      density,
      explorable: null,
    });
  }

  private measure(): void {
    this.stalePage = false;
    this.page = measurePage(this.stage);
    this.homes = {};
    this.spots.clear();
    for (const id of PIECE_IDS) {
      const slot = this.page.slots[id];
      if (slot) this.homes[id] = (slot.top + slot.bottom) / 2;
      this.spots.set(id, restSpot(id, this.stage, slot));
    }
  }

  private locate(scrollY: number, animated: boolean): Story {
    const input = {
      scrollY,
      viewport: this.stage.height,
      tops: this.page.tops,
      animated,
    };
    return this.stage.arrangement === 'band'
      ? bandStoryAt({ ...input, homes: this.homes })
      : storyAt(input);
  }

  update(input: JourneyInput): JourneyView {
    if (this.stalePage) this.measure();
    const { dt, scrollY, animated } = input;
    const story = (this.story = this.locate(scrollY, animated));
    const gliding = this.explore(input);
    const { weight: w, explored } = this;

    // Une vue 3D montre toujours sa pièce entière, où que la page se soit arrêtée.
    let id = story.piece;
    let presence = presenceScale(story.phase);
    if (explored === id) presence = lerp(presence, 1, w);
    else if (explored && w >= 0.5) {
      id = explored;
      presence = presenceScale(2 * w - 1);
    } else if (explored) presence *= presenceScale(1 - 2 * w);

    let entrance = this.ready.get(id) ?? 0;
    if (this.ready.has(id) && entrance < 1) {
      entrance = animated ? Math.min(1, entrance + dt / APPEAR_MS) : 1;
      this.ready.set(id, entrance);
    }
    presence *= entrance < 1 ? presenceScale(entrance) : 1;

    this.shown = id;
    const piece = this.ready.has(id) ? this.pieces.get(id) : undefined;
    for (const other of this.pieces.values())
      other.root.visible = other === piece;
    this.signals.step({
      dt,
      time: input.time,
      animated,
      arrival: this.arrival('freelance'),
      view:
        input.exploration?.kind === 'magnotes'
          ? input.exploration.selected
          : undefined,
      notesShown: id === 'magnotes' && !!piece,
    });
    if (piece)
      this.box = this.compose(
        piece,
        id,
        presence,
        input,
        id === story.piece ? gestureAt(story) : STILL
      );
    this.lens.follow(this.signals.build.state.wa);
    if (piece?.reading) this.descriptions.setTime(piece.reading);

    const visible = this.placeCanvas(id, scrollY);
    this.lens.show(
      id,
      !!piece &&
        visible &&
        presence > USABLE &&
        (!isChapterPiece(id) || input.explorable === id),
      input.exploration?.kind === id
    );
    this.glow(1 - story.phase);
    this.publish(input.exploration);
    return {
      piece: id,
      moving: gliding || story.phase < 1 || (!!piece && entrance < 1),
      visible,
    };
  }

  /** Avance les réglages de la vue 3D ; vrai tant qu'une valeur glisse. */
  private explore(input: JourneyInput): boolean {
    const { dt, animated, exploration } = input;
    const kind = exploration?.kind ?? null;
    // Le lecteur est parti ailleurs, au clavier ou par un lien : la vue se referme.
    if (this.lens.open && this.story.piece !== this.shown) this.lens.dismiss();
    const view = this.lens.view();
    if (kind) {
      const box = document
        .querySelector('.ag-view .inspection-stage')
        ?.getBoundingClientRect();
      this.explored = kind;
      this.byChapter = true;
      if (box?.width)
        this.target = {
          x: box.left + box.width / 2,
          y: box.top + box.height * (kind === 'galaxy' ? 0.46 : 0.5),
          radius: viewRadius(kind, box.width, box.height),
          width: box.width * 0.86,
        };
    } else if (view) {
      this.explored = this.shown;
      this.byChapter = false;
      this.target = {
        x: view.x,
        y: view.y,
        radius: viewRadius(this.shown, view.width, view.height) * view.zoom,
        width: view.width,
      };
    }
    const goals = {
      weight: this.target && (kind || view) ? 1 : 0,
      amount: kind ? (exploration?.amount ?? 0) : 0,
      turn: kind ? (exploration?.turn ?? 0) : 0,
      yaw: view?.yaw ?? 0,
      tilt: view?.tilt ?? 0,
    };
    let gliding = false;
    for (const key of ['weight', 'amount', 'turn', 'yaw', 'tilt'] as const) {
      const gap = goals[key] - this[key];
      if (Math.abs(gap) < 0.002 || !animated) {
        this[key] = goals[key];
        continue;
      }
      gliding = true;
      this[key] += gap * eased(dt, key === 'weight' ? WEIGHT_MS : CONTROL_MS);
    }
    if (this.weight === 0 && goals.weight === 0) {
      this.explored = null;
      this.target = null;
    }
    return gliding || this.weight > 0;
  }

  /** Avancement de l'arrivée dans un chapitre, de 0 (à venir) à 1 (atteint). */
  private arrival(id: PieceId): number {
    const { from, to, progress } = this.story;
    if (to === id) return to === from ? 1 : progress;
    return PIECE_IDS.indexOf(to) > PIECE_IDS.indexOf(id) ? 1 : 0;
  }

  /** Position, orientation, lumière et état d'une pièce ; renvoie son emprise. */
  private compose(
    piece: Piece,
    id: PieceId,
    presence: number,
    input: Omit<JourneyInput, 'accent'> & { accent?: Color },
    gesture: Readonly<Gesture> = STILL
  ): Extent {
    const { stage, target, amount, turn } = this;
    const { exploration, pointer } = input;
    const w = this.explored === id ? this.weight : 0;
    const inspected = this.byChapter ? w : 0;
    const column = stage.arrangement === 'column';
    const band = stage.arrangement === 'band';
    const rest = this.spots.get(id) ?? restSpot(id, stage);
    let { x, y, radius } = rest;
    if (target && w > 0) {
      const free = id === 'ludora' || id === 'magnotes';
      x = lerp(x, target.x, w);
      y = lerp(y, band ? stage.top + stage.canvasHeight / 2 : target.y, w);
      radius = lerp(
        radius,
        target.radius * (this.byChapter && free ? 0.88 + 0.19 * amount : 1),
        w
      );
    }
    const selected = exploration?.selected ?? 0;
    // La baie s'élargit dans les cadres étroits, pour que ses étiquettes restent lisibles.
    const offered = lerp(
      stage.width * (band ? 0.88 : 0.36),
      target?.width ?? 0,
      w
    );
    const stretch =
      id === 'stack' && !column
        ? Math.max(1, Math.min(1.39, offered / 2 / Math.max(1, radius)))
        : 1;
    if (id === 'galaxy') radius *= galaxyZoom(inspected, selected, amount);

    const unit = pixelsPerUnit(stage);
    const { span, rise } = SIZES[id];
    const scale = (radius * presence) / (unit * span);
    const at = toWorld(stage, x, y);
    // La vue 3D rend la pièce à sa pose d'auteur ; la lumière, elle, ne suit pas le geste.
    const sway = 1 - w;
    const dx = gesture.x * radius * sway;
    const dy = gesture.y * radius * sway;
    const { root } = piece;
    root.position.set(at.x + dx / unit, at.y + dy / unit + rise * scale, 0);
    root.scale.set(scale * stretch, scale, scale);
    // En bande, le regard suit la course de la sculpture dans l'écran.
    const look = band && input.animated ? this.drift(id, input.scrollY) : 0;
    const pose = poseOf(id, {
      time: input.time,
      yaw: (pointer.x - 0.5) * 0.34 - look * 0.4,
      pitch: (pointer.y - 0.5) * -0.12 + look * 0.5,
      weight: inspected,
      turn,
      column,
    });
    root.rotation.set(
      pose[0] + this.tilt * w + gesture.pitch * sway,
      pose[1] + this.yaw * w + gesture.yaw * sway,
      pose[2] + gesture.roll * sway
    );
    piece.step({
      time: input.time,
      animated: input.animated,
      signals: this.signals,
      weight: inspected,
      selected,
      component: exploration?.component ?? -1,
      amount,
      turn,
      radius: radius * presence,
      density: input.density,
      column,
      snug: band || stage.width < stage.height ? 1 : column ? 0 : w,
      arrival: this.arrival('contact'),
      spin: gesture.spin * sway,
      held: this.explored === id ? this.lens.held : undefined,
      eye: this.camera.position,
    });
    const { from, to, progress } = this.story;
    const drop = stage.studio
      ? lerp(LIGHT_DROP[from], LIGHT_DROP[to], progress) * (1 - w)
      : 0;
    this.lights.aim(at.x, at.y, drop);
    if (input.accent) {
      this.lights.setAccent(input.accent);
      this.studio?.place(at.x, at.y, drop, presence * (1 - w), input.accent);
    }
    const [text, height, edge = text] = REACH[id];
    const size = radius * presence;
    return {
      left: x + dx - size * stretch * text,
      right: x + dx + size * stretch * edge,
      top: y - dy - size * height,
      bottom: y - dy + size * height,
    };
  }

  /** Écart à la place de repos, de −1 à 1 quand la bande traverse l'écran. */
  private drift(id: PieceId, scrollY: number): number {
    const home = this.homes[id];
    if (home === undefined) return 0;
    const { height, top, canvasHeight } = this.stage;
    const rest = top + canvasHeight / 2;
    return Math.max(-1, Math.min(1, (home - scrollY - rest) / height));
  }

  /** Ancre la toile à la page en bande ; vrai si elle est à l'écran. */
  private placeCanvas(id: PieceId, scrollY: number): boolean {
    const { arrangement, canvasHeight, height } = this.stage;
    if (arrangement !== 'band') {
      this.canvas.style.transform = '';
      this.lens.place(null);
      return true;
    }
    const home = this.homes[id] ?? 0;
    const w = this.explored === id ? this.weight : 0;
    const centre =
      this.target && w > 0 ? lerp(home, scrollY + this.target.y, w) : home;
    const top = centre - canvasHeight / 2;
    const value = `translate3d(0, ${top.toFixed(1)}px, 0)`;
    if (this.canvas.style.transform !== value)
      this.canvas.style.transform = value;
    // Le bouton se pose au pied de la bande, à droite, juste avant le texte.
    this.lens.place(this.page.slots[id]?.bottom ?? home);
    // La barre d'adresse repliée découvre un peu plus que l'écran de référence.
    return top + canvasHeight > scrollY && top < scrollY + height + 120;
  }

  /** Halo du rail au moment où une pièce laisse place à la suivante. */
  private glow(value: number): void {
    const rounded = Math.round(value * 25) / 25;
    if (rounded === this.swell) return;
    this.swell = rounded;
    this.rail?.style.setProperty('--world-swell', String(rounded));
  }

  /** Pose de la vue 3D, lisible par les tests et les outils. */
  private publish(exploration?: Readonly<ExplorationState>): void {
    const pose = JSON.stringify({
      kind: exploration?.kind ?? null,
      piece: this.shown,
      weight: Math.round(this.weight * 100) / 100,
      selected: exploration?.selected ?? 0,
      revision: exploration?.revision ?? 0,
    });
    if (pose === this.pose) return;
    this.pose = pose;
    this.canvas.dataset.explorationPose = pose;
  }

  /** Partie de la sculpture touchée ; `null` à côté. Coordonnées de −1 à 1 dans la toile. */
  pick(x: number, y: number): PartHit | null {
    const piece = this.pieces.get(this.shown);
    if (!piece?.pick || !piece.root.visible) return null;
    piece.root.updateWorldMatrix(true, true);
    this.ray.setFromCamera(new Vector2(x, y), this.camera);
    return piece.pick(this.ray);
  }

  /** État lisible pour les tests et les mesures. */
  state(): Story & {
    shown: PieceId;
    arrangement: StageFrame['arrangement'];
    ready: PieceId[];
    box: Extent;
  } {
    return {
      ...this.story,
      shown: this.shown,
      arrangement: this.stage.arrangement,
      ready: [...this.ready.keys()],
      box: { ...this.box },
    };
  }

  dispose(): void {
    window.removeEventListener('lens-tone', this.onTone);
    this.observer.disconnect();
    this.signals.dispose();
    this.lens.dispose();
    this.descriptions.dispose();
    this.studio?.dispose();
    this.lights.dispose();
    for (const piece of this.pieces.values()) disposeSculpture(piece.root);
    this.pieces.clear();
    this.cast.removeFromParent();
    this.canvas.style.transform = '';
    this.rail?.style.removeProperty('--world-swell');
  }
}
