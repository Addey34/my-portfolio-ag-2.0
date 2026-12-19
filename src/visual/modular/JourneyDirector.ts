import { Duo } from './Duo';
import { Finale } from './Finale';
import { readReview007 } from './review007';
import { Projects } from './Projects';
import {
  Color as ThreeColor,
  HemisphereLight,
  Group,
  SpotLight,
  Vector3,
  type Mesh,
  type Object3D,
  type Scene,
  type Camera,
} from 'three';
import { parseClockOverride } from './clockLayout';
import { ModularJourney } from './ModularJourney';
import { groundedY, worldUp, type Vec3 } from './grounding';
import { FLOOR_Y_DESKTOP } from '../foundations/FoundationRig';
import {
  journeyProgress,
  solutionsProgress,
  type JourneySections,
} from './journeyTimeline';
import { SOLUTIONS_MODULAR } from './solutions/mode';
import {
  groundDip,
  solutionExtent,
  solutionView,
  type SolState,
} from './solutions/blend';
import { LAYOUTS } from './solutions/layouts';
import { Trio } from './Trio';
import {
  choose,
  finish,
  isBusy,
  newMachine,
  step as stepMachine,
  type ShapeState,
} from './solutions/shapeMachine';
import { SHAPE_IDS } from './solutions/layouts';
import { FORMATION_BOUNDS, CELL } from './journeyFormations';
import { selectionScene } from './selection';
import { galaxyScene } from './galaxy';
import { ludoraScene, ludoraVariant } from './ludora/scene';
import { magnotesScene } from './magnotes/scene';
import { POSTER, autoProjection, liveOf, type Live } from './magnotes/model';
import { RUN_STATES, type RunSlot } from './aigen/model';
import { DIAG_STATES, type DiagFrame } from './siteguardian/model';
import { graineDeVisite } from './solutions/gestes/graine';
import {
  ACTIVE_CONCEPT,
  PRODUCT_IDS,
  techMask,
  type SelectionTarget,
} from './concepts';
import { angleDelta } from './concepts/signal';
import { clamp01, lerp, smooth } from '../hero/heroConcept';
import { PROJECTS } from '@/content/projects';
import { placeMonogram, type Box, type Placement } from '../hero/heroLayout';
import type { HeroDirectorHost, HeroFrame } from '../hero/HeroDirector';

/**
 * Directeur du parcours modulaire (PORT-3D-MODULAR-001) : une seule matière
 * persistante, quarante modules, qui traverse Hero, Approche et Stack. Il
 * remplace le Hero de C-R1 dans le même moteur : même renderer, même canvas,
 * même ticker. L'avancement est une fonction pure du défilement ; le
 * directeur pose la matière, l'éclaire et laisse le Hero d'origine, l'horloge
 * et le cube de la Stack masqués tant que le parcours est actif.
 */
export const JOURNEY_OPENING_MS = 3600;
const SKIP_MS = 480;
const SKIP_EVENTS = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
const VISIBLE_HEIGHT = 2 * 15 * Math.tan((42 * Math.PI) / 360);
/** Durée du glissement des fiches de l'atelier vers leurs nouveaux réglages (ms). */
const LIVE_GLIDE_MS = 900;
/** Vitesse de changement de projection de MagNotes (projections par seconde). */
const PROJECTION_SPEED = 0.62;
/** Ligne de sol du studio : la valeur même du cyclorama de `FoundationRig`. */
const FLOOR_Y = FLOOR_Y_DESKTOP;
const FLOOR_GAP = 0.16;
/** Échelle maximale par chapitre : celle du monogramme C-R1 au Hero, un peu plus ensuite. */
const MAX_SCALE_STUDIO = [1.1, 1.22, 1.22, 1.22] as const;
/** Part de la zone libre qu'occupe la matière. */
const FILL = 0.82;

/** Lacet et tangage de la matière à chaque chapitre : de face, puis trois-quarts alternés (la Stack suit son concept). */
const YAW = [
  0,
  -0.14,
  ACTIVE_CONCEPT.view.yaw,
  ACTIVE_CONCEPT.view.yaw,
] as const;
const PITCH = [
  0,
  0.12,
  ACTIVE_CONCEPT.view.pitch,
  ACTIVE_CONCEPT.view.pitch,
] as const;
/** Constante de temps (ms) du lissage de l'exploration. */
const SMOOTH_MS = 110;

/** Cadre large du profil éditorial : la matière tient dans une colonne à droite plutôt que dans une bande en haut. */
function isColumn(width: number, height: number): boolean {
  return width > 980 && width / Math.max(1, height) >= 1.15;
}

function shortColumn(width: number, height: number): boolean {
  return width >= 640 && width <= 980 && height <= 520;
}

interface Zone {
  cx: number;
  cy: number;
  w: number;
  h: number;
}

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

/** Rayons affichés des orbites en lecture comprimée (Terre, Jupiter, Neptune normalisés sur Neptune). */
const GALAXY_COMPRESSED: readonly number[] = [0.43, 0.65, 1];

/** Éclairage propre à la matière : clé et contre-jour sans studio, fill frontal avec. */
class JourneyLights {
  readonly key = new SpotLight('#fff0dc', 1250, 70, 0.62, 0.5, 2);
  readonly rim = new SpotLight('#9bb0dc', 230, 70, 0.34, 0.85, 2);
  private onTone = (event: Event) => {
    const tone = (event as CustomEvent<string>).detail;
    this.front.color.set(
      tone === 'amber' ? '#ffab56' : tone === 'ice' ? '#72ceff' : '#e4edff'
    );
  };
  readonly front = new SpotLight('#e4edff', 620, 70, 0.7, 1, 2);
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
    scene.add(
      key,
      key.target,
      this.rim,
      this.rim.target,
      this.fill,
      this.front,
      this.front.target
    );
    this.setProfile(false);
    window.addEventListener('lens-tone', this.onTone);
  }

  private editorial = false;

  setProfile(editorial: boolean): void {
    this.editorial = editorial;
    this.key.visible = editorial;
    this.rim.visible = editorial;
    this.fill.visible = editorial;
    // Le fill frontal éclaire aussi les faces de l'ouvrage dans le profil éditorial.
    this.front.visible = true;
    this.front.intensity = editorial ? 290 : 690;
  }

  follow(
    x: number,
    y: number,
    fade: number,
    compact: boolean,
    wide: number
  ): void {
    this.key.position.set(x - 7, y + 13, 6.5);
    this.key.target.position.set(x, y, 0);
    this.key.shadow.mapSize.setScalar(compact ? 512 : 1024);
    this.rim.position.set(x + 7, y + 3.5, -8);
    this.rim.target.position.set(x, y, 0);
    this.key.intensity = 1250 * fade;
    this.rim.intensity = 525 * fade;
    this.fill.intensity = 0.5 * fade;
    this.front.position.set(x - 2.6 - wide * 0.2, y + 2.2, 12);
    this.front.target.position.set(x, y, 0);
    this.front.intensity = (this.editorial ? 210 : 495) * fade;
  }

  dispose(): void {
    this.scene.remove(
      this.key,
      this.key.target,
      this.rim,
      this.rim.target,
      this.fill,
      this.front,
      this.front.target
    );
    window.removeEventListener('lens-tone', this.onTone);
    this.key.shadow.map?.dispose();
  }
}

export type { ShapeState };

export interface JourneyControls {
  replay(): void;
  freeze(value: number | null): void;
  progress(): number;
  view(value: { yaw: number; pitch: number; zoom: number } | null): void;
  /** Fige l'avancement du récit (0 Hero, 1 Approche, 2 Stack) ; `null` rend la main au défilement. */
  journey(value: number | null): void;
  /** Fige la configuration de Solutions (a vers b, avancement k) ; `null` rend la main à l'utilisateur. */
  shape(value: Partial<ShapeState> | null): void;
  /** Fige la formation de Sélection (exit, leave, focus d'un projet) ; `null` rend la main au défilement. */
  selection(
    value: {
      exit?: number;
      leave?: number;
      focus?: number;
      project?: number;
      depart?: number;
      dep2?: number;
      dep3?: number;
      dep4?: number;
      dep5?: number;
      proj?: number;
      radii?: readonly number[];
    } | null
  ): void;
  /** Valeurs courantes, pour les preuves. */
  state(): {
    journey: number;
    exit: number;
    leave: number;
    depart: number;
    dep2: number;
    dep3: number;
    dep4: number;
    dep5: number;
    proj: number;
    variant: number;
    radii: readonly number[];
    open: number;
    shape: ShapeState;
    focus: readonly number[];
    /** AIGen : états lissés des tâches du laboratoire (s : −1 vide, 0 attente, 1 en cours, 2 réussie, 3 échouée, 4 annulée). */
    run: readonly { s: number; p: number }[];
    /** SiteGuardian : la sculpture relit le laboratoire de résilience (état, nombre de sondes, incident actif) ou suit sa démonstration. */
    diag: { driven: boolean; s: number; n: number; active: boolean };
  };
  /** Ancrage au sol courant, pour les preuves : enfoncement corrigé (unités du groupe), relèvement monde et plan visé. */
  ground(): { dip: number; lift: number; floor: number };
  /** Cadre écran (px) de la matière tel que la mise en page l'a posé à la dernière image. */
  box(): { left: number; right: number; top: number; bottom: number };
}

export class JourneyDirector implements JourneyControls {
  readonly anchor = new Group();
  readonly studioPose = { x: 0, strength: 1 };
  private readonly duo = SOLUTIONS_MODULAR ? new Duo(this.anchor) : null;
  private readonly trio = SOLUTIONS_MODULAR ? new Trio(this.anchor) : null;
  private readonly finale =
    SOLUTIONS_MODULAR &&
    !readReview007(
      typeof location === 'undefined' ? '' : location.search,
      import.meta.env.DEV
    )
      ? new Finale(this.anchor)
      : null;
  private readonly projects = SOLUTIONS_MODULAR
    ? new Projects(this.anchor)
    : null;
  preparePiece(part: 'clock' | 'stack' | 'galaxy') {
    if (part === 'clock') return this.trio?.prepareClock();
    return this.duo?.prepare(part, !isColumn(innerWidth, innerHeight));
  }
  prepareGuardian() {
    this.finale?.prepare(1);
  }
  pickDuo(x: number, y: number, camera: Camera) {
    return this.duo?.pick(x, y, camera);
  }
  private readonly matter: ModularJourney;
  private readonly lights: JourneyLights;
  private settled = false;
  private startedAt: number | null = null;
  private firstSeen: number | null = null;
  private skipAt: number | null = null;
  private skipFrom = 0;
  private forced: number | null = null;
  private forcedJourney: number | null = null;
  private override: { yaw: number; pitch: number; zoom: number } | null = null;
  private current = 0;
  private editorial: boolean;
  private lastJourney = 0;
  private lastExit = 0;
  private lastLeave = 0;
  private lastDepart = 0;
  private lastDep2 = 0;
  private lastDep3 = 0;
  private lastDep4 = 0;
  private lastDep5 = 0;
  /** Ancre d'arrivée (`#contact`…) : élément visé, distance entre le haut de l'écran et lui au moment où le navigateur l'a posé. */
  private anchorEl: HTMLElement | null = null;
  private anchorOffset = 0;
  private anchorY = -1;
  private readonly bootAt = performance.now();
  private readonly diagNow = { driven: false, s: 0, n: 0, active: false };
  private readonly diagHist: number[] = [];
  private readonly diagFrame: DiagFrame = {
    s: 0,
    hist: this.diagHist,
    active: false,
  };
  /** AIGen : états des tâches du laboratoire, lissés (état, progression), réutilisés à chaque image. */
  private readonly runValue: RunSlot[] = [0, 1, 2, 3].map(() => ({
    s: -1,
    p: 0,
  }));
  private runLast = 0;
  /** MagNotes : projection courante (0 canvas, 1 Kanban, 2 chronologie ; cyclique 0 à 3), lissée vers la cible. */
  private projValue = 0;
  private projLast = 0;
  /** MagNotes : réglages de l'atelier relus (N01 à N03), leur état précédent et l'instant du dernier changement. */
  private liveInput: HeroFrame['magnotesNotes'];
  private liveNow: Live | undefined;
  /** Verticale du monde dans le repère du groupe (réutilisée à chaque image). */
  private readonly up: Vec3 = { x: 0, y: 1, z: 0 };
  /** Dernier enfoncement corrigé (unités du groupe), pour les preuves. */
  private groundDipNow = 0;
  /** Cadre écran (px) que la mise en page donne à la matière à la dernière image, pour les preuves. */
  private readonly boxNow = { left: 0, right: 0, top: 0, bottom: 0 };
  private liveFrom: Live | undefined;
  private liveAt = 0;
  /** Galaxy : rayons affichés des orbites (lissés vers la cible publiée par l'observatoire). */
  private readonly radiiValue: number[] = [...GALAXY_COMPRESSED];
  private radiiLast = 0;
  /** Mise en avant des projets de Sélection : cible (survol ou focus d'une ligne) et valeur lissée. */
  private readonly focusTarget: number[] = PROJECTS.map(() => 0);
  private readonly focusValue: number[] = PROJECTS.map(() => 0);
  private focusLast = 0;
  private selectionHold: {
    exit?: number;
    leave?: number;
    focus?: number;
    project?: number;
    depart?: number;
    dep2?: number;
    dep3?: number;
    dep4?: number;
    dep5?: number;
    proj?: number;
    radii?: readonly number[];
  } | null = null;

  private sections: JourneySections = {
    introTop: 0,
    stackTop: 0,
    offersTop: 0,
    selectionTop: 0,
    galaxyTop: 0,
    ludoraTop: 0,
    magnotesTop: 0,
    studiesTop: 0,
    siteguardianTop: 0,
    contactTop: 0,
  };
  private heroPlacement: Placement | null = null;
  private dirty = true;
  private measured = { width: 0, height: 0 };
  private observer: ResizeObserver | null = null;
  private pad = 0;
  private lastPageY = -1;
  /** Bord droit (px page) des colonnes de texte de l'Approche et de la grille de Solutions. */
  private introRight = 0;
  private offersRight = 0;
  /** Bord droit (px page) de la carte d'AIGen : l'atelier de calcul se pose à sa droite. */
  private studiesRight = 0;
  /** Bord droit (px page) de la carte de SiteGuardian : le portique de vérification se pose à sa droite. */
  private siteguardianRight = 0;
  /** Bord droit (px page) de la lettre de Contact et bande réservée en tête de la section (cadre étroit). */
  private contactRight = 0;
  private contactBand = { top: 0, height: 0 };
  private readonly onSettled = (): void => {
    this.settled = true;
  };
  private readonly onSkip = (): void => {
    if (this.startedAt === null || this.skipAt !== null || this.current >= 1)
      return;
    this.skipAt = performance.now();
    this.skipFrom = this.current;
  };

  /**
   * Configuration de Solutions : quittée (a), visée (b) et avancement de l'une vers
   * l'autre (k) ; `wa` et `wb` sont l'avancement de la construction de chacune.
   */
  private readonly solFrame: SolState = {
    build: 0,
    a: 0,
    b: 0,
    k: 0,
    exit: 0,
    wa: 0,
    wb: 0,
    compact: 0,
  };
  private readonly machine = newMachine();
  private shapeLast = 0;
  private shapeHold: ShapeState | null = null;
  private busy = false;
  private readonly onShape = (event: Event): void => {
    const detail = (
      event as CustomEvent<{
        index?: number;
        replay?: boolean;
        finish?: boolean;
      }>
    ).detail;
    if (detail?.finish) finish(this.machine);
    const index = detail?.index;
    if (typeof index === 'number' && index >= 0 && index < SHAPE_IDS.length)
      choose(this.machine, index, Boolean(detail?.replay), SHAPE_IDS.length);
  };

  /**
   * Fait avancer le constructeur (machine pure `solutions/shapeMachine`) : sur
   * un choix du visiteur, il défait la réalisation en cours, échange la matière
   * puis construit la nouvelle ; un nouveau choix réoriente aussitôt. Rien ne
   * démarre sans intention : la première construction se joue à l'arrivée dans
   * Solutions. Immédiat en mouvement réduit. Annonce à l'interface quand le
   * constructeur travaille ou se repose (`solutions-phase`).
   */
  private stepShape(time: number, animated: boolean, build: number): void {
    const dt = this.shapeLast
      ? Math.min(this.trio ? 250 : 80, Math.max(0, time - this.shapeLast))
      : 16;
    this.shapeLast = time;
    stepMachine(this.machine, dt, animated, build, (index) =>
      this.trio ? [2660, 2820, 3060, 2940][index] : LAYOUTS[index].duration
    );
    const busy = animated && isBusy(this.machine, build);
    if (busy !== this.busy) {
      this.busy = busy;
      window.dispatchEvent(
        new CustomEvent('solutions-phase', { detail: { busy } })
      );
    }
  }

  /** Familles allumées par « Lire par produit » ; `null` = tout le système. */
  private lens: readonly boolean[] | null = null;
  /** Produit lu (indice dans PRODUCT_IDS) et technologies que sa fiche déclare. */
  private product = -1;
  private techOn: readonly boolean[] | null = null;
  /** Exploration de la sculpture, lissée : elle ne saute jamais d'une valeur à l'autre. */
  private readonly ex = {
    amount: 0,
    turn: 0,
    signal: 0,
    last: 0,
    aux: [] as number[],
  };

  /** Ligne de la liste de Sélection sous le pointeur ou le focus : le projet correspondant passe devant. */
  private focusRow(event: Event, on: boolean): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const row = target.closest('#projects-intro .project-threshold__list a');
    if (!row) return;
    const items = Array.from(
      document.querySelectorAll('#projects-intro .project-threshold__list a')
    );
    const index = items.indexOf(row);
    if (index < 0 || index >= this.focusTarget.length) return;
    this.focusTarget.fill(0);
    if (on) this.focusTarget[index] = 1;
  }
  private readonly onRowIn = (event: Event): void => this.focusRow(event, true);
  private readonly onRowOut = (event: Event): void =>
    this.focusRow(event, false);

  /** Avance la mise en avant : lissée, immédiate en mouvement réduit. */
  /** Rayons des orbites de Galaxy : suivent l'échelle choisie dans l'observatoire, avec la même douceur que le focus. */
  private stepRadii(
    time: number,
    animated: boolean,
    target: readonly number[] | undefined
  ): void {
    const dt = Math.min(100, Math.max(0, time - this.radiiLast));
    this.radiiLast = time;
    const k = animated ? 1 - Math.exp(-dt / 220) : 1;
    const goal = this.selectionHold?.radii ?? target ?? GALAXY_COMPRESSED;
    for (let i = 0; i < this.radiiValue.length; i += 1)
      this.radiiValue[i] +=
        ((goal[i] ?? GALAXY_COMPRESSED[i]) - this.radiiValue[i]) * k;
  }

  /**
   * Projection de MagNotes (cyclique : 0 canvas, 1 Kanban, 2 chronologie). La cible est le choix du visiteur dans
   * l'atelier du chapitre (`view`), sinon la lecture automatique de la sculpture ; la valeur la rejoint par le plus
   * court chemin, à vitesse bornée : une cible qui change en cours de route renverse le mouvement, sans file d'attente.
   * Mouvement réduit : la cible est montrée directement. Tant que la matière n'est pas arrivée, la valeur se cale
   * sur la cible (aucun vol caché).
   */
  private stepProjection(
    time: number,
    animated: boolean,
    view: number | undefined,
    arrival: number
  ): number {
    const hold = this.selectionHold?.proj;
    const goal = hold ?? view ?? autoProjection(time + POSTER);
    const dt = Math.min(0.1, Math.max(0, time - this.projLast));
    this.projLast = time;
    if (!animated || arrival <= 0.001) {
      this.projValue = goal;
      return this.projValue;
    }
    const delta = ((((goal - this.projValue + 1.5) % 3) + 3) % 3) - 1.5;
    const stepMax = PROJECTION_SPEED * dt;
    const move = Math.max(-stepMax, Math.min(stepMax, delta));
    this.projValue = (((this.projValue + move) % 3) + 3) % 3;
    if (Math.abs(delta) < 1e-4) this.projValue = goal;
    return this.projValue;
  }

  /** Avancement du glissement des fiches N01 à N03 vers leurs nouveaux réglages (1 = posées). */
  private liveK = 1;
  /**
   * Réglages de l'atelier relus par la sculpture : un changement déclenche un glissement des fiches concernées
   * (immédiat en mouvement réduit) ; la fermeture de l'atelier rend le modèle initial par le même glissement.
   */
  private stepLive(
    time: number,
    animated: boolean,
    notes: HeroFrame['magnotesNotes']
  ): void {
    if (notes !== this.liveInput) {
      this.liveInput = notes;
      const next = notes ? liveOf(notes) : undefined;
      if ((next?.key ?? '') !== (this.liveNow?.key ?? '')) {
        this.liveFrom = this.liveNow;
        this.liveNow = next;
        this.liveAt = time;
      }
    }
    const k = animated ? clamp01((time - this.liveAt) / LIVE_GLIDE_MS) : 1;
    this.liveK = k;
    if (k >= 1) this.liveFrom = undefined;
  }

  /**
   * AIGen : états des tâches du laboratoire d'exécution relus par la sculpture. La progression est lissée vers la
   * valeur autoritaire (immédiate en mouvement réduit) ; sans tâche, la chaîne reprend son cycle de démonstration.
   */
  private stepRun(
    time: number,
    animated: boolean,
    tasks: HeroFrame['aigenRun']
  ): readonly RunSlot[] | undefined {
    const dt = this.runLast
      ? Math.min(80, Math.max(0, time - this.runLast))
      : 16;
    this.runLast = time;
    const k = animated ? 1 - Math.exp(-dt / 220) : 1;
    const has = Boolean(tasks && tasks.length > 0);
    for (let i = 0; i < this.runValue.length; i += 1) {
      const slot = this.runValue[i];
      const task = has ? tasks?.[i] : undefined;
      const goalState = task ? (RUN_STATES[task.state] ?? -1) : -1;
      const goal = task ? Math.max(0, Math.min(1, task.progress / 100)) : 0;
      // Un changement d'état saute (la tâche change de place) ; seule la progression glisse.
      if (slot.s !== goalState) slot.p = goal;
      slot.s = goalState;
      slot.p += (goal - slot.p) * k;
      if (Math.abs(goal - slot.p) < 1e-3) slot.p = goal;
    }
    return has ? this.runValue : undefined;
  }

  /**
   * SiteGuardian : état du laboratoire de résilience relu par la sculpture. Tant que le laboratoire n'a rendu aucune
   * sonde, la sculpture suit son cycle de démonstration (`undefined`) ; ensuite elle en reprend l'état et l'historique.
   */
  private stepDiag(diag: HeroFrame['siteguardianDiag']): DiagFrame | undefined {
    if (!diag || diag.history.length === 0) {
      this.diagNow.driven = false;
      this.diagNow.n = 0;
      this.diagNow.active = false;
      return undefined;
    }
    const list = this.diagHist;
    list.length = 0;
    for (const probe of diag.history) list.push(probe === 'success' ? 1 : 0);
    const index = DIAG_STATES.indexOf(
      diag.state as (typeof DIAG_STATES)[number]
    );
    this.diagFrame.s = Math.max(0, index);
    this.diagFrame.active = diag.active;
    this.diagNow.driven = true;
    this.diagNow.s = this.diagFrame.s;
    this.diagNow.n = list.length;
    this.diagNow.active = diag.active;
    return this.diagFrame;
  }

  private stepFocus(time: number, animated: boolean): void {
    const dt = this.focusLast
      ? Math.min(80, Math.max(0, time - this.focusLast))
      : 16;
    this.focusLast = time;
    const k = animated ? 1 - Math.exp(-dt / 170) : 1;
    const hold = this.selectionHold;
    for (let i = 0; i < this.focusValue.length; i += 1) {
      const goal =
        hold?.focus !== undefined
          ? i === (hold.project ?? 0)
            ? hold.focus
            : 0
          : this.focusTarget[i];
      this.focusValue[i] += (goal - this.focusValue[i]) * k;
    }
  }

  /**
   * Point (monde) où le chapitre suivant prend le relais : le projet que Sélection précède (`selection`, vers
   * Galaxy) ou le centre de la composition de Galaxy (`galaxy`, vers Ludora) ; faux si la matière est absente.
   */
  handoff(
    out: Vector3,
    which: 'selection' | 'galaxy' | 'ludora' | 'magnotes' = 'selection'
  ): boolean {
    if (!SOLUTIONS_MODULAR) return false;
    const compact =
      this.measured.width / Math.max(1, this.measured.height) < 0.8;
    const a =
      which === 'ludora'
        ? ludoraScene(compact, ludoraVariant(graineDeVisite())).anchors[0]
        : which === 'magnotes'
          ? magnotesScene(compact).anchors[0]
          : (which === 'galaxy' ? galaxyScene : selectionScene)(compact)
              .anchors[0];
    this.anchor.updateMatrixWorld(true);
    out.set(a[0] * CELL, a[1] * CELL, a[2] * CELL);
    this.matter.group.localToWorld(out);
    return true;
  }

  private readonly onLens = (event: Event): void => {
    const detail = (
      event as CustomEvent<{ matches?: boolean[]; product?: string | null }>
    ).detail;
    const matches = detail?.matches;
    this.lens =
      Array.isArray(matches) && matches.length === 4 && !matches.every(Boolean)
        ? matches
        : null;
    const index = detail?.product
      ? PRODUCT_IDS.indexOf(detail.product as (typeof PRODUCT_IDS)[number])
      : -1;
    this.product = index;
    this.techOn = techMask(index);
  };

  /** Avance les valeurs lissées de l'exploration ; immédiat en mouvement réduit. */
  private stepExplore(
    rig: NonNullable<HeroFrame['exploration']> | null,
    animated: boolean,
    time: number
  ): void {
    const ex = this.ex;
    const dt = ex.last ? Math.min(80, Math.max(0, time - ex.last)) : 16;
    ex.last = time;
    const k = animated ? 1 - Math.exp(-dt / SMOOTH_MS) : 1;
    const targetSignal = Math.max(rig ? rig.weight : 0, this.lens ? 1 : 0);
    ex.signal += (targetSignal - ex.signal) * k;
    // Valeurs propres au concept : même cibles en cabinet ou en lecture seule, retour au repos hors cabinet.
    const target: SelectionTarget = {
      selected: rig ? rig.selected : 0,
      component: rig ? rig.component : -1,
      product: this.product,
    };
    const goals = ACTIVE_CONCEPT.auxTargets(target);
    const kAux = animated
      ? 1 - Math.exp(-dt / (ACTIVE_CONCEPT.auxSmooth ?? SMOOTH_MS))
      : 1;
    goals.forEach((goal, index) => {
      const value = ex.aux[index] ?? 0;
      // Angles : toujours par le plus court chemin.
      ex.aux[index] = ACTIVE_CONCEPT.auxAngle.includes(index)
        ? value + angleDelta(value, goal) * kAux
        : value + (goal - value) * kAux;
    });
    if (!rig) {
      ex.amount += (0 - ex.amount) * k;
      ex.turn += (0 - ex.turn) * k;
      return;
    }
    ex.amount += (rig.amount - ex.amount) * k;
    ex.turn += (rig.turn - ex.turn) * k;
  }

  constructor(private readonly host: HeroDirectorHost & { eye: Vector3 }) {
    this.captureAnchor();
    this.matter = new ModularJourney({
      envMap: host.envMap,
      compact: host.compact,
      clock: parseClockOverride(window.location.search),
    });
    this.anchor.add(this.matter.group);
    this.anchor.visible = false;
    host.scene.add(this.anchor);
    this.editorial = host.editorial;
    this.lights = new JourneyLights(host.scene);
    this.lights.setProfile(this.editorial);
    document.documentElement.dataset.parcours = 'modulaire';
    if (SOLUTIONS_MODULAR) {
      document.documentElement.dataset.solutions = 'modulaire';
      // Les commandes de Solutions s'installent dès que la matière existe.
      window.dispatchEvent(new Event('solutions-ready'));
    }
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.invalidate());
      for (const selector of [
        '#top .hero__inner',
        '#intro',
        '#stack',
        '#freelance',
      ]) {
        const node = document.querySelector(selector);
        if (node) this.observer.observe(node, { box: 'border-box' });
      }
    }
    document.addEventListener('pointerover', this.onRowIn, { passive: true });
    document.addEventListener('pointerout', this.onRowOut, { passive: true });
    document.addEventListener('focusin', this.onRowIn);
    document.addEventListener('focusout', this.onRowOut);
    window.addEventListener('stack-lens', this.onLens);
    window.addEventListener('solutions-config', this.onShape);
    window.addEventListener('world-settled', this.onSettled, { once: true });
    for (const name of SKIP_EVENTS)
      window.addEventListener(name, this.onSkip, { passive: true });
  }

  /** Emprise du monogramme (Hero) : la mesure de départ du rig de fondation. */
  get width(): number {
    return FORMATION_BOUNDS[0].width * CELL;
  }

  get height(): number {
    return FORMATION_BOUNDS[0].height * CELL;
  }

  /** Cibles de clic du cube de la Stack pour le cabinet d'exploration. */
  hitMeshes(): Mesh[] {
    return this.matter.hitMeshes();
  }

  productMeshes() {
    return this.matter.productMeshes();
  }

  invalidate(): void {
    this.dirty = true;
  }

  setEditorial(on: boolean): void {
    if (this.editorial === on) return;
    this.editorial = on;
    this.lights.setProfile(on);
    this.dirty = true;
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

  journey(value: number | null): void {
    this.forcedJourney = value;
  }

  shape(value: Partial<ShapeState> | null): void {
    this.shapeHold = value ? { ...this.machine.state, ...value } : null;
  }

  selection(
    value: {
      exit?: number;
      leave?: number;
      focus?: number;
      project?: number;
      depart?: number;
      dep2?: number;
      dep3?: number;
      dep4?: number;
      dep5?: number;
      proj?: number;
      radii?: readonly number[];
    } | null
  ): void {
    this.selectionHold = value;
  }

  /** Repli d'AIGen vers SiteGuardian (0 : atelier entier, 1 : replié) : le monde en tire l'apparition de l'œil. */
  aigenExit(): number {
    return this.lastDep4;
  }

  box(): { left: number; right: number; top: number; bottom: number } {
    return { ...this.boxNow };
  }

  ground(): { dip: number; lift: number; floor: number } {
    return {
      dip: this.groundDipNow,
      lift: this.groundDipNow * this.anchor.scale.x,
      floor: FLOOR_Y + FLOOR_GAP,
    };
  }

  state(): {
    journey: number;
    exit: number;
    leave: number;
    depart: number;
    dep2: number;
    dep3: number;
    dep4: number;
    dep5: number;
    proj: number;
    variant: number;
    radii: readonly number[];
    open: number;
    shape: ShapeState;
    focus: readonly number[];
    /** AIGen : états lissés des tâches du laboratoire (s : −1 vide, 0 attente, 1 en cours, 2 réussie, 3 échouée, 4 annulée). */
    run: readonly { s: number; p: number }[];
    /** SiteGuardian : la sculpture relit le laboratoire de résilience (état, nombre de sondes, incident actif) ou suit sa démonstration. */
    diag: { driven: boolean; s: number; n: number; active: boolean };
  } {
    return {
      journey: this.lastJourney,
      exit: this.lastExit,
      leave: this.lastLeave,
      depart: this.lastDepart,
      dep2: this.lastDep2,
      dep3: this.lastDep3,
      dep4: this.lastDep4,
      dep5: this.lastDep5,
      proj: this.projValue,
      variant: ludoraVariant(graineDeVisite()),
      radii: [...this.radiiValue],
      open: this.current,
      shape: { ...(this.shapeHold ?? this.machine.state) },
      focus: [...this.focusValue],
      run: this.runValue.map((slot) => ({ ...slot })),
      diag: { ...this.diagNow },
    };
  }

  private opening(now: number, animated: boolean): number {
    if (this.forced !== null) return this.forced;
    if (!animated) return 1;
    if (this.startedAt === null) {
      this.firstSeen ??= now;
      if (this.settled || now - this.firstSeen > 5000) this.startedAt = now;
      else return 0;
    }
    if (this.skipAt !== null)
      return lerp(this.skipFrom, 1, smooth((now - this.skipAt) / SKIP_MS));
    return clamp01((now - this.startedAt) / JOURNEY_OPENING_MS);
  }

  /** Positions des chapitres dans la page et zone libre du Hero, mesurées sur la mise en page réelle. */
  private measure(width: number, height: number): void {
    const top = (selector: string): number => {
      const node = document.querySelector<HTMLElement>(selector);
      return node ? pageBox(node).top : 0;
    };
    const band = Math.max(100, Math.min(320, 0.3 * height));
    const stage = shortColumn(width, height) ? 76 : Math.round(band + 88);
    this.sections = {
      introTop: top('#intro'),
      stackTop: top('#stack'),
      offersTop: top('#freelance'),
      selectionTop: top('#projects-intro'),
      galaxyTop: top('#galaxy'),
      ludoraTop: top('#ludora'),
      magnotesTop: top('#magnotes'),
      studiesTop: top('#studies'),
      siteguardianTop: document.getElementById('siteguardian')
        ? top('#siteguardian') - (width <= 980 ? stage : 0)
        : 0,
      contactTop: top('#contact'),
    };
    // Bord droit des trois colonnes de l'Approche : l'horloge se pose à leur droite.
    const facts = document.querySelector<HTMLElement>('#intro .intro__facts');
    this.introRight = facts ? pageBox(facts).right : 0;
    const grid = document.querySelector<HTMLElement>('#freelance .offer-grid');
    this.offersRight = grid ? pageBox(grid).right : 0;
    const study = document.querySelector<HTMLElement>('#studies .study');
    this.studiesRight = study ? pageBox(study).right : 0;
    const guardian = document.querySelector<HTMLElement>(
      '#studies #siteguardian'
    );
    this.siteguardianRight = guardian ? pageBox(guardian).right : 0;
    // Colonne de texte réelle (le formulaire replié, 34 rem) : le conteneur de la lettre est plus large que son contenu.
    const letter = document.querySelector<HTMLElement>(
      '#contact .contact__disclosure'
    );
    this.contactRight = letter ? pageBox(letter).right : 0;
    const contact = document.getElementById('contact');
    this.contactBand = contact
      ? {
          top: pageBox(contact).top,
          height: Number.parseFloat(getComputedStyle(contact).paddingTop) || 0,
        }
      : { top: 0, height: 0 };
    const inner = document.querySelector<HTMLElement>('#top .hero__inner');
    const hud = document.querySelector<HTMLElement>('.hud');
    const header = hud ? Math.max(0, hud.getBoundingClientRect().bottom) : 0;
    this.heroPlacement = inner
      ? placeMonogram({ width, height, content: pageBox(inner), header })
      : null;
    // Sous 981 px, l'Approche et la Stack réservent en tête une bande pour la matière.
    const pad = Math.round(header + band + 24);
    const padChanged =
      width <= 980 && (pad !== this.pad || height !== this.measured.height);
    if (padChanged) {
      window.dispatchEvent(new Event('journey-before-layout'));
      this.pad = pad;
      document.documentElement.style.setProperty('--journey-pad', `${pad}px`);
      document.documentElement.style.setProperty(
        '--journey-stage',
        `${stage}px`
      );
    }
    this.measured = { width, height };
    // Une bande réservée décale les chapitres suivants : on mesure une fois de plus.
    this.dirty = padChanged;
    if (padChanged) {
      this.realignAnchor();
      // Relire la géométrie après écriture avant le tout premier rendu.
      this.measure(width, height);
      window.dispatchEvent(new Event('journey-layout'));
    }
  }

  /** Zone libre de chaque chapitre, en pixels : centre dans la page (y), largeur et hauteur. */
  private zones(
    width: number,
    height: number,
    scrollY: number,
    animated: boolean
  ): Zone[] {
    const hero = this.heroPlacement;
    const heroBox = hero?.box ?? {
      left: 12,
      right: width - 12,
      top: 64,
      bottom: 0.4 * height,
    };
    const heroZone: Zone = {
      cx: (heroBox.left + heroBox.right) / 2,
      cy: (heroBox.top + heroBox.bottom) / 2,
      w: heroBox.right - heroBox.left,
      h: heroBox.bottom - heroBox.top,
    };
    const { introTop, stackTop, offersTop } = this.sections;
    // Fin de Solutions : le haut de Sélection, sinon trois hauteurs d'écran après son début.
    const solutionsEnd = this.sections.selectionTop || offersTop + 3 * height;
    const selectionTop = this.sections.selectionTop || solutionsEnd;
    if (shortColumn(width, height)) {
      // Garder le sujet dans la colonne libre pendant la lecture de chaque carte.
      const side = {
        cx: width * 0.785,
        cy: scrollY + height * 0.49,
        w: width * 0.38,
        h: height * 0.69,
      };
      return [heroZone, side, side, side, side];
    }
    if (isColumn(width, height)) {
      const w = 0.36 * width;
      const h = 0.58 * height;
      const sticky = (top: number, bottom: number): number =>
        Math.max(top + h / 2, Math.min(bottom - h / 2, scrollY + height * 0.5));
      return [
        heroZone,
        { cx: 0.79 * width, cy: sticky(introTop, stackTop), w, h },
        { cx: 0.79 * width, cy: sticky(stackTop, offersTop), w, h },
        { cx: 0.79 * width, cy: sticky(offersTop, solutionsEnd), w, h },
        // Sélection puis chapitres 3D suivants (Galaxy, Ludora, MagNotes) : la colonne reste fixe dans le viewport
        // après la fin de la section, au lieu de défiler hors champ avec elle.
        {
          cx: 0.79 * width,
          cy: Math.max(selectionTop + h / 2, scrollY + height * 0.5),
          w,
          h,
        },
      ];
    }
    const header = this.pad > 0 ? this.pad : 0;
    const band = Math.max(100, Math.min(320, 0.3 * height));
    const bandZone = (top: number): Zone => ({
      cx: width / 2,
      cy: top + header - band / 2 - 18,
      w: width - 24,
      h: band,
    });
    // Dans le couloir libre entre deux cartes, accompagner le titre entrant.
    // Aux arrêts, la bande revient sous le bandeau sans dépendre du sens de lecture.
    let offset = 0;
    for (const top of [
      selectionTop,
      this.sections.galaxyTop,
      this.sections.ludoraTop,
      this.sections.magnotesTop,
      this.sections.studiesTop,
      this.sections.siteguardianTop,
    ]) {
      if (!top || top <= scrollY) continue;
      const gap = (top - scrollY) / height;
      if (animated) {
        // La dernière offre comporte encore un appel à l'action à 75 % de hauteur.
        // Accompagner la bande entrante dès le début du vol au lieu de couper son texte.
        const onset = top === selectionTop ? 1.2 : 1;
        const travel = height * gap * smooth(Math.min(1, (onset - gap) / 0.5));
        // Réserver la hauteur de la sculpture et du rail inférieur durant le vol.
        offset = Math.min(travel, Math.max(0, height - band - 128));
      }
      break;
    }
    const fixedZone: Zone = {
      cx: width / 2,
      cy: scrollY + offset + 64 + band / 2,
      w: width - 24,
      h: band,
    };
    return [
      heroZone,
      bandZone(introTop),
      bandZone(stackTop),
      bandZone(offersTop),
      fixedZone,
    ];
  }

  /** Mémorise l'ancre d'arrivée posée par le navigateur (rien si l'URL n'en porte pas ou si le visiteur est en haut de page). */
  private captureAnchor(): void {
    const id = decodeURIComponent(location.hash.slice(1));
    const el = id && id !== 'top' ? document.getElementById(id) : null;
    if (!el?.closest('main') || window.scrollY < 1) return;
    // Seule l'arrivée exacte sur l'ancre se préserve : une position restaurée par le navigateur reste la sienne.
    const offset = el.getBoundingClientRect().top;
    const margin =
      (Number.parseFloat(getComputedStyle(el).scrollMarginTop) || 0) +
      (Number.parseFloat(
        getComputedStyle(document.documentElement).scrollPaddingTop
      ) || 0);
    if (Math.min(Math.abs(offset), Math.abs(offset - margin)) > 2) return;
    this.anchorEl = el;
    this.anchorOffset = el.matches('.chapter, #projects-intro, #studies')
      ? 0
      : offset;
    this.anchorY = window.scrollY;
  }

  /**
   * Arrivée sur une ancre : les bandes réservées en tête de chapitre décalent la page après le premier affichage.
   * Sans ancrage de défilement (WebKit), la page resterait un écran trop haut. Tant que le visiteur n'a pas défilé
   * (la position est encore celle posée par le navigateur) et au début de la visite seulement, on replace la section
   * visée à la même distance du haut de l'écran qu'à l'arrivée ; au moindre autre déplacement, on s'efface.
   */
  private realignAnchor(): void {
    const el = this.anchorEl;
    if (!el) return;
    if (
      performance.now() - this.bootAt > 8000 ||
      Math.abs(window.scrollY - this.anchorY) > 2
    ) {
      this.anchorEl = null;
      return;
    }
    const y = Math.round(
      el.getBoundingClientRect().top + window.scrollY - this.anchorOffset
    );
    if (Math.abs(y - window.scrollY) < 1) return;
    window.scrollTo({ top: y, behavior: 'instant' });
    this.anchorY = window.scrollY;
  }

  /**
   * Zone de Contact en cadre étroit : paysage court, moitié droite fixe dans le viewport (le texte est à gauche) ;
   * sinon la bande réservée au-dessus du titre, mesurée sur la page, sous les commandes et au-dessus du folio.
   */
  private contactZone(width: number, height: number, scrollY: number): Zone {
    if (width > height && height <= 520)
      return {
        cx: 0.76 * width,
        cy: scrollY + height * 0.54,
        w: 0.44 * width,
        h: 0.78 * height,
      };
    const hud = 76;
    const bottom = this.contactBand.top + this.contactBand.height - 6;
    const h = Math.max(150, this.contactBand.height - hud - 6);
    return { cx: width / 2, cy: bottom - h / 2, w: width - 24, h };
  }

  apply(
    frame: HeroFrame,
    _world: Object3D,
    hidden: Array<Object3D | undefined>
  ): void {
    const width = frame.width;
    const height = frame.height;
    const resized =
      this.measured.width !== width || this.measured.height !== height;
    if (this.dirty || resized) {
      const aligned =
        resized && this.measured.width && !frame.exploration
          ? (['stackTop', 'galaxyTop'] as const).find(
              (key) =>
                Math.abs((this.sections[key] ?? -100) - this.lastPageY) < 2
            )
          : undefined;
      this.measure(width, height);
      if (aligned && this.sections[aligned]) {
        window.dispatchEvent(
          new CustomEvent('journey-align', {
            detail: aligned === 'stackTop' ? 'stack' : 'galaxy',
          })
        );
      }
    }
    const scrollY = window.scrollY;
    this.lastPageY = scrollY;
    const raw = journeyProgress(scrollY, height, this.sections);
    // Solutions modulaire : l'avancement se prolonge jusqu'à 3 et le repli est celui de Sélection.
    const own = SOLUTIONS_MODULAR
      ? solutionsProgress(
          scrollY,
          height,
          this.sections,
          !(width > 980 && width / Math.max(1, height) >= 1.15)
        )
      : null;
    let journey =
      this.forcedJourney ?? (own ? raw.journey + own.build : raw.journey);
    let exit = this.forcedJourney !== null ? 0 : own ? own.exit : raw.exit;
    let leave = this.forcedJourney !== null ? 0 : own ? own.leave : 0;
    let depart = this.forcedJourney !== null ? 0 : own ? own.depart : 0;
    let dep2 = this.forcedJourney !== null ? 0 : own ? own.dep2 : 0;
    let dep3 = this.forcedJourney !== null ? 0 : own ? own.dep3 : 0;
    let dep4 = this.forcedJourney !== null ? 0 : own ? own.dep4 : 0;
    let dep5 = this.forcedJourney !== null ? 0 : own ? own.dep5 : 0;
    // Sans SiteGuardian, l’atelier cède directement la place à la lettre.
    if (!this.sections.siteguardianTop) dep4 = dep5;
    const held = this.selectionHold;
    if (held && SOLUTIONS_MODULAR) {
      exit = held.exit ?? exit;
      leave = held.leave ?? leave;
      depart = held.depart ?? depart;
      dep2 = held.dep2 ?? dep2;
      dep3 = held.dep3 ?? dep3;
      dep4 = held.dep4 ?? dep4;
      dep5 = held.dep5 ?? dep5;
    }
    if (!frame.animated) {
      // Mouvement réduit : pas de transformation vue, le chapitre change net.
      journey = Math.round(journey);
      exit = exit > 0.5 ? 1 : 0;
      leave = leave > 0.5 ? 1 : 0;
      depart = depart > 0.5 ? 1 : 0;
      dep2 = dep2 > 0.5 ? 1 : 0;
      dep3 = dep3 > 0.5 ? 1 : 0;
      dep4 = dep4 > 0.5 ? 1 : 0;
      dep5 = dep5 > 0.5 ? 1 : 0;
    }
    // Cabinet : le cube est toujours montré assemblé, où que le défilement se soit arrêté.
    const rig = frame.exploration ?? null;
    const product = rig?.kind === 'stack' ? undefined : rig?.kind;
    if (rig && product) {
      // Garder le projet choisi même si le panneau déplace la page.
      journey = lerp(journey, 3, rig.weight);
      exit = lerp(exit, 1, rig.weight);
      leave = lerp(leave, 1, rig.weight);
      depart = lerp(depart, product === 'galaxy' ? 0 : 1, rig.weight);
      dep2 = lerp(dep2, product === 'magnotes' ? 1 : 0, rig.weight);
      dep3 *= 1 - rig.weight;
      dep4 *= 1 - rig.weight;
      dep5 *= 1 - rig.weight;
    } else if (rig && rig.weight > 0) {
      journey = lerp(journey, 2, rig.weight);
      exit = lerp(exit, 0, rig.weight);
    }
    this.lastJourney = journey;
    this.lastExit = exit;
    this.lastLeave = leave;
    this.lastDepart = depart;
    this.lastDep2 = dep2;
    this.lastDep3 = dep3;
    this.lastDep4 = dep4;
    this.lastDep5 = dep5;
    // SiteGuardian : l'état relu du laboratoire reste à jour même quand la matière est repliée.
    const diagState = this.stepDiag(frame.siteguardianDiag);
    // Solutions modulaire : la matière devient la lettre de Contact et reste jusqu'à la fin de la page.
    const gone = SOLUTIONS_MODULAR ? 0 : exit;
    const active = gone < 0.999 && !frame.inspecting;
    this.anchor.visible = active;
    if (active) for (const node of hidden) if (node) node.visible = false;
    if (!active) {
      this.trio?.hide();
      return;
    }
    const now = performance.now();
    this.current = this.opening(now, frame.animated);
    this.setEditorial(frame.editorial);

    this.stepShape(frame.time, frame.animated, Math.max(0, journey - 2));
    const shape = this.shapeHold ?? this.machine.state;
    const buildV = SOLUTIONS_MODULAR ? Math.max(0, journey - 2) : 0;
    let sol: SolState | null = null;
    if (SOLUTIONS_MODULAR) {
      // Un seul objet d'état, réutilisé à chaque image ; cadre étroit (portrait) : réalisation resserrée.
      sol = this.solFrame;
      sol.build = buildV;
      sol.a = shape.a;
      sol.b = shape.b;
      sol.k = shape.k;
      sol.wa = shape.wa;
      sol.wb = shape.wb;
      sol.exit = exit;
      sol.leave = leave;
      sol.depart = depart;
      sol.dep2 = dep2;
      sol.dep3 = dep3;
      sol.dep4 = dep4;
      sol.dep5 = dep5;
      sol.diag = diagState;
      sol.run = this.stepRun(frame.time, frame.animated, frame.aigenRun);
      sol.proj = this.stepProjection(
        frame.animated ? frame.time * 0.001 : 0,
        frame.animated,
        product === 'magnotes' && rig && !this.projects?.before
          ? rig.selected
          : frame.magnotesView,
        dep2
      );
      this.stepLive(frame.time, frame.animated, frame.magnotesNotes);
      sol.live = this.liveNow;
      sol.liveFrom = this.liveFrom;
      sol.liveK = this.liveK;
      sol.variant = ludoraVariant(graineDeVisite());
      this.stepRadii(frame.time, frame.animated, frame.galaxyRadii);
      sol.radii = this.radiiValue;
      this.stepFocus(frame.time, frame.animated);
      sol.focus = this.focusValue;
      sol.compact = width / height < 0.8 ? 1 : 0;
    }
    let extent = this.matter.extent(Math.min(2, journey));
    if (sol && buildV > 0) {
      const target = solutionExtent(sol);
      const tb = smooth(buildV);
      extent = {
        width: lerp(extent.width, target.w * CELL, tb),
        height: lerp(extent.height, target.h * CELL, tb),
      };
    }
    const unit = height / VISIBLE_HEIGHT;
    const segment = Math.min(2, Math.floor(journey));
    const t = smooth(journey - segment);
    let finalSize: number;
    let scale: number;
    let x: number;
    let y: number;
    if (!this.editorial) {
      // Studio : la matière reste sur le sol de la scène, à droite du texte qui défile.
      const wide = Math.min(0.4 * width, 640);
      const zoneH = lerp(0.58 * height, 0.66 * height, smooth(dep5));
      // L'Approche s'inscrit à droite des colonnes de texte (jamais dessous).
      const rightEdge = 0.955 * width;
      const leftEdge = Math.max(this.introRight + 28, 0.5 * width);
      const introW = Math.min(wide, Math.max(220, rightEdge - leftEdge));
      const introCx = rightEdge - introW / 2;
      const stackCx = 0.745 * width;
      // Solutions : la forme se tient à droite des quatre cartes, jamais dessous.
      const offersW =
        this.offersRight > 0
          ? Math.min(wide, Math.max(260, rightEdge - this.offersRight - 20))
          : wide;
      const offersCx = rightEdge - offersW / 2;
      const widths = [wide, introW, wide, offersW, wide] as const;
      const centres = [stackCx, introCx, stackCx, offersCx, stackCx] as const;
      // Sélection : de la grille de Solutions à la colonne de la composition, selon la formation.
      const toSelection = smooth(exit);
      const zoneW = lerp(
        lerp(widths[segment], widths[Math.min(3, segment + 1)], t),
        widths[4],
        toSelection
      );
      const zoneCx = lerp(
        lerp(centres[segment], centres[Math.min(3, segment + 1)], t),
        centres[4],
        toSelection
      );
      // Ludora : le texte est à droite, la salle des règles passe à gauche (comme le dé de l'ancien parcours).
      const toLudora = smooth(depart);
      const ludoraCx = Math.max(0.3 * width, 200 + wide * 0.5);
      // MagNotes : le moteur de projections revient à droite du texte, dans la zone des chapitres précédents.
      const cx1 = lerp(lerp(zoneCx, ludoraCx, toLudora), stackCx, smooth(dep2));
      // AIGen : la carte de l'étude est large ; l'atelier de calcul se tient à sa droite, jamais dessous.
      const aigW =
        this.studiesRight > 0
          ? Math.min(wide, Math.max(300, rightEdge - this.studiesRight - 24))
          : wide;
      const toAigen = smooth(dep3);
      // SiteGuardian : même principe, à droite de sa propre carte.
      const sgW =
        this.siteguardianRight > 0
          ? Math.min(
              wide,
              Math.max(300, rightEdge - this.siteguardianRight - 24)
            )
          : aigW;
      const toGuardian = smooth(dep4);
      // Contact : à droite de la lettre, un peu plus large que les chapitres précédents (la signature finale).
      const ctW =
        this.contactRight > 0
          ? Math.min(
              wide * 1.12,
              Math.max(320, rightEdge - this.contactRight - 24)
            )
          : wide;
      const toContact = smooth(dep5);
      const cx0 = lerp(
        lerp(
          lerp(cx1, rightEdge - aigW / 2, toAigen),
          rightEdge - sgW / 2,
          toGuardian
        ),
        rightEdge - ctW / 2,
        toContact
      );
      const zoneWide = lerp(
        lerp(lerp(zoneW, aigW, toAigen), sgW, toGuardian),
        ctW,
        toContact
      );
      scale = Math.min(
        zoneWide / (extent.width * unit),
        zoneH / (extent.height * unit),
        lerp(
          MAX_SCALE_STUDIO[segment],
          MAX_SCALE_STUDIO[Math.min(3, segment + 1)],
          t
        )
      );
      finalSize = Math.min(zoneWide, zoneH);
      x = (cx0 - width / 2) / unit;
      y = FLOOR_Y + FLOOR_GAP + (extent.height * scale) / 2;
    } else {
      const zones = this.zones(width, height, scrollY, frame.animated);
      const a = zones[segment];
      const b = zones[Math.min(3, segment + 1)];
      const sel = zones[4] ?? b;
      // Cadre étroit : la bande de Solutions a déjà quitté l'écran vers le haut ; la scène rejoint la bande
      // fixe de Sélection dès le premier tiers de la formation, pour que les cubes s'assemblent à la vue.
      const e = smooth(Math.min(1, exit * 2.6));
      const colCx = lerp(lerp(a.cx, b.cx, t), sel.cx, e);
      // Colonne large : Ludora met son texte à droite, la salle passe à gauche puis revient pour MagNotes.
      const cx = isColumn(width, height)
        ? lerp(lerp(colCx, 0.33 * width, smooth(depart)), sel.cx, smooth(dep2))
        : colCx;
      // Reprendre la matière dans la fenêtre visible quand la bande sortante est loin du cadre.
      const startY =
        !isColumn(width, height) && !shortColumn(width, height) && segment > 0
          ? lerp(
              a.cy,
              Math.max(a.cy, scrollY + 64 + a.h / 2),
              smooth(Math.min(1, t * 5))
            )
          : a.cy;
      const cy = lerp(
        lerp(startY, b.cy, t),
        sel.cy,
        smooth(Math.min(1, exit * 7))
      );
      let w = lerp(lerp(a.w, b.w, t), sel.w, e);
      let h = lerp(lerp(a.h, b.h, t), sel.h, e);
      let cxF = cx;
      let cyF = cy;
      // Contact (cadre étroit) : la sculpture se pose dans la bande réservée en tête de la section, ancrée à la page
      // (portrait, tablette), ou dans la moitié droite en paysage court ; la colonne large garde celle de Sélection.
      const toContact = smooth(dep5);
      if (toContact > 0 && !isColumn(width, height)) {
        const zc = this.contactZone(width, height, scrollY);
        cxF = lerp(cxF, zc.cx, toContact);
        cyF = lerp(cyF, zc.cy, toContact);
        w = lerp(w, zc.w, toContact);
        h = lerp(h, zc.h, toContact);
      }
      if (this.trio)
        this.trio.band = Math.min(w * 0.44, h * (journey < 0.5 ? 0.71 : 0.46));
      scale =
        Math.min(w / (extent.width * unit), h / (extent.height * unit)) * FILL;
      finalSize = Math.min(w, h);
      x = (cxF - width / 2) / unit;
      // Le centre de la zone suit la page : la matière défile avec son chapitre.
      y = -(cyF - scrollY - height / 2) / unit;
    }
    // La collection actuelle garde toutes les pièces du même côté du texte.
    const fixedColumn =
      this.projects && !this.projects.before && isColumn(width, height);
    if (fixedColumn) x = (width * 0.26) / unit;
    const detail = this.override;
    if (detail) scale *= detail.zoom;
    // Cabinet : le cube vient se poser dans la scène d'exploration, mesurée sur la page.
    this.stepExplore(rig, frame.animated, frame.time);
    const weight = rig ? rig.weight : 0;
    if (sol)
      sol.inspection =
        product && rig
          ? {
              kind: product,
              selected: rig.selected,
              amount: this.ex.amount,
              weight,
              width: extent.width,
              height: extent.height,
            }
          : undefined;
    let cabinetRadius = 0;
    let cabinetWidth = 0;
    if (weight > 0.001) {
      const stage = document.querySelector<HTMLElement>('.inspection-stage');
      const box = stage && !stage.hidden ? stage.getBoundingClientRect() : null;
      if (box && box.width > 0) {
        cabinetWidth = box.width;
        cabinetRadius = Math.min(box.width * 0.408, box.height * 0.45);
        const spread = this.ex.amount;
        const unfold = ACTIVE_CONCEPT.unfold;
        const stageW = product
          ? extent.width * (1 + spread * 0.18)
          : extent.width + spread * unfold.w * CELL;
        const stageH = product
          ? extent.height * (1 + spread * 0.2)
          : extent.height + spread * unfold.h * CELL;
        const fit = product
          ? width <= 980
            ? 0.74
            : 0.79
          : ACTIVE_CONCEPT.view.fit;
        const stageScale = Math.min(
          ((fit + 0.06) * box.width) / (stageW * unit),
          ((fit - 0.04) * box.height) / (stageH * unit),
          MAX_SCALE_STUDIO[2]
        );
        x = lerp(x, (box.left + box.width / 2 - width / 2) / unit, weight);
        const stageCenter =
          product === 'ludora' && this.projects?.before
            ? 0.4
            : product === 'galaxy'
              ? 0.46
              : 0.5;
        y = lerp(
          y,
          (height / 2 - (box.top + box.height * stageCenter)) / unit,
          weight
        );
        scale = lerp(scale, stageScale, weight);
      }
    }
    this.anchor.position.set(x, y, 0);
    this.anchor.scale.setScalar(scale);

    const wobble = frame.animated ? Math.sin(frame.time * 0.0004) * 0.045 : 0;
    const amplitude = frame.compact ? 0.6 : 1;
    const pose = (table: readonly number[]): number =>
      lerp(table[Math.min(3, segment)], table[Math.min(3, segment + 1)], t);
    // Solutions : chaque configuration se présente sous l'angle où sa forme se lit.
    let poseYaw = pose(YAW);
    // Ouvrir les couronnes en portrait, compenser la perspective latérale en colonne.
    let posePitch =
      pose(PITCH) + pose([0.09, 0, frame.compact ? 0.58 : -0.29, 0]);
    if (sol && buildV > 0) {
      const view = solutionView(sol);
      const tb = smooth(buildV);
      poseYaw = lerp(poseYaw, view.yaw, tb);
      const tilt = (sol.compact ? 0.22 : 0.12) * (1 - smooth(sol.exit));
      posePitch = lerp(posePitch, view.pitch + tilt, tb);
    }
    const pointerYaw = detail ? detail.yaw : (frame.pointerX - 0.5) * 0.34;
    const pointerPitch = detail ? detail.pitch : (frame.pointerY - 0.5) * -0.12;
    const stageYaw =
      ACTIVE_CONCEPT.spin(this.ex.aux) +
      ACTIVE_CONCEPT.view.stageYaw +
      this.ex.turn;
    this.matter.group.rotation.y = lerp(
      poseYaw * amplitude + pointerYaw + wobble,
      product ? poseYaw + this.ex.turn : stageYaw,
      weight
    );
    this.matter.group.rotation.x = lerp(
      // Les plateaux ont déjà une vue compacte. Une seconde réduction les montre de profil.
      posePitch * lerp(amplitude, 1, smooth(exit)) + pointerPitch,
      product ? posePitch + 0.1 : ACTIVE_CONCEPT.view.stagePitch,
      weight
    );
    // Ancrage au sol (studio seulement, de la formation de Sélection à la sortie de MagNotes) : le groupe est incliné autour de son
    // centre, son arête basse passe donc sous la demi-hauteur de l'emprise non inclinée posée plus haut. On
    // relève la matière de l'enfoncement réel de l'enveloppe de la scène, selon l'inclinaison courante.
    const groundWeight = !this.editorial && sol ? 1 - clamp01(weight) : 0;
    const dip =
      sol && groundWeight > 0
        ? groundDip(
            sol,
            worldUp(
              this.matter.group.rotation.y,
              this.matter.group.rotation.x,
              this.up
            )
          )
        : 0;
    y = groundedY(y, dip, scale, groundWeight);
    this.groundDipNow = dip;
    this.anchor.position.y = y;
    // Le raccord utilise seulement la forme voisine et la sculpture retenue.
    // Ne jamais résoudre le gyroscope ni la table pendant le fondu d'échelle.
    const stackMix = clamp01((1 - Math.abs(journey - 2)) / 0.9);
    const galaxyMix = clamp01((leave - depart) / 0.84);
    const solo = this.duo && (stackMix >= 0.42 || galaxyMix >= 0.42);
    const activeProject = this.projects?.show({
      eye: this.host.eye,
      exit,
      leave,
      dep2,
      dep3,
      galaxy: galaxyMix,
      t: frame.animated ? frame.time * 0.001 : 0,
      animated: frame.animated,
      unit,
      scale,
      wide: isColumn(width, height),
      short: shortColumn(width, height),
      weight,
      radius: cabinetRadius,
      selected: rig?.selected ?? 0,
      amount: this.ex.amount,
      turn: this.ex.turn,
      yaw: pointerYaw,
      pitch: pointerPitch,
      focus: this.focusValue,
      proj: this.projValue,
      live: this.liveNow,
      from: this.liveFrom,
      k: this.liveK,
    });
    const finalVisible = this.finale?.show(
      dep3,
      dep4,
      dep5,
      frame.animated ? frame.time * 0.001 : 0,
      frame.animated,
      finalSize,
      scale * unit,
      pointerYaw,
      pointerPitch,
      sol?.run,
      diagState,
      this.trio?.letterOpening
    );
    let adjacent = journey;
    if (this.duo && sol) {
      if (journey > 1 && journey < 2) adjacent = 1;
      if (journey > 2) sol.build = 1;
      if (leave > 0 && leave < 1) sol.leave = 0;
      if (depart > 0) sol.depart = 1;
      if (this.trio && exit >= 0.58) sol.exit = 1;
      if (this.projects && !this.projects.before && dep3 >= 0.5) sol.dep3 = 1;
    }
    const replaced = this.trio?.update(
      journey,
      exit,
      stackMix,
      shape,
      frame.animated ? frame.time * 0.001 : 0,
      scale * unit,
      pointerYaw,
      pointerPitch,
      this.editorial,
      unit
    );
    if (!solo && !replaced && !activeProject && !finalVisible)
      this.matter.update({
        open: this.current,
        journey: adjacent,
        exit,
        time: frame.animated ? frame.time * 0.001 : 0,
        animated: frame.animated,
        solutions: sol ?? undefined,
        explore: {
          weight: product ? 0 : weight,
          signal: this.ex.signal,
          amount: this.ex.amount,
          selected: rig ? rig.selected : 0,
          component: rig ? rig.component : -1,
          lens: this.lens,
          product: this.product,
          techOn: this.techOn,
          aux: this.ex.aux,
        },
      });
    if (this.duo && scale > 0) {
      const wide = isColumn(width, height),
        short = shortColumn(width, height);
      const galaxy = galaxyMix > 0;
      const lateral = short || (width >= 760 && height < width && !wide);
      const radius = wide
        ? Math.min(width * (galaxy ? 0.188 : 0.168), height * 0.304)
        : lateral
          ? Math.min(width * 0.166, height * 0.32)
          : Math.min(width * 0.436, height * (galaxy ? 0.164 : 0.178), 183);
      this.duo.update(this.matter.group, {
        stack: stackMix,
        galaxy: galaxyMix,
        t: frame.animated ? frame.time * 0.001 : 0,
        radii: this.radiiValue,
        radius: lerp(radius, cabinetRadius || radius, weight),
        unit: scale * unit,
        dx: lateral
          ? (((width * 0.275) / unit - x) / scale) * (1 - weight)
          : wide && !galaxy && !fixedColumn
            ? ((width * 0.024) / (scale * unit)) * (1 - weight)
            : 0,
        maxWidth: lerp(
          lateral ? width * 0.36 : width * 0.88,
          cabinetWidth * 0.86,
          weight
        ),
        dy:
          (lateral
            ? ((height * 0.015) / unit - y) / scale
            : wide
              ? ((height * (galaxy ? 0.035 : 0.057)) / unit - y) / scale
              : ((height / 2 -
                  (galaxy ? 64 : 84) -
                  Math.min(160, height * 0.15)) /
                  unit -
                  y) /
                scale) *
          (1 - weight),
        yaw: pointerYaw,
        pitch: pointerPitch,
        mask: this.techOn,
        small: !wide,
        inspection: weight,
        selected: rig?.selected ?? -1,
        component: rig?.component ?? -1,
        amount: this.ex.amount,
        turn: this.ex.turn,
      });
    }
    if (replaced || activeProject || finalVisible)
      this.matter.group.visible = false;
    else if (this.projects && !this.projects.before && dep3 >= 0.5 && dep3 < 1)
      this.matter.group.scale.setScalar(0.055 + 0.945 * smooth(2 * dep3 - 1));
    else if (this.trio && exit >= 0.58 && exit < 1)
      this.matter.group.scale.setScalar(
        0.07 + 0.93 * smooth((exit - 0.58) / 0.42)
      );
    const boxW = extent.width * scale * unit;
    const boxH = extent.height * scale * unit;
    this.boxNow.left = width / 2 + x * unit - boxW / 2;
    this.boxNow.right = this.boxNow.left + boxW;
    this.boxNow.top = height / 2 - y * unit - boxH / 2;
    this.boxNow.bottom = this.boxNow.top + boxH;
    this.studioPose.x = x;
    const phase = solo
      ? this.duo?.presence
      : activeProject
        ? this.projects?.presence
        : finalVisible
          ? this.finale?.presence
          : replaced
            ? this.trio?.presence
            : 1;
    const piece = solo
      ? galaxyMix >= 0.42
        ? 'galaxy'
        : 'stack'
      : finalVisible
        ? dep5 >= 0.5
          ? 'contact'
          : dep4 >= 0.5
            ? 'siteguardian'
            : 'imagegeneratorlocal'
        : activeProject
          ? leave < 0.5
            ? 'projects-intro'
            : dep2 < 0.5
              ? 'ludora'
              : 'magnotes'
          : journey < 0.5
            ? 'top'
            : journey < 2
              ? 'intro'
              : 'freelance';
    this.trio?.present(
      piece,
      phase ?? 1,
      unit,
      finalVisible
        ? this.finale?.stage
        : activeProject
          ? this.projects?.stage
          : undefined
    );
    this.studioPose.strength = (phase ?? 1) * (1 - weight);
    this.lights.follow(
      x,
      y,
      smooth(clamp01(1 - gone)),
      frame.compact,
      extent.width * scale
    );
  }

  dispose(): void {
    this.observer?.disconnect();
    this.lights.dispose();
    this.duo?.dispose();
    this.trio?.dispose();
    this.projects?.dispose();
    this.finale?.dispose();
    document.documentElement.removeAttribute('data-parcours');
    document.documentElement.removeAttribute('data-solutions');
    document.documentElement.style.removeProperty('--journey-pad');
    document.documentElement.style.removeProperty('--journey-stage');
    document.removeEventListener('pointerover', this.onRowIn);
    document.removeEventListener('pointerout', this.onRowOut);
    document.removeEventListener('focusin', this.onRowIn);
    document.removeEventListener('focusout', this.onRowOut);
    window.removeEventListener('stack-lens', this.onLens);
    window.removeEventListener('solutions-config', this.onShape);
    window.removeEventListener('world-settled', this.onSettled);
    for (const name of SKIP_EVENTS)
      window.removeEventListener(name, this.onSkip);
    this.host.scene.remove(this.anchor);
    this.matter.dispose();
  }
}
