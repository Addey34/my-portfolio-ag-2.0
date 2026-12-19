import {
  Color as ThreeColor,
  Group,
  HemisphereLight,
  SpotLight,
  type Color,
  type Object3D,
  type Scene,
  type Texture,
} from 'three';
import { ModularConcept } from './ModularConcept';
import { ParametricConcept } from './ParametricConcept';
import { SculptureConcept } from './SculptureConcept';
import {
  clamp01,
  lerp,
  smooth,
  type HeroConcept,
  type HeroConceptId,
} from './heroConcept';
import {
  fitToWorld,
  placeMonogram,
  type Box,
  type Placement,
} from './heroLayout';

/**
 * Directeur du Hero : il remplace le médaillon par un concept de monogramme
 * dans le même monde, le même renderer et le même ticker. Il pose le concept
 * à la place de la création d'identité (position et échelle calculées par le
 * rig de fondation), joue l'ouverture sans jamais bloquer la page, et défait
 * le monogramme quand le visiteur quitte le Hero.
 */
export interface HeroDirectorHost {
  scene: Scene;
  envMap: Texture | null;
  accent: Color;
  compact: boolean;
  /** Profil initial : sans studio, le monogramme se pose sans décor visible. */
  editorial: boolean;
}

export interface HeroFrame {
  /** Temps du moteur en millisecondes. */
  time: number;
  /** Présence de l'identité : 1 au Hero, 0 une fois le raccord terminé. */
  presence: number;
  pointerX: number;
  pointerY: number;
  animated: boolean;
  inspecting: boolean;
  compact: boolean;
  /** Profil éditorial : pas de studio, le monogramme suit la mise en page du texte. */
  editorial: boolean;
  /** Taille du canvas en pixels CSS. */
  width: number;
  height: number;
  /** Vrai pendant le raccord Hero vers Stack : la coque de l'horloge reste masquée. */
  leaving: boolean;
  /** Galaxy : rayons affichés des orbites publiés par l'observatoire (échelle choisie), sinon absents. */
  galaxyRadii?: readonly number[];
  /** MagNotes : projection choisie dans l'atelier du chapitre (0 canvas, 1 Kanban, 2 chronologie), sinon absente. */
  magnotesView?: number;
  /** MagNotes : réglages de l'atelier (N01 à N03), sinon absents. */
  magnotesNotes?: ReadonlyArray<{
    status: string;
    day: number;
    gx: number;
    gy: number;
  }>;
  /** AIGen : tâches du laboratoire d'exécution (état, progression en %), sinon absentes (cycle de démonstration). */
  aigenRun?: ReadonlyArray<{ state: string; progress: number }>;
  /** SiteGuardian : état du laboratoire de résilience (service, dernières sondes, incident actif), sinon absent (cycle de démonstration). */
  siteguardianDiag?: {
    state: string;
    history: ReadonlyArray<string>;
    active: boolean;
  };
  /** Parcours modulaire : exploration du cube de la Stack (cabinet), sinon absente. */
  exploration?: {
    kind?: 'galaxy' | 'ludora' | 'magnotes' | 'stack';
    weight: number;
    selected: number;
    component: number;
    amount: number;
    turn: number;
  } | null;
}

/** Durée de l'ouverture : assez longue pour se lire, jamais bloquante. */
export const OPENING_MS = 3600;
/** Durée du fondu d'accélération quand le visiteur interagit pendant l'ouverture. */
const SKIP_MS = 480;

export interface HeroControls {
  replay(): void;
  /** Fige l'ouverture à une valeur (preuves) ; `null` rend la main au temps. */
  freeze(value: number | null): void;
  progress(): number;
  /** Vue détaillée : angle en radians (lacet, tangage) et facteur de zoom ; `null` la lève. */
  view(value: { yaw: number; pitch: number; zoom: number } | null): void;
}

const SKIP_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/** Hauteur du monde visible au plan du monogramme (caméra fixe : 42° à 15 unités). */
const VISIBLE_HEIGHT = 2 * 15 * Math.tan((42 * Math.PI) / 360);
/** Part de la zone libre occupée au maximum : le monogramme garde de l'air autour. */
const FILL = 0.92;

/** Position d'un élément dans la page, indépendante du défilement et des transformations. */
function pageBox(element: HTMLElement): Box {
  let left = 0;
  let top = 0;
  let node: HTMLElement | null = element;
  while (node) {
    left += node.offsetLeft;
    top += node.offsetTop;
    node = node.offsetParent instanceof HTMLElement ? node.offsetParent : null;
  }
  return {
    left,
    top,
    right: left + element.offsetWidth,
    bottom: top + element.offsetHeight,
  };
}

/** Éclairage de studio sans décor : une clé qui sculpte, un contre-jour qui détache les arêtes. */
class EditorialLights {
  readonly key = new SpotLight('#fff0dc', 1250, 70, 0.55, 0.5, 2);
  readonly rim = new SpotLight('#6f8fe0', 360, 70, 0.3, 0.85, 2);
  readonly fill = new HemisphereLight(
    new ThreeColor('#7f93b3'),
    new ThreeColor('#0b0d12'),
    0.5
  );

  constructor(private readonly scene: Scene) {
    const { key } = this;
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 4;
    key.shadow.camera.far = 40;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.035;
    key.shadow.radius = 5;
    scene.add(key, key.target, this.rim, this.rim.target, this.fill);
    this.setVisible(false);
  }

  setVisible(on: boolean): void {
    this.key.visible = on;
    this.rim.visible = on;
    this.fill.visible = on;
  }

  /** Suit le monogramme ; l'intensité retombe avec sa présence, sans changer le nombre de lumières. */
  follow(anchor: Object3D, fade: number, compact: boolean): void {
    const { x, y } = anchor.position;
    this.key.position.set(x - 3.2, y + 15, 6.5);
    this.key.target.position.set(x, y, 0);
    this.key.shadow.mapSize.setScalar(compact ? 512 : 1024);
    this.rim.position.set(x + 7, y + 3.5, -8);
    this.rim.target.position.set(x, y, 0);
    this.key.intensity = 1250 * fade;
    this.rim.intensity = 360 * fade;
    this.fill.intensity = 0.5 * fade;
  }

  dispose(): void {
    this.scene.remove(
      this.key,
      this.key.target,
      this.rim,
      this.rim.target,
      this.fill
    );
    this.key.shadow.map?.dispose();
  }
}

export class HeroDirector implements HeroControls {
  readonly anchor = new Group();
  private readonly concept: HeroConcept;
  private settled = false;
  private startedAt: number | null = null;
  private firstSeen: number | null = null;
  private skipAt: number | null = null;
  private skipFrom = 0;
  private forced: number | null = null;
  private override: { yaw: number; pitch: number; zoom: number } | null = null;
  private current = 0;
  private editorial: boolean;
  private readonly lights: EditorialLights;
  private placement: Placement | null = null;
  private measured = { width: 0, height: 0 };
  private dirty = true;
  private observer: ResizeObserver | null = null;
  private readonly onSettled = (): void => {
    this.settled = true;
  };
  private readonly onSkip = (): void => {
    if (this.startedAt === null || this.skipAt !== null || this.current >= 1)
      return;
    this.skipAt = performance.now();
    this.skipFrom = this.current;
  };

  constructor(
    readonly id: HeroConceptId,
    private readonly host: HeroDirectorHost
  ) {
    const context = {
      envMap: host.envMap,
      accent: host.accent,
      compact: host.compact,
    };
    this.concept =
      id === 'sculpture'
        ? new SculptureConcept(context)
        : id === 'parametric'
          ? new ParametricConcept(context)
          : new ModularConcept(context);
    this.anchor.add(this.concept.group);
    this.anchor.visible = false;
    host.scene.add(this.anchor);
    this.editorial = host.editorial;
    this.lights = new EditorialLights(host.scene);
    this.lights.setVisible(this.editorial);
    if (typeof ResizeObserver !== 'undefined') {
      // La mise en page change sans fenêtre redimensionnée : polices, langue, rotation.
      this.observer = new ResizeObserver(() => this.invalidate());
      for (const selector of ['#top', '#top .hero__inner']) {
        const node = document.querySelector(selector);
        if (node) this.observer.observe(node);
      }
    }
    window.addEventListener('world-settled', this.onSettled, { once: true });
    for (const name of SKIP_EVENTS)
      window.addEventListener(name, this.onSkip, { passive: true });
  }

  /** Emprise locale du monogramme, pour la mise en page du rig. */
  get width(): number {
    return this.concept.width;
  }

  get height(): number {
    return this.concept.height;
  }

  /** Demande une nouvelle mesure du texte au prochain rendu. */
  invalidate(): void {
    this.dirty = true;
  }

  /** Bascule de profil (rotation, redimensionnement au-delà du seuil studio). */
  setEditorial(on: boolean): void {
    if (this.editorial === on) return;
    this.editorial = on;
    this.lights.setVisible(on);
    this.dirty = true;
  }

  /** Zone libre laissée au monogramme par le texte, mesurée sur la mise en page réelle. */
  private measureLayout(width: number, height: number): Placement | null {
    const inner = document.querySelector<HTMLElement>('#top .hero__inner');
    if (!inner) return null;
    const hud = document.querySelector<HTMLElement>('.hud');
    const header = hud ? Math.max(0, hud.getBoundingClientRect().bottom) : 0;
    return placeMonogram({ width, height, content: pageBox(inner), header });
  }

  replay(): void {
    this.forced = null;
    this.skipAt = null;
    this.current = 0;
    this.startedAt = performance.now();
  }

  freeze(value: number | null): void {
    this.forced = value;
  }

  progress(): number {
    return this.current;
  }

  view(value: { yaw: number; pitch: number; zoom: number } | null): void {
    this.override = value;
  }

  /** Avancement de l'ouverture, de 0 à 1, à l'instant `now`. */
  private opening(now: number, animated: boolean): number {
    if (this.forced !== null) return this.forced;
    // Mouvement réduit ou page sans animation : le monogramme est déjà là.
    if (!animated) return 1;
    if (this.startedAt === null) {
      this.firstSeen ??= now;
      // Repli : si l'événement de préparation n'arrive pas, l'ouverture part quand même.
      if (this.settled || now - this.firstSeen > 5000) this.startedAt = now;
      else return 0;
    }
    if (this.skipAt !== null) {
      return lerp(this.skipFrom, 1, smooth((now - this.skipAt) / SKIP_MS));
    }
    return clamp01((now - this.startedAt) / OPENING_MS);
  }

  /**
   * Pose le concept à la place du monde d'identité et met à jour son
   * animation. `hidden` liste les éléments du Hero actuel à masquer pendant
   * que le concept est présent.
   */
  apply(
    frame: HeroFrame,
    world: Object3D,
    hidden: Array<Object3D | undefined>
  ): void {
    const active = frame.presence > 0.001 && !frame.inspecting;
    this.anchor.visible = active;
    if (active || frame.leaving)
      for (const node of hidden) if (node) node.visible = false;
    if (!active) return;
    const now = performance.now();
    this.current = this.opening(now, frame.animated);
    this.setEditorial(frame.editorial);
    if (this.editorial) {
      this.placeEditorial(frame);
    } else {
      this.anchor.position.copy(world.position);
      // Studio : le monogramme est plus large que le médaillon, on le décale pour libérer le texte.
      if (!frame.compact) this.anchor.position.x += 0.32;
      this.anchor.scale.copy(world.scale);
    }
    const detail = this.override;
    if (detail) this.anchor.scale.multiplyScalar(detail.zoom);
    // Le monde pivote légèrement au Hero ; le concept garde sa propre orientation.
    const disperse = smooth(clamp01((1 - frame.presence) / 0.72));
    const seconds = frame.animated ? frame.time * 0.001 : 0;
    this.concept.update({
      open: this.current,
      disperse,
      time: seconds,
      // Les concepts convertissent le pointeur en angle : 0,34 rad par unité de lacet.
      pointerX: detail ? 0.5 + detail.yaw / 0.34 : frame.pointerX,
      pointerY: detail ? 0.5 - detail.pitch / 0.12 : frame.pointerY,
      animated: frame.animated,
      compact: frame.compact,
    });
  }

  /** Pose le monogramme dans la zone libre du texte, à la taille que cette zone autorise. */
  private placeEditorial(frame: HeroFrame): void {
    if (
      this.dirty ||
      this.measured.width !== frame.width ||
      this.measured.height !== frame.height
    ) {
      this.placement = this.measureLayout(frame.width, frame.height);
      this.measured = { width: frame.width, height: frame.height };
      this.dirty = false;
    }
    const placement = this.placement;
    if (!placement) return;
    const { box } = placement;
    // Le monogramme reste centré dans sa zone et n'en remplit qu'une part.
    const fit = fitToWorld(
      box,
      { width: this.concept.width, height: this.concept.height },
      { width: frame.width, height: frame.height },
      VISIBLE_HEIGHT
    );
    // Il appartient à la page : il remonte avec le texte du Hero au lieu de rester collé à l'écran.
    const unit = frame.height / VISIBLE_HEIGHT;
    this.anchor.position.set(fit.x, fit.y + window.scrollY / unit, 0);
    this.anchor.scale.setScalar(fit.scale * FILL);
    this.lights.follow(
      this.anchor,
      smooth(clamp01(frame.presence / 0.6)),
      frame.compact
    );
  }

  dispose(): void {
    this.observer?.disconnect();
    this.lights.dispose();
    window.removeEventListener('world-settled', this.onSettled);
    for (const name of SKIP_EVENTS)
      window.removeEventListener(name, this.onSkip);
    this.host.scene.remove(this.anchor);
    this.concept.dispose();
  }
}
