import {
  AdditiveBlending,
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  Box3,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CubeUVReflectionMapping,
  DataTexture,
  DirectionalLight,
  DodecahedronGeometry,
  DoubleSide,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  IcosahedronGeometry,
  Line,
  LineBasicMaterial,
  LoadingManager,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  Object3D,
  Path,
  PCFShadowMap,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  Shape,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  SphereGeometry,
  SpotLight,
  Texture,
  TubeGeometry,
  Vector3,
  Vector4,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { prefersReducedMotion } from '@/core/motion';
import { clockHandAngles } from '@/visual/clockHands';
import { createLightShaft } from '@/visual/LightShaft';
import { applyLampFinish } from '@/visual/lampFinish';
import {
  INTRO_MS,
  introRest,
  introState,
  presenceComposition,
  stagedPlacement,
  type IntroState,
  type Placement,
} from '@/visual/lampStaging';
import { GalaxySignature } from '@/visual/GalaxySignature';
import { TextureWarmupCache } from '@/visual/TextureWarmupCache';
import { applyMaterialDetail, detailKindFor } from '@/visual/materialDetail';
import { HeroStage } from '@/visual/HeroStage';
import { magnotesOrganization } from '@/visual/magnotesLayout';
import { KNOWLEDGE_VIEWS } from '@/visual/sculptureProjection';
import { ExplorationRig } from './ExplorationRig';
import { PreparationQueue } from './PreparationQueue';
import { prepareVariants } from './prepareVariants';
import { initialPreparation } from './initialPreparation';
import {
  handoffProgress,
  handoffVisibility,
  writeHandoff,
  type CinematicHandoff,
  type HandoffFrame,
} from './cinematicHandoff';
import type { Material } from 'three';
import type { ExplorationKind } from './explorationState';
import type { VisualScene, VisualState } from '@/visual/types';

import { readModel } from './modelTransport';
import {
  FoundationRig,
  type FoundationFrame,
} from './foundations/FoundationRig';
import { readFoundationMode } from './foundations/foundationBoot';
import { HeroDirector } from './hero/HeroDirector';
import { JourneyDirector } from './modular/JourneyDirector';
import { SOLUTIONS_MODULAR } from './modular/solutions/mode';
import {
  readHeroComposition,
  readHeroMode,
  readJourneyMode,
} from './hero/heroBoot';
import { pickProfile } from './hero/heroLayout';

const NODE_COUNT = 24;
type Renderable = Mesh | Points | Line | Sprite;
interface PendingAsset {
  url: string;
  scene: VisualScene;
  bytes?: ArrayBuffer;
  parsed?: GLTF;
  parsing?: Promise<GLTF | undefined>;
  installed: boolean;
  started?: boolean;
  prepared?: boolean;
  install: (asset: GLTF) => void;
}
const TAU = Math.PI * 2;
/** Albédo de la porcelaine face à la source proche, avant l'exposition de cadrage. */
const LAMP_REFLECTOR_ALBEDO = 0.12;
const LAMP_ENAMEL_COAT = 0.55;
const LAMP_ENAMEL_REFLECTION = 1.5;
const BULB_COLOR = new Color('#ffc08a');
const BOUNCE_COLOR = new Color('#ffd3a1');
const CONTACT_BULB_COLOR = new Color('#ffd1a4');
const CONTACT_BOUNCE_COLOR = new Color('#ffe6cc');
const LETTER_FINISHES: Readonly<Record<string, readonly [string, number]>> = {
  'blue black paper': ['#263d55', 0.26],
  'slate paper': ['#334d66', 0.26],
  'creased paper': ['#334a62', 0.26],
  'uncoated ivory paper': ['#d3c7b1', 0.22],
  'letterpress brass': ['#78512d', 0.28],
  'oxblood sealing wax': ['#8a5039', 0.36],
  'aged brass stamp': ['#bc925e', 0.32],
};
const PROJECT_SCENES: VisualScene[] = ['galaxy', 'ludora', 'magnotes'];
/** Centres des quatre modules du cube (x, y), dans l'ordre des familles. */
const CUBE_CENTERS: ReadonlyArray<readonly [number, number]> = [
  [-0.5, 0.5],
  [0.5, 0.5],
  [-0.5, -0.5],
  [0.5, -0.5],
];
/**
 * Cadrage par chapitre : la pièce courante prend la place que son récit exige
 * (la vitrine d'un produit pèse plus que l'étape d'un raccord). Valeurs
 * multiplicatives de l'échelle du monde, interpolées à chaque raccord.
 */
const SCENE_FRAMING: Record<VisualScene, number> = {
  identity: 1,
  stack: 1.04,
  solutions: 1.04,
  selection: 1,
  galaxy: 1.38,
  ludora: 1.27,
  magnotes: 1.54,
  studies: 1.24,
  contact: 1.06,
};
const SCENE_FRAMING_COMPACT: Record<VisualScene, number> = {
  identity: 1,
  stack: 1.14,
  solutions: 1,
  selection: 1.1,
  galaxy: 1.3,
  ludora: 1.32,
  magnotes: 1.3,
  studies: 1.1,
  contact: 1,
};
/** Hauteur unique de l'objet sur mobile, hors prologue. */
const COMPACT_ANCHOR_Y = 2.5;
const SCENE_ORDER: readonly VisualScene[] = [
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
const STACK_BURST_OFFSETS: ReadonlyArray<
  readonly [number, number, number, number]
> = [
  [0.68, 0.25, 0.22, -0.22],
  [-0.55, 0.45, -0.13, 0.25],
  [-0.1, 0.24, 0.28, -0.38],
  [0.62, -0.46, -0.22, 0.41],
];
const CLOCK_BREAK_OFFSETS: ReadonlyArray<
  readonly [number, number, number, number]
> = [
  [-1.3, 1.12, 0.72, -0.32],
  [1.12, 1.14, 1.14, 0.36],
  [-1.22, -1.1, 0.18, 0.27],
  [1.18, -1.12, -0.48, -0.31],
];
const MAGNOTES_LOOSE_CENTERS: ReadonlyArray<readonly [number, number, number]> =
  [
    [-1.8, 0.7, -0.5],
    [-1.1, -1.15, 0.3],
    [1.85, 0.45, 0.6],
    [-0.4, 1.65, -0.15],
    [1.1, -1.3, 0.1],
    [0.85, 1.55, -0.6],
  ];
const IDENTITY_POINTS: ReadonlyArray<readonly [number, number]> = [
  [-2.25, -1.45],
  [-1.93, -0.48],
  [-1.6, 0.49],
  [-1.27, 1.45],
  [-0.94, 0.49],
  [-0.61, -0.48],
  [-0.28, -1.45],
  [-1.94, -0.35],
  [-1.61, -0.35],
  [-1.28, -0.35],
  [-0.95, -0.35],
  [-0.62, -0.35],
  [2.15, 1.18],
  [1.62, 1.5],
  [1.03, 1.4],
  [0.54, 1.03],
  [0.25, 0.42],
  [0.25, -0.42],
  [0.56, -1.08],
  [1.13, -1.45],
  [1.77, -1.43],
  [2.28, -1.08],
  [2.3, -0.31],
  [1.43, -0.31],
];
const IDENTITY_STROKES: ReadonlyArray<ReadonlyArray<number>> = [
  [0, 1, 2, 3],
  [3, 4, 5, 6],
  [7, 8, 9, 10, 11],
  [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23],
];
// GLTFLoader remplace les espaces et les barres des noms Blender par des tirets bas.
const CLOCK_STROKE_MESHES: Readonly<Record<string, ReadonlyArray<number>>> = {
  Bezel__outer_polished_edge: [0, 3, 6],
  Bezel__cyan_inner_lip: IDENTITY_STROKES[3],
  Dial__circular_minute_track: IDENTITY_STROKES[2],
};
type Point = { x: number; y: number };
type Crossing =
  | 'identity-stack'
  | 'stack-solutions'
  | 'solutions-selection'
  | 'selection-galaxy'
  | 'galaxy-ludora'
  | 'ludora-magnotes'
  | 'magnotes-studies'
  | 'studies-contact'
  | null;
/**
 * Raccords articulés : les pièces se détachent en vue éclatée, voyagent en arc,
 * l'une après l'autre, puis se réassemblent en retard sur leur départ. Les
 * autres raccords gardent la métamorphose directe.
 */
type ArticulatedProfile = {
  /** Hauteur de l'arc de transfert (unités monde). */
  arc: number;
  /** Écartement radial au pic de la vue éclatée. */
  burst: number;
  /** Décalage total entre la première et la dernière pièce (part de progression). */
  stagger: number;
  /** Retard d'arrivée des pièces entrantes sur le départ des sortantes. */
  handoff: number;
  /** Bascule maximale autour des axes X et Z (radians). */
  tumble: number;
};
const ARTICULATED: Partial<
  Record<Exclude<Crossing, null>, ArticulatedProfile>
> = {
  // Les anneaux de l'astrolabe s'ouvrent, se couchent et fournissent le dé et ses tuiles.
  'galaxy-ludora': {
    arc: 0.9,
    burst: 1.15,
    stagger: 0.24,
    handoff: 0.14,
    tumble: Math.PI * 0.85,
  },
  // Le dé s'ouvre comme une charnière : le livre se forme, les tuiles se relèvent en notes.
  'ludora-magnotes': {
    arc: 0.75,
    burst: 0.85,
    stagger: 0.28,
    handoff: 0.12,
    tumble: Math.PI * 0.7,
  },
  // Les quatre blocs se désolidarisent puis se tassent en trois sceaux.
  'solutions-selection': {
    arc: 0.6,
    burst: 0.9,
    stagger: 0.2,
    handoff: 0.12,
    tumble: Math.PI * 0.45,
  },
};
type MorphPair = {
  from: Object3D;
  to: Object3D;
  spin: number;
  moveFrom: boolean;
  /** Échelle finale de la pièce sortante (0,5 par défaut : elle se resserre). */
  end: number;
  /** Échelle de départ de la pièce entrante (0,45 par défaut). */
  begin: number;
};
type HandoffBinding = {
  from: Object3D;
  to: Object3D;
  incoming: boolean;
  fromWorld: Vector3;
  toWorld: Vector3;
  local: Vector3;
  fromRest: { position: Vector3; scale: Vector3; rotation: Euler };
  toRest: { position: Vector3; scale: Vector3; rotation: Euler };
};
type Feature = {
  group: Group;
  materials: Array<
    MeshBasicMaterial | MeshStandardMaterial | LineBasicMaterial
  >;
  opacities: number[];
  partIndices: number[];
};

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const smooth = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

const createFilamentGlowTexture = (): DataTexture => {
  const size = 64;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const radius = Math.hypot(x - 31.5, y - 31.5) / 31.5;
      const falloff = Math.max(0, 1 - radius);
      const offset = (y * size + x) * 4;
      pixels[offset] = 255;
      pixels[offset + 1] = 255;
      pixels[offset + 2] = 255;
      pixels[offset + 3] = Math.round(255 * falloff ** 3);
    }
  }
  const texture = new DataTexture(pixels, size, size, RGBAFormat);
  texture.needsUpdate = true;
  return texture;
};

/** Un seul monde WebGL traverse tout le récit, piloté par VisualDirector. */
export class StoryWorld3D {
  private readonly renderer: WebGLRenderer | null;
  // Le port Windows de WebKit perd la présentation du canvas après réallocation,
  // même si readPixels contient toujours la scène. Safari natif n'est pas ciblé.
  private readonly fixedPresentationSurface =
    /^Win/.test(navigator.platform) &&
    /AppleWebKit\//.test(navigator.userAgent) &&
    !/(?:Chrome|Chromium|Edg|OPR)\//.test(navigator.userAgent);
  private presentationSized = false;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(42, 1, 0.1, 100);
  private readonly world = new Group();
  private readonly explorationRig = new ExplorationRig(this.world);
  private readonly reduced = prefersReducedMotion();
  private readonly legacyMorphEnabled =
    import.meta.env.DEV &&
    location.pathname === '/comparateur' &&
    new URLSearchParams(window.location.search).has('scene-lab');
  private readonly pointer: Point = { x: 0.72, y: 0.42 };
  private readonly targetPointer: Point = { x: 0.72, y: 0.42 };
  private readonly positions = Array.from(
    { length: NODE_COUNT },
    () => new Vector3()
  );
  private readonly origins = Array.from(
    { length: NODE_COUNT },
    () => new Vector3()
  );
  private readonly features = new Map<VisualScene, Feature>();
  private readonly clockBreakPivots: Object3D[] = [];
  private clockBreakMechanism: Object3D | null = null;
  private stackCube: Object3D | null = null;
  private readonly stackCubePivots: Object3D[] = [];
  private readonly stackCubeCore: Object3D[] = [];
  private readonly stackCubeRings: { object: Object3D; base: Euler }[] = [];
  private stackCubeSparks: Points | null = null;
  private readonly selectionSeals: { pivot: Object3D; base: Vector3 }[] = [];
  private readonly handoffPoint = new Vector3();
  private readonly scratchHandoff = new Vector3();
  private readonly galaxyRingSpins: Object3D[] = [];
  private readonly galaxySignature = new GalaxySignature();
  private heroStage: HeroStage | null = null;
  /** Scènes dont la forme vient d'un GLB fini : les anciennes animations par pièce les ignorent. */
  private readonly craftedScenes = new Set<VisualScene>();
  private readonly craftedNodes = new Map<string, Object3D>();
  private readonly executionTickets: Mesh[] = [];
  /** Poses de repos des pièces déplacées par la métamorphose, rétablies à chaque image. */
  private readonly morphRest = new Map<
    Object3D,
    { position: Vector3; scale: Vector3; rotation: Euler }
  >();
  private readonly craftedBase = new Map<string, Vector3>();
  private readonly handoffBindings = new Map<
    CinematicHandoff,
    HandoffBinding[]
  >();
  private readonly handoffFrame: HandoffFrame = {
    out: 0,
    incoming: 0,
    arc: 0,
    spread: 0,
    fold: 0,
  };
  private readonly solutionsMonolithPivots: Object3D[] = [];
  private readonly solutionsMonolithBase: Vector3[] = [];
  private readonly identityStrokeOrigins: Vector3[] = [];
  private readonly medallion = new Group();
  private readonly medallionContent = new Group();
  private readonly clock = new Group();
  private readonly pendantTrim = new Group();
  private readonly lampSwing = new Group();
  /** Mise en scène de la suspension : pose de repos, présence et entrée. */
  private lampRest: Placement = { x: 0, y: 0, z: 0 };
  private lampLiftUnits = 0;
  private lampPresenceScale = 1;
  private introArmed = false;
  private introStart = -1;
  private introCancel = -1;
  private introElapsed = 0;
  private lampIntro: IntroState = { scale: 1, light: 1, swing: 0 };
  private readonly bulbLight = new PointLight(BULB_COLOR, 24, 11, 2);
  private readonly lightShaft = createLightShaft();
  private readonly reflectorBounce = new SpotLight(
    BOUNCE_COLOR,
    19,
    11,
    0.65,
    0.94,
    2
  );
  private readonly filamentGlowTexture = createFilamentGlowTexture();
  private readonly filamentGlowMaterial = new SpriteMaterial({
    map: this.filamentGlowTexture,
    color: '#ffb16d',
    transparent: true,
    opacity: 0.45,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  private readonly filamentGlow = new Sprite(this.filamentGlowMaterial);
  private filamentMaterial: MeshStandardMaterial | null = null;
  private lampReflector: MeshStandardMaterial | null = null;
  private lampReflectorColor: Color | null = null;
  private readonly clockHands: Object3D[] = [];
  private readonly clockMelt = { value: 0 };
  private readonly clockMorph = { value: 0 };
  private readonly clockDirect = { value: 0 };
  private readonly clockMorphMaterials = new Set<MeshStandardMaterial>();
  private readonly clockHousingMaterials = new Set<MeshStandardMaterial>();
  private readonly clockMorphColors = new Map<
    MeshStandardMaterial,
    { start: Color; end: Color }
  >();
  private readonly clockMaterials: MeshStandardMaterial[] = [];
  private readonly pendantMaterials: MeshStandardMaterial[] = [];
  private readonly pendantOpacities = new Map<MeshStandardMaterial, number>();
  private metalReflection: { texture: Texture; dispose(): void } | null = null;
  private readonly pendantFinishes = new Map<
    MeshStandardMaterial,
    { color: Color; metalness: number; roughness: number }
  >();
  private readonly clockFinishes = new Map<
    MeshStandardMaterial,
    { color: Color; metalness: number; roughness: number }
  >();
  private readonly moltenMetalColor = new Color('#92b8cc');
  private readonly lampMaterials: MeshStandardMaterial[] = [];
  private readonly clockOpacities: number[] = [];
  private readonly clockTransparency: boolean[] = [];
  private readonly clockDepthWrite: boolean[] = [];
  private readonly liquidReveals = new Map<
    MeshStandardMaterial,
    { value: number }
  >();
  private clockReady = false;
  private lampReady = false;
  private destroyed = false;
  /** Exploration des fondations : environnement alternatif, absent du candidat FINAL. */
  private foundation: FoundationRig | null = null;
  /** Hero contemporain (PORT-3D-HERO-001) : remplace le médaillon quand `?hero=` est présent. */
  private heroDirector: HeroDirector | JourneyDirector | null = null;
  /** Hero contemporain sans studio visible (mobile, tablette, écrans sous le seuil studio). */
  private heroEditorial = false;
  private readonly foundationFrame: FoundationFrame = {
    time: 0,
    scene: 'identity',
    previous: 'identity',
    crossing: null,
    crossingProgress: 0,
    mix: 1,
    sceneProgress: 0.5,
    accent: new Color(),
    pointerX: 0.72,
    pointerY: 0.42,
    compact: false,
    width: 1,
    height: 1,
    inspecting: false,
    sculpture: false,
    animated: true,
    lite: false,
    swell: 0,
    identity: 1,
  };
  // Le gestionnaire couvre le héros ; les GLB différés rejoignent l'ordonnanceur.
  private readonly loadingManager = new LoadingManager(() =>
    this.queueWarmup()
  );
  private readonly preparation = new PreparationQueue(
    () => performance.now(),
    () => this.checkResourcesReady()
  );
  private readonly preparationTarget = new WebGLRenderTarget(1, 1);
  private readonly requests = new Map<string, PendingAsset>();
  private downloads = 0;
  private readonly resourceAbort = new AbortController();
  private readonly knownRenderables = new Set<Renderable>();
  private readonly allRenderables: Renderable[] = [];
  private preparationMasks: { node: Renderable; visible: boolean }[] = [];
  private readonly preparingScenes = new Map<VisualScene, number>();
  private installingAsset = false;
  private compilingMaterials: Set<Material> | null = null;
  private warmupQueued = false;
  private resourceEpoch = 0;
  private preparationY = window.scrollY;
  private resourcesReady = false;
  private readonly discardedAssets = new WeakSet<GLTF>();
  private readonly onPreparationVisibility = () => {
    this.preparation.resetClock();
    if (!document.hidden) this.advanceDownloads();
  };
  private preparationInputUntil = 0;
  private readonly onPreparationInput = () => {
    this.preparationInputUntil = performance.now() + 180;
  };
  private readonly initializedTextures = new TextureWarmupCache();
  private readonly onContextLost = () => {
    this.programsReady = false;
    this.canvas.style.visibility = 'hidden';
    // Libérer les propriétés invalides termine aussi l'attente compileAsync.
    this.compilingMaterials?.forEach((material) => material.dispose());
    this.compilingMaterials = null;
    this.resourcesReady = false;
    this.resourceEpoch++;
    this.preparation.clear();
    this.warmupQueued = false;
  };
  private readonly onContextRestored = () => {
    this.programsReady = false;
    this.canvas.style.visibility = 'hidden';
    this.initializedTextures.clear();
    this.knownRenderables.clear();
    this.allRenderables.length = 0;
    this.preparationMasks.length = 0;
    this.preparingScenes.clear();
    this.preparation.enqueue({
      key: 'reflection:restore',
      run: () => {
        const renderer = this.renderer;
        if (!renderer || this.destroyed) return;
        const previous = this.metalReflection;
        const reflection = this.createMetalReflection(renderer);
        this.metalReflection = reflection;
        this.scene.traverse((object) => {
          if (!(object instanceof Mesh)) return;
          const list = Array.isArray(object.material)
            ? object.material
            : [object.material];
          for (const material of list) {
            if (
              material instanceof MeshStandardMaterial &&
              material.envMap === previous?.texture
            ) {
              material.envMap = reflection.texture;
              material.needsUpdate = true;
            }
          }
        });
        previous?.dispose();
      },
    });
    this.queueWarmup();
    for (const request of this.requests.values()) {
      if (!request.installed && request.bytes) this.scheduleAsset(request);
    }
  };
  private programsReady = false;

  /** Rendu autorisé ; prévient l'interface (écran d'attente) une seule fois. */
  private markReady(): void {
    const first = !this.programsReady;
    this.programsReady = true;
    if (first) window.dispatchEvent(new Event('world-ready'));
  }
  private safetyTimer = 0;
  private readonly liquidUniforms = {
    flow: { value: 0 },
    melt: { value: 0 },
  };
  private readonly liquidMaterial = new MeshPhysicalMaterial({
    color: '#b4dbe9',
    emissive: '#173b6b',
    emissiveIntensity: 0.4,
    metalness: 0.48,
    roughness: 0.14,
    clearcoat: 1,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private readonly liquid = new Mesh(
    new SphereGeometry(1, 72, 48),
    this.liquidMaterial
  );
  private identityRoughness: DataTexture | null = null;
  private readonly onResize = () => this.resize();
  private readonly onPointerMove = (event: PointerEvent) => {
    this.targetPointer.x = event.clientX / Math.max(innerWidth, 1);
    this.targetPointer.y = event.clientY / Math.max(innerHeight, 1);
  };
  private readonly onPointerLeave = () => {
    this.targetPointer.x = 0.72;
    this.targetPointer.y = 0.42;
  };
  private readonly contactDisclosure =
    document.querySelector<HTMLDetailsElement>('.contact__disclosure');
  private readonly onContactToggle = () => this.render(0);
  private contactOffset = 0;
  private state: VisualState | null = null;
  private activeScene: VisualScene = 'identity';
  private previousScene: VisualScene = 'identity';
  private lastFrame = 0;
  private lastDrawY = -1;
  private paused = false;
  private interactive = false;
  private animated = true;
  private liteMode = false;
  private compact = false;
  private heroTablet = false;
  private desktopFormCenterX = 0;
  private readonly lampLab = { x: 0, y: 0, power: 1 };
  private lastStaticScene: VisualScene | null = null;
  private lastStaticClockPhase: boolean | null = null;
  private lastMagnotesProgress = 0.72;
  /** Gonflement de lumière au cœur d'un raccord (0 au repos, 1 au pivot). */
  private crossingSwell = 0;
  private lastSwellCss = -1;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly studioPixels?: Uint16Array,
    initialScene: VisualScene = 'identity',
    private readonly saveData = false
  ) {
    let renderer: WebGLRenderer | null = null;
    try {
      renderer = new WebGLRenderer({
        canvas,
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      // Le contenu HTML reste complet si WebGL n'est pas disponible.
      canvas.hidden = true;
      // Sans scène, la bande réservée à la 3D (exploration des fondations) n'a plus lieu d'être.
      document.documentElement.removeAttribute('data-fondation');
    }
    this.activeScene = initialScene;
    this.renderer = renderer;
    if (!renderer) {
      return;
    }

    // Lire le journal de compilation est synchrone : chaque nouveau programme gèle alors
    // le fil principal le temps que le GPU compile. En production on s'en passe (les
    // erreurs de shader restent visibles en développement).
    renderer.debug.checkShaderErrors =
      import.meta.env.DEV &&
      !new URLSearchParams(location.search).has('no-shader-log');
    renderer.setClearColor('#000000', 0);
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    this.metalReflection = this.createMetalReflection(renderer);
    this.heroStage = new HeroStage(this.metalReflection.texture);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.onContextRestored
    );
    renderer.domElement.addEventListener(
      'webglcontextlost',
      this.onContextLost,
      true
    );
    canvas.style.visibility = 'hidden';
    this.camera.position.set(0, 0, 15);
    this.camera.lookAt(0, 0, 0);
    // Les calques 1 et 2 isolent la lampe et l'horloge des éclairages généraux.
    this.camera.layers.enable(1);
    this.camera.layers.enable(2);
    // Modelé neutre et contre-jour froid : la lampe garde la chaleur de la scène.
    const ambient = new AmbientLight('#aab8ca', 0.42);
    this.scene.add(ambient);
    this.galaxySignature.attachLighting(this.scene);
    const key = new PointLight('#f0e5d4', 32, 22);
    key.position.set(-4, 4.5, 6);
    key.layers.enable(2);
    this.scene.add(key);
    const rim = new PointLight('#b7d1e8', 19, 18);
    rim.position.set(4, 1, -3);
    this.scene.add(rim);
    const foundationMode = readFoundationMode();
    if (window.__fondation) {
      window.__fondation.stats = () => this.getRenderDiagnostics();
      window.__fondation.floor = () => this.foundation?.groundLevel() ?? null;
    }
    if (foundationMode && foundationMode !== 'final') {
      const heroMode = readHeroMode();
      // Profil décidé avant le premier rendu : le nombre de lumières reste stable ensuite.
      this.heroEditorial =
        heroMode !== null &&
        readHeroComposition() === 'r1' &&
        pickProfile(window.innerWidth) === 'editorial';
      this.foundation = new FoundationRig(
        foundationMode,
        {
          renderer,
          scene: this.scene,
          camera: this.camera,
          world: this.world,
          lamp: this.lampSwing,
          heroStage: this.heroStage?.group ?? null,
          baseLights: { ambient, key, rim },
          envMap: this.metalReflection?.texture ?? null,
        },
        !this.heroEditorial
      );
      if (heroMode) {
        const directorHost = {
          eye: this.camera.position,
          scene: this.scene,
          envMap: this.metalReflection?.texture ?? null,
          accent: this.foundationFrame.accent,
          compact: this.compact,
          editorial: this.heroEditorial,
        };
        // Parcours modulaire : une seule matière pour Hero, Approche et Stack.
        const director = readJourneyMode()
          ? new JourneyDirector(directorHost)
          : new HeroDirector(heroMode, directorHost);
        this.heroDirector = director;
        // Le cube du parcours est la sculpture explorée : ses boîtes de clic rejoignent le cabinet.
        if (director instanceof JourneyDirector) {
          this.explorationRig.installJourneyStack(director.hitMeshes());
          this.explorationRig.installJourneyProducts(director.productMeshes());
          window.dispatchEvent(new Event('object-exploration-ready'));
        }
        this.foundation.setHeroMeasure({
          width: director.width,
          height: director.height,
          maxWidthDesktop: 5.5,
          mobileTarget: 0.68,
          gap: 0.75,
        });
        if (window.__fondation) window.__fondation.hero = director;
      }
    }

    this.scene.add(this.world);
    this.world.add(this.medallion);
    if (this.heroStage) this.medallion.add(this.heroStage.group);
    this.medallion.add(this.medallionContent, this.clock);
    this.clock.add(this.pendantTrim);
    this.world.add(this.liquid);
    this.liquid.visible = false;
    this.liquid.castShadow = true;
    this.liquid.receiveShadow = true;
    this.liquidMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.uFlow = this.liquidUniforms.flow;
      shader.uniforms.uMelt = this.liquidUniforms.melt;
      shader.vertexShader = shader.vertexShader.replace(
        'void main() {',
        'uniform float uFlow;\nuniform float uMelt;\nvoid main() {'
      );
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `vec3 transformed = vec3(position);
         float ripple = sin(position.y * 8.0 + position.x * 3.0 + uFlow * 4.0)
           * cos(position.x * 6.0 + position.z * 4.0 - uFlow * 2.7);
         float fold = sin(atan(position.y, position.x) * 5.0 + uFlow * 2.0);
         transformed += normal * (ripple * 0.13 + fold * 0.075) * uMelt;
         transformed.x += sin(position.y * 3.0 + uFlow * 2.2) * 0.14 * uMelt;`
      );
    };
    if (SOLUTIONS_MODULAR && this.heroDirector instanceof JourneyDirector) {
      // Les onze pièces du parcours sont procédurales. Aucun GLB ne déclenche ici le gestionnaire de chargement.
      // Le studio utilise une ombre de contact. Les pièces actives ne projettent pas de carte dynamique.
      renderer.shadowMap.enabled = false;
      this.queueWarmup();
    } else {
      this.buildFeatures();
      if (!SOLUTIONS_MODULAR) this.loadClockBreakup();
      if (!SOLUTIONS_MODULAR) this.loadStackCube();
      // Solutions modulaire : la forme est faite des cubes du parcours, le monolithe n'est plus chargé.
      if (!SOLUTIONS_MODULAR) this.loadSolutionsMonolith();
      this.loadSelectionSeals();
      if (!SOLUTIONS_MODULAR) this.loadGalaxyAstrolabe();
      this.loadLudoraDice();
      this.loadMagnotesGrimoire();
      this.loadStudiesArtifacts();
      this.loadContactLetter();
      this.advanceDownloads();
    }
    // Filet de sécurité : le rendu reprend quoi qu'il arrive après 8 s.
    this.safetyTimer = window.setTimeout(() => {
      if (!this.programsReady) this.queueWarmup();
    }, 8000);
    window.addEventListener('resize', this.onResize, { passive: true });
    window.addEventListener('pointerdown', this.onPreparationInput, {
      passive: true,
    });
    window.addEventListener('keydown', this.onPreparationInput, {
      passive: true,
    });
    document.addEventListener('visibilitychange', this.onPreparationVisibility);
    this.contactDisclosure?.addEventListener('toggle', this.onContactToggle);
    if (!this.reduced) this.setInteractive(true);
    this.resize();
    this.render(0);
  }

  getPointer(): Point {
    return this.pointer;
  }

  /** Vrai quand la Stack explorable est la sculpture du parcours, indépendante de l'ancienne scène. */
  stackInJourney(): boolean {
    return this.explorationRig.journeyReady();
  }

  canExplore(kind: ExplorationKind): boolean {
    // Le préchauffage et les modèles des autres scènes ne concernent pas la sculpture du parcours.
    const own = kind === 'stack' && this.explorationRig.journeyReady();
    return (
      !!this.renderer &&
      !this.renderer.getContext().isContextLost() &&
      this.programsReady &&
      !this.paused &&
      (own || (!this.installingAsset && !this.preparingScenes.has(kind))) &&
      this.explorationRig.ready(kind)
    );
  }

  pickExploration(x: number, y: number): number | null {
    return this.pickExplorationDetail(x, y)?.part ?? null;
  }

  pickExplorationDetail(
    x: number,
    y: number
  ): { part: number; component: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    if (
      this.heroDirector instanceof JourneyDirector &&
      (this.state?.exploration?.kind === 'stack' ||
        this.state?.exploration?.kind === 'galaxy')
    ) {
      const hit = this.heroDirector.pickDuo(
        ((x - rect.left) * 2) / rect.width - 1,
        1 - ((y - rect.top) * 2) / rect.height,
        this.camera
      );
      if (hit !== undefined) return hit;
    }
    return this.explorationRig.pickDetail(
      x - rect.left,
      y - rect.top,
      rect.width,
      rect.height,
      this.camera
    );
  }

  setVisualState(state: VisualState): void {
    if (state.scene !== this.activeScene) {
      this.positions.forEach((position, index) =>
        this.origins[index].copy(position)
      );
      this.previousScene = this.activeScene;
      this.activeScene = state.scene;
      if (this.programsReady) this.prepareJourneyAhead();
      const director = this.heroDirector;
      if (
        state.scene === 'studies' &&
        director instanceof JourneyDirector &&
        document.getElementById('siteguardian')
      ) {
        this.preparation.enqueue({
          key: 'studies:optique',
          scene: 'studies',
          run: () => {
            if (this.activeScene === 'studies') director.prepareGuardian();
          },
        });
      }
      this.advanceDownloads();
    }
    this.state = state;
    // L'état est mutable : mémoriser la phase, pas la référence partagée.
    const clockPhase =
      state.scene === 'identity' && state.openingVariant === 'medallion'
        ? state.clockAgProgress >= 0.5
        : null;
    if (
      (this.reduced || !this.animated) &&
      (this.lastStaticScene !== state.scene ||
        this.lastStaticClockPhase !== clockPhase)
    ) {
      this.lastStaticScene = state.scene;
      this.lastStaticClockPhase = clockPhase;
      this.render(0);
    }
  }

  setScene(_scene: VisualScene, _accent: string): void {
    // La scène et l'accent sont lus ensemble depuis l'état visuel partagé.
  }

  setLabLamp(settings: { x: number; y: number; power: number }): void {
    this.lampLab.x = settings.x;
    this.lampLab.y = settings.y;
    this.lampLab.power = settings.power;
    this.resize();
  }

  getRenderDiagnostics(): {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    pixelRatio: number;
  } | null {
    if (!this.renderer) return null;
    const info = this.renderer.info;
    return {
      calls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      pixelRatio: this.renderer.getPixelRatio(),
    };
  }

  setPaused(paused: boolean): void {
    this.preparation.resetClock();
    if (paused) this.explorationRig.reset();
    this.paused = paused;
    this.canvas.toggleAttribute('data-paused', paused);
    this.canvas.style.visibility =
      paused || !this.programsReady ? 'hidden' : '';
    if (!paused) {
      this.advanceDownloads();
      this.lastFrame = 0;
      this.render(0);
    }
  }

  setAnimated(on: boolean): void {
    this.animated = on;
    this.lastStaticScene = null;
    this.lastFrame = 0;
    this.render(0);
  }

  setLiteMode(on: boolean): void {
    this.liteMode = on;
    this.resize();
  }

  setInteractive(on: boolean): void {
    if (this.reduced || on === this.interactive) return;
    this.interactive = on;
    if (on) {
      window.addEventListener('pointermove', this.onPointerMove, {
        passive: true,
      });
      document.documentElement.addEventListener(
        'pointerleave',
        this.onPointerLeave,
        { passive: true }
      );
    } else {
      window.removeEventListener('pointermove', this.onPointerMove);
      document.documentElement.removeEventListener(
        'pointerleave',
        this.onPointerLeave
      );
      this.onPointerLeave();
    }
  }

  render(time: number): void {
    if (
      !this.renderer ||
      this.paused ||
      this.installingAsset ||
      document.hidden
    )
      return;
    if (time && (this.programsReady || this.warmupQueued)) {
      const y = window.scrollY;
      const interacting =
        Math.abs(y - this.preparationY) > 1 ||
        time < this.preparationInputUntil ||
        Boolean(this.state?.exploration?.kind);
      this.preparationY = y;
      this.preparation.tick(
        time,
        this.state?.scene ?? 'identity',
        interacting,
        this.renderer.getContext().isContextLost() ||
          Boolean(this.state?.exploration?.kind)
      );
    }
    const state = this.state;
    const scene = state?.scene ?? 'identity';
    const medallionOpening = state?.openingVariant === 'medallion';
    const directOpening =
      state?.openingVariant === 'direct' &&
      (scene === 'identity' || scene === 'stack') &&
      !this.reduced;
    const openingProgress = smooth(state?.openingProgress ?? 0);
    const clockVisible = medallionOpening
      ? scene === 'identity' && (state?.clockAgProgress ?? 0) >= 0.5
      : directOpening
        ? openingProgress < 0.88
        : scene === 'identity' && (state?.clockAgProgress ?? 0) < 0.92;
    const interval =
      this.reduced || !this.animated
        ? 1000
        : state?.exploration?.kind
          ? 1000 / (this.liteMode ? 30 : 60)
          : this.liteMode
            ? 50
            : clockVisible
              ? 0
              : 1000 / 45;
    // Deux sculptures peuvent partager la même section, notamment les deux études.
    // Réagir au défilement natif sur le ticker, même entre deux battements de l'horloge.
    const moved =
      (this.reduced || !this.animated) && this.lastDrawY !== window.scrollY;
    if (time !== 0 && !moved && time - this.lastFrame < interval) return;
    this.lastDrawY = window.scrollY;
    this.lastFrame = time || performance.now();
    this.explorationRig.restore();
    this.restoreMorph();
    const clockAgProgress = smooth(state?.clockAgProgress ?? 0);
    const identityStackProgress = clamp01(state?.identityStackProgress ?? 0);
    const stackSolutionsProgress = clamp01(state?.stackSolutionsProgress ?? 0);
    const solutionsSelectionProgress = clamp01(
      state?.solutionsSelectionProgress ?? 0
    );
    const selectionGalaxyProgress = clamp01(
      state?.selectionGalaxyProgress ?? 0
    );
    const galaxyLudoraProgress = clamp01(state?.galaxyLudoraProgress ?? 0);
    const ludoraMagnotesProgress = clamp01(state?.ludoraMagnotesProgress ?? 0);
    const magnotesStudiesProgress = clamp01(
      state?.magnotesStudiesProgress ?? 0
    );
    const studiesContactProgress = clamp01(state?.studiesContactProgress ?? 0);
    const galaxyCrossing =
      !this.reduced &&
      this.animated &&
      ((scene === 'galaxy' && galaxyLudoraProgress > 0.001) ||
        (scene === 'ludora' && galaxyLudoraProgress < 0.999));
    const cardCrossing =
      !this.reduced &&
      this.animated &&
      ((scene === 'ludora' && ludoraMagnotesProgress > 0.001) ||
        (scene === 'magnotes' && ludoraMagnotesProgress < 0.999));
    const identityCrossing =
      !this.reduced &&
      this.animated &&
      ((scene === 'identity' && identityStackProgress > 0.001) ||
        (scene === 'stack' && identityStackProgress < 0.999));
    const stackCrossing =
      !this.reduced &&
      this.animated &&
      ((scene === 'stack' && stackSolutionsProgress > 0.001) ||
        (scene === 'solutions' && stackSolutionsProgress < 0.999));
    const solutionsCrossing =
      !this.reduced &&
      this.animated &&
      ((scene === 'solutions' && solutionsSelectionProgress > 0.001) ||
        (scene === 'selection' && solutionsSelectionProgress < 0.999));
    const selectionCrossing =
      !this.reduced &&
      this.animated &&
      ((scene === 'selection' && selectionGalaxyProgress > 0.001) ||
        (scene === 'galaxy' && selectionGalaxyProgress < 0.999));
    const studiesCrossing =
      !this.reduced &&
      this.animated &&
      ((scene === 'magnotes' && magnotesStudiesProgress > 0.001) ||
        (scene === 'studies' && magnotesStudiesProgress < 0.999));
    const contactCrossing =
      !this.reduced &&
      this.animated &&
      ((scene === 'studies' && studiesContactProgress > 0.001) ||
        (scene === 'contact' && studiesContactProgress < 0.999));
    // Le cabinet prend volontairement la pose du chapitre, même au bord d'un raccord.
    // La progression narrative reste intacte et reprend dès la sortie.
    const inspecting = this.state?.exploration?.kind === scene;
    const crossing: Crossing = inspecting
      ? null
      : identityCrossing
        ? 'identity-stack'
        : stackCrossing
          ? 'stack-solutions'
          : solutionsCrossing
            ? 'solutions-selection'
            : selectionCrossing
              ? 'selection-galaxy'
              : galaxyCrossing
                ? 'galaxy-ludora'
                : cardCrossing
                  ? 'ludora-magnotes'
                  : studiesCrossing
                    ? 'magnotes-studies'
                    : contactCrossing
                      ? 'studies-contact'
                      : null;
    const crossingProgress =
      crossing === 'identity-stack'
        ? identityStackProgress
        : crossing === 'stack-solutions'
          ? stackSolutionsProgress
          : crossing === 'solutions-selection'
            ? solutionsSelectionProgress
            : crossing === 'selection-galaxy'
              ? selectionGalaxyProgress
              : crossing === 'galaxy-ludora'
                ? galaxyLudoraProgress
                : crossing === 'ludora-magnotes'
                  ? ludoraMagnotesProgress
                  : crossing === 'magnotes-studies'
                    ? magnotesStudiesProgress
                    : studiesContactProgress;
    const stackBurst =
      crossing === 'identity-stack'
        ? smooth((identityStackProgress - 0.58) / 0.38)
        : crossing === 'stack-solutions'
          ? 1 - smooth((stackSolutionsProgress - 0.05) / 0.42)
          : scene === 'stack'
            ? 1
            : 0;
    // Le boîtier de l'horloge ne revient pas après l'éclatement.
    const pastStack =
      crossing === 'stack-solutions' ||
      SCENE_ORDER.indexOf(scene) > SCENE_ORDER.indexOf('stack');
    const shellBurst = pastStack ? 1 : stackBurst;
    const crossingSettled =
      (scene === 'identity' &&
        this.previousScene === 'stack' &&
        identityStackProgress <= 0.001) ||
      (scene === 'stack' &&
        this.previousScene === 'identity' &&
        identityStackProgress >= 0.999) ||
      (scene === 'stack' &&
        this.previousScene === 'solutions' &&
        stackSolutionsProgress <= 0.001) ||
      (scene === 'solutions' &&
        this.previousScene === 'stack' &&
        stackSolutionsProgress >= 0.999) ||
      (scene === 'solutions' &&
        this.previousScene === 'selection' &&
        solutionsSelectionProgress <= 0.001) ||
      (scene === 'selection' &&
        this.previousScene === 'solutions' &&
        solutionsSelectionProgress >= 0.999) ||
      (scene === 'selection' &&
        this.previousScene === 'galaxy' &&
        selectionGalaxyProgress <= 0.001) ||
      (scene === 'galaxy' &&
        this.previousScene === 'selection' &&
        selectionGalaxyProgress >= 0.999) ||
      (scene === 'galaxy' &&
        this.previousScene === 'ludora' &&
        galaxyLudoraProgress <= 0.001) ||
      (scene === 'ludora' &&
        this.previousScene === 'galaxy' &&
        galaxyLudoraProgress >= 0.999) ||
      (scene === 'ludora' &&
        this.previousScene === 'magnotes' &&
        ludoraMagnotesProgress <= 0.001) ||
      (scene === 'magnotes' &&
        this.previousScene === 'ludora' &&
        ludoraMagnotesProgress >= 0.999) ||
      (scene === 'magnotes' &&
        this.previousScene === 'studies' &&
        magnotesStudiesProgress <= 0.001) ||
      (scene === 'studies' &&
        this.previousScene === 'magnotes' &&
        magnotesStudiesProgress >= 0.999) ||
      (scene === 'studies' &&
        this.previousScene === 'contact' &&
        studiesContactProgress <= 0.001) ||
      (scene === 'contact' &&
        this.previousScene === 'studies' &&
        studiesContactProgress >= 0.999);
    const mix =
      this.reduced || !this.animated || crossingSettled
        ? 1
        : smooth(state?.transition ?? 1);
    const motionTime = this.reduced || !this.animated ? 0 : time * 0.001;
    const sceneProgress = this.reduced ? 0.72 : (state?.sceneProgress ?? 0.5);
    const accent = new Color(state?.accent ?? '#6ea8ff');

    const pointerEase = this.reduced ? 1 : 0.08;
    this.pointer.x += (this.targetPointer.x - this.pointer.x) * pointerEase;
    this.pointer.y += (this.targetPointer.y - this.pointer.y) * pointerEase;
    const galaxyPresence =
      crossing === 'selection-galaxy'
        ? smooth(crossingProgress)
        : crossing === 'galaxy-ludora'
          ? 1 - smooth(crossingProgress)
          : scene === 'galaxy'
            ? mix
            : this.previousScene === 'galaxy'
              ? 1 - mix
              : 0;
    const identityPresence = directOpening
      ? 1 - smooth((openingProgress - 0.58) / 0.36)
      : crossing === 'identity-stack'
        ? 1 - smooth(crossingProgress)
        : scene === 'identity'
          ? mix
          : this.previousScene === 'identity'
            ? 1 - mix
            : 0;
    const heroPresence = medallionOpening
      ? identityPresence * (1 - smooth((clockAgProgress - 0.03) / 0.22))
      : 0;
    this.stageLamp(time, identityPresence);
    this.heroStage?.update(heroPresence, motionTime, this.pointer.x);
    this.world.rotation.y =
      (this.pointer.x - 0.5) * 0.11 +
      galaxyPresence * 0.3 +
      identityPresence * 0.2;
    this.world.rotation.x =
      (this.pointer.y - 0.5) * -0.075 -
      galaxyPresence * 0.16 -
      identityPresence * 0.08;
    const contactPresence =
      scene === 'contact'
        ? mix
        : this.previousScene === 'contact'
          ? 1 - mix
          : 0;
    const presenceScale = this.compact || this.heroTablet ? 0.68 : 1.52;
    const defaultScale = this.compact ? 0.62 : Math.min(1.1, innerWidth / 1200);
    this.world.scale.setScalar(
      medallionOpening
        ? presenceScale *
            (1 + (this.compact || this.heroTablet ? 0 : 0.14) * heroPresence)
        : defaultScale +
            (presenceScale - defaultScale) * identityPresence +
            galaxyPresence * (this.compact ? 0.1 : 0.13) +
            contactPresence * (this.compact ? 0.18 : 0.1) +
            (scene === 'stack' || scene === 'solutions' || scene === 'selection'
              ? this.compact
                ? scene === 'selection'
                  ? 0.02
                  : 0.1
                : 0.13
              : 0)
    );
    if (directOpening && this.compact) {
      const gather = Math.sin(
        Math.PI * smooth((openingProgress - 0.45) / 0.55)
      );
      this.world.scale.multiplyScalar(1 - 0.25 * gather);
    }
    // Cadrage narratif : chaque chapitre pèse selon son récit ; au cœur d'un
    // raccord la pièce se recueille (elle recule) pendant que la lampe gonfle,
    // le temps que l'assemblage change de forme dans la pénombre.
    const framingTable = this.compact ? SCENE_FRAMING_COMPACT : SCENE_FRAMING;
    const [fromScene, toScene] = (crossing ?? '').split('-') as [
      VisualScene,
      VisualScene,
    ];
    const framing =
      crossing === null || !framingTable[fromScene]
        ? framingTable[scene]
        : framingTable[fromScene] +
          (framingTable[toScene] - framingTable[fromScene]) *
            smooth(crossingProgress);
    const swell =
      crossing === null || crossing === 'identity-stack'
        ? 0
        : Math.sin(Math.PI * smooth(crossingProgress));
    this.crossingSwell = swell;
    // L'horloge prend de la présence en portrait, puis retrouve l'échelle
    // du raccord à mesure que le cube reçoit ses modules.
    const portraitClockScale =
      this.compact && innerHeight > innerWidth
        ? 1 +
          0.18 *
            identityPresence *
            smooth((clockAgProgress - 0.55) / 0.45) *
            (1 - smooth(identityStackProgress))
        : 1;
    this.world.scale.multiplyScalar(
      (directOpening ? 1 : framing) * (1 - 0.1 * swell) * portraitClockScale
    );
    this.syncSwellCss(swell);
    // Après le prologue, l'objet garde une seule position à l'écran : il ne monte
    // ni ne descend d'un chapitre à l'autre, seul son contenu change.
    if (this.compact) {
      this.world.position.y =
        crossing === 'identity-stack'
          ? 3.3 - 0.8 * smooth(crossingProgress)
          : scene === 'identity'
            ? medallionOpening
              ? 3.3
              : 3.3 - 2.6 * Math.sin(Math.PI * Math.sqrt(clockAgProgress))
            : COMPACT_ANCHOR_Y;
    } else {
      // La lampe reste fixe ; les œuvres prennent des hauteurs et profondeurs propres.
      const heights: Partial<Record<VisualScene, number>> = {
        galaxy: 0.45,
        ludora: 0.12,
        magnotes: 0.48,
        studies: 0.15,
      };
      const fromHeight = heights[this.previousScene] ?? 0;
      this.world.position.y =
        fromHeight + ((heights[scene] ?? 0) - fromHeight) * mix;
    }
    // Sur bureau, Ludora ouvre le contrechamp sans déplacer la lampe.
    if (!this.compact && !this.heroTablet) {
      const leftPresence =
        scene === 'ludora'
          ? mix
          : this.previousScene === 'ludora'
            ? 1 - mix
            : 0;
      const leftX =
        ((-11.516 * this.canvas.clientWidth) / this.canvas.clientHeight) * 0.17;
      this.world.position.x =
        this.desktopFormCenterX * (1 - leftPresence) + leftX * leftPresence;
    }
    this.world.position.y -=
      0.8 * (this.compact || this.heroTablet ? identityPresence : 1);
    if (this.compact) {
      const targetOffset = Number(
        scene === 'contact' && Boolean(this.contactDisclosure?.open)
      );
      this.contactOffset =
        this.reduced || !this.animated
          ? targetOffset
          : this.contactOffset + (targetOffset - this.contactOffset) * 0.12;
      const short = this.canvas.clientHeight <= 520;
      this.world.position.x = this.contactOffset * (short ? 0.4 : 1.34);
      this.world.position.y -= this.contactOffset * (short ? 0.55 : 0.68);
    }
    if (this.heroTablet) {
      const heroY = medallionOpening
        ? 3.3
        : 3.3 - 2.6 * Math.sin(Math.PI * Math.sqrt(clockAgProgress));
      this.world.position.y +=
        (heroY - this.world.position.y) * identityPresence;
      this.world.position.x = this.desktopFormCenterX * (1 - identityPresence);
    }
    if (directOpening && this.compact) {
      const gather = Math.sin(
        Math.PI * smooth((openingProgress - 0.45) / 0.55)
      );
      this.world.position.y =
        3.3 - 0.8 * smooth((openingProgress - 0.58) / 0.36) + 0.38 * gather;
    }

    // Sur mobile, un espace de lecture fixe réserve le haut aux objets vivants.
    // La caméra et le canvas restent uniques ; seul le cadrage du monde change.
    if (this.compact && state?.sculpture?.scene === scene) {
      this.world.position.set(
        0,
        11.516 *
          (0.5 -
            ((64 + Math.min(300, Math.max(220, innerHeight * 0.32))) / 2 + 18) /
              this.canvas.clientHeight),
        0
      );
      this.world.scale.setScalar(
        state.sculpture.scene === 'galaxy'
          ? 0.54
          : state.sculpture.scene === 'studies'
            ? 1.08
            : 0.88
      );
    }
    // Seul le plateau provisoire de Ludora lit ces positions. Une fois son
    // GLB installé, ses pièces articulées possèdent leurs propres pivots.
    const prototypeNodes = this.craftedScenes.has('ludora') ? 0 : NODE_COUNT;
    for (let index = 0; index < prototypeNodes; index += 1) {
      if (crossing === 'identity-stack') {
        const letter = this.pointFor('identity', index, 0, motionTime);
        const rail = this.pointFor('stack', index, 0.5, motionTime);
        const unfold = smooth((crossingProgress - 0.16) / 0.74);
        this.positions[index].copy(
          this.flowPoint(letter, rail, unfold, index, 0.48)
        );
      } else if (crossing === 'stack-solutions') {
        const lane = Math.floor(index / 7);
        const flow = smooth((crossingProgress - 0.05 - lane * 0.045) / 0.8);
        this.positions[index].copy(
          this.flowPoint(
            this.pointFor('stack', index, 0.6, motionTime),
            this.pointFor('solutions', index, 0.3, motionTime),
            flow,
            index,
            0.36
          )
        );
      } else if (crossing === 'solutions-selection') {
        const lane = Math.floor(index / 7);
        const flow = smooth((crossingProgress - 0.06 - lane * 0.04) / 0.78);
        this.positions[index].copy(
          this.flowPoint(
            this.pointFor('solutions', index, 0.6, motionTime),
            this.pointFor('selection', index, 0.25, motionTime),
            flow,
            index,
            0.48
          )
        );
      } else if (crossing === 'selection-galaxy') {
        const choice = this.pointFor('selection', index, 0.5, motionTime);
        const aperture = this.aperturePoint(index);
        const orbit = this.pointFor('galaxy', index, 0.15, motionTime);
        const gather = smooth(crossingProgress * 2);
        const unfold = smooth((crossingProgress - 0.5) * 2);
        this.positions[index]
          .copy(this.flowPoint(choice, aperture, gather, index, 0.22))
          .lerp(this.flowPoint(aperture, orbit, unfold, index, 0.25), unfold);
      } else if (crossing === 'galaxy-ludora') {
        const orbit = this.pointFor('galaxy', index, 0.72, motionTime);
        const grid = this.pointFor('ludora', index, 0.24, motionTime);
        const row = Math.floor(index / 6);
        const fold = smooth((crossingProgress - 0.06 - row * 0.065) / 0.745);
        this.positions[index].copy(
          this.flowPoint(orbit, grid, fold, index, 0.32)
        );
      } else if (crossing === 'ludora-magnotes') {
        const grid = this.pointFor('ludora', index, 0.85, motionTime);
        const note = this.pointFor(
          'magnotes',
          index,
          scene === 'magnotes' ? sceneProgress : 0,
          motionTime
        );
        const card = Math.floor(index / 4);
        const detach = smooth((crossingProgress - 0.08 - card * 0.075) / 0.5);
        this.positions[index].copy(
          this.flowPoint(grid, note, detach, index, 0.5)
        );
      } else if (crossing === 'magnotes-studies') {
        const card = Math.floor(index / 4);
        const flow = smooth((crossingProgress - 0.04 - card * 0.035) / 0.76);
        this.positions[index].copy(
          this.flowPoint(
            this.pointFor('magnotes', index, 1, motionTime),
            this.pointFor('studies', index, 0.5, motionTime),
            flow,
            index,
            0.42
          )
        );
      } else if (crossing === 'studies-contact') {
        const branch = Math.floor(index / 12);
        const flow = smooth((crossingProgress - 0.06 - branch * 0.06) / 0.8);
        this.positions[index].copy(
          this.flowPoint(
            this.pointFor('studies', index, 0.6, motionTime),
            this.pointFor('contact', index, 0.5, motionTime),
            flow,
            index,
            0.5
          )
        );
      } else if (scene === 'identity') {
        const clockPoint = this.clockPoint(index);
        const letterPoint = this.pointFor('identity', index, 0, motionTime);
        this.positions[index].copy(
          this.flowPoint(clockPoint, letterPoint, clockAgProgress, index, 0.38)
        );
      } else {
        const target = this.pointFor(scene, index, sceneProgress, motionTime);
        this.positions[index].copy(
          this.flowPoint(this.origins[index], target, mix, index, 0.28)
        );
      }
    }
    this.updateFeatures(
      scene,
      mix,
      sceneProgress,
      motionTime,
      crossing,
      crossingProgress,
      clockAgProgress,
      directOpening ? openingProgress : null
    );
    this.updateClock(
      scene,
      crossing,
      clockAgProgress,
      directOpening ? openingProgress : null,
      medallionOpening,
      medallionOpening && crossing === 'identity-stack'
        ? 1 - smooth((identityStackProgress - 0.5) / 0.23)
        : 1 - shellBurst,
      galaxyPresence,
      heroPresence,
      contactPresence
    );
    if (directOpening || medallionOpening) {
      this.liquid.visible = false;
    } else {
      this.updateLiquid(
        scene,
        crossing,
        crossingProgress,
        clockAgProgress,
        accent
      );
    }
    if (medallionOpening) {
      const contentScale = 0.45 + stackBurst * (this.compact ? 0.62 : 0.45);
      this.medallionContent.scale.set(
        contentScale,
        contentScale,
        0.2 + stackBurst * 0.55
      );
      this.medallionContent.position.z = 0.45;
    } else {
      this.medallionContent.scale.setScalar(1);
      this.medallionContent.position.z = 0;
    }
    const monogram = this.features.get('identity')?.group;
    if (monogram) {
      const fold =
        medallionOpening && crossing === 'identity-stack'
          ? smooth((identityStackProgress - 0.36) / 0.15)
          : 0;
      monogram.scale.setScalar(medallionOpening ? 0.72 : 0.8);
      monogram.position.z = medallionOpening ? -0.9 : 0;
      monogram.rotation.y = fold * 0.38;
      monogram.children.forEach((piece, index) => {
        const origin = this.identityStrokeOrigins[index];
        if (!origin) return;
        const [x, y, z] = STACK_BURST_OFFSETS[Math.floor(index / 2)];
        const scatter = medallionOpening
          ? 0
          : smooth((stackBurst - 0.06) / 0.68);
        piece.position.set(
          origin.x + x * scatter,
          origin.y + y * scatter,
          origin.z + z * scatter
        );
        piece.rotation.z = scatter * (index < 4 ? -0.32 : 0.38);
        if (index % 2 === 0)
          piece.visible = !(
            crossing === 'identity-stack' && crossingProgress > 0.5
          );
      });
    }
    // L'horloge devient le cube à l'éclatement ; le cube se referme vers Solutions.
    const cubeChange =
      crossing === 'identity-stack'
        ? smooth((stackBurst - 0.5) / 0.4)
        : crossing === 'stack-solutions' || scene === 'stack'
          ? 1
          : 0;
    const cubePresence =
      crossing === 'stack-solutions'
        ? 1 - smooth((stackSolutionsProgress - 0.5) / 0.2)
        : crossing === 'identity-stack' || scene === 'stack'
          ? 1
          : 0;
    this.updateStackAssembly(
      pastStack ? 1 : stackBurst,
      cubeChange,
      cubePresence,
      motionTime
    );
    this.applyMorph(crossing, crossingProgress);
    // Ne pas montrer les prototypes procéduraux en attendant les objets finis.
    for (const [chapter, feature] of this.features) {
      const waiting =
        chapter === 'stack'
          ? this.clockBreakPivots.length === 0
          : chapter === 'solutions'
            ? this.solutionsMonolithPivots.length === 0
            : chapter !== 'identity' && !this.craftedScenes.has(chapter);
      if (waiting) feature.group.visible = false;
    }
    if (!medallionOpening && !this.reduced && this.animated) {
      const floating = 1 - identityPresence;
      this.world.position.y += Math.sin(motionTime * 0.82) * 0.075 * floating;
      this.world.rotation.z = Math.sin(motionTime * 0.48) * 0.012 * floating;
    } else {
      this.world.rotation.z = 0;
    }
    // Le trois-quarts du pendentif dévoile sa tranche ; il s'efface vers l'horloge.
    if (medallionOpening) {
      const turn = (progress: number) => {
        const t = clamp01(progress);
        const acceleration = Math.exp(6) - 1;
        return t < 0.5
          ? 0.5 * ((Math.exp(12 * t) - 1) / acceleration)
          : 1 - 0.5 * ((Math.exp(12 * (1 - t)) - 1) / acceleration);
      };
      // Seul le prologue pivote : après l'éclatement, chaque frontière a son propre geste.
      const spins = [clockAgProgress, identityStackProgress].reduce(
        (sum, progress) => sum + turn(progress),
        0
      );
      this.medallion.quaternion.copy(this.world.quaternion).invert();
      this.medallion.rotateY(-0.16 * heroPresence);
      this.medallion.rotateX(0.06 * heroPresence);
      if (!this.reduced && this.animated)
        this.medallion.rotateY(spins * TAU * 5);
      this.clock.quaternion.identity();
    } else {
      this.medallion.quaternion.identity();
      if (this.clock.visible)
        this.clock.quaternion.copy(this.world.quaternion).invert();
    }
    // Tant que les shaders ne sont pas prêts, on ne dessine pas : la première utilisation
    // d'un programme non compilé bloque la page jusqu'à la fin de la compilation.
    if (!this.programsReady) return;
    if (inspecting)
      this.medallion.quaternion.copy(this.world.quaternion).invert();
    const modularInspection =
      this.explorationRig.journeyReady() && scene !== 'contact';
    if (modularInspection)
      this.explorationRig.apply(
        state?.exploration,
        scene,
        this.canvas.clientWidth,
        this.canvas.clientHeight,
        time,
        this.reduced || !this.animated
      );
    if (this.foundation) {
      const frame = this.foundationFrame;
      frame.time = time;
      frame.scene = scene;
      frame.previous = this.previousScene;
      frame.crossing = crossing;
      frame.crossingProgress = crossingProgress;
      frame.mix = mix;
      frame.sceneProgress = sceneProgress;
      frame.accent.copy(accent);
      frame.pointerX = this.pointer.x;
      frame.pointerY = this.pointer.y;
      frame.compact = this.compact;
      frame.width = this.canvas.clientWidth;
      frame.height = this.canvas.clientHeight;
      frame.inspecting = inspecting;
      frame.sculpture = Boolean(state?.sculpture?.scene === scene);
      frame.animated = !this.reduced && this.animated;
      frame.lite = this.liteMode;
      frame.swell = swell;
      frame.identity = identityPresence;
      const journey =
        SOLUTIONS_MODULAR && this.heroDirector instanceof JourneyDirector
          ? this.heroDirector
          : null;
      if (!journey) this.foundation.apply(frame);
      const journeyExploration = this.explorationRig.journeyState();
      this.heroDirector?.apply(
        {
          time,
          presence: identityPresence,
          pointerX: this.pointer.x,
          pointerY: this.pointer.y,
          animated: frame.animated,
          // Parcours modulaire : le cube de la Stack porte lui-même son exploration.
          inspecting: inspecting && !journeyExploration,
          exploration: journeyExploration,
          compact: this.compact,
          editorial: this.heroEditorial,
          width: frame.width,
          height: frame.height,
          leaving: crossing === 'identity-stack',
          galaxyRadii:
            state?.sculpture?.scene === 'galaxy'
              ? state.sculpture.radii
              : undefined,
          magnotesView:
            state?.sculpture?.scene === 'magnotes'
              ? KNOWLEDGE_VIEWS.indexOf(state.sculpture.view)
              : undefined,
          aigenRun:
            state?.sculpture?.scene === 'studies' &&
            state.sculpture.kind === 'aigen'
              ? state.sculpture.tasks.map((task) => ({
                  state: task.state,
                  progress: task.progress,
                }))
              : undefined,
          magnotesNotes:
            state?.sculpture?.scene === 'magnotes'
              ? state.sculpture.notes
              : undefined,
          siteguardianDiag:
            state?.sculpture?.scene === 'studies' &&
            state.sculpture.kind === 'siteguardian'
              ? {
                  state: state.sculpture.diagnostic.state,
                  history: state.sculpture.diagnostic.history.map(
                    (row) => row.probe
                  ),
                  active: state.sculpture.diagnostic.active !== null,
                }
              : undefined,
        },
        this.world,
        [
          this.clock,
          this.medallionContent,
          this.features.get('identity')?.group,
          // Sans studio, rien du Hero d'origine ne doit rester suspendu au-dessus du monogramme.
          this.lampSwing,
          this.heroStage?.group,
          this.lightShaft.mesh,
          // Parcours modulaire : ni cube, ni éclats d'horloge ne survivent à la Stack d'origine.
          this.stackCube ?? undefined,
          this.features.get('stack')?.group,
          // Sélection modulaire : la composition de cubes remplace les sceaux du GLB.
          SOLUTIONS_MODULAR ? this.features.get('selection')?.group : undefined,
          // Galaxy modulaire (PORT-3D-GALAXY-001) : la composition de cubes remplace l'astrolabe du GLB.
          SOLUTIONS_MODULAR ? this.features.get('galaxy')?.group : undefined,
          // Ludora modulaire (PORT-3D-LUDORA-001) : la salle des règles remplace le dé et le plateau du GLB.
          SOLUTIONS_MODULAR ? this.features.get('ludora')?.group : undefined,
          // MagNotes modulaire (PORT-3D-MAGNOTES-001) : le moteur de projections remplace le grimoire et ses fiches.
          SOLUTIONS_MODULAR ? this.features.get('magnotes')?.group : undefined,
          // Études modulaires (PORT-3D-AIGEN-001, PORT-3D-SITEGUARDIAN-001) : l'atelier de calcul puis le portique de
          // vérification remplacent la lentille et l'œil du GLB des études.
          SOLUTIONS_MODULAR ? this.features.get('studies')?.group : undefined,
          // Contact modulaire (PORT-3D-CONTACT-003) : la lettre faite des cubes du parcours remplace la lettre scellée.
          SOLUTIONS_MODULAR ? this.features.get('contact')?.group : undefined,
        ]
      );
      if (journey)
        this.foundation.apply(
          frame,
          journey.anchor.visible ? journey.studioPose : undefined
        );
    }
    if (!modularInspection)
      this.explorationRig.apply(
        state?.exploration,
        scene,
        this.canvas.clientWidth,
        this.canvas.clientHeight,
        time,
        this.reduced || !this.animated
      );
    for (const entry of this.preparationMasks) {
      entry.visible = entry.node.visible;
      entry.node.visible = false;
    }
    this.galaxySignature.syncLighting();
    try {
      this.renderer.render(this.scene, this.camera);
    } finally {
      for (const entry of this.preparationMasks)
        entry.node.visible = entry.visible;
    }
    if (
      this.explorationRig.publish(
        this.canvas,
        this.camera,
        state?.exploration,
        scene
      )
    ) {
      this.canvas.dataset.explorationRender = JSON.stringify(
        this.getRenderDiagnostics()
      );
    }
    const projection = this.state?.sculpture;
    const diagnostic =
      projection?.scene === scene ? JSON.stringify(projection) : '';
    if (
      this.canvas.dataset.sculpture !== diagnostic ||
      (projection &&
        /null|^\[\]$/.test(this.canvas.dataset.sculpturePose ?? '[]'))
    ) {
      this.canvas.dataset.sculpture = diagnostic;
      const parts = !projection
        ? []
        : projection.scene === 'galaxy'
          ? this.galaxyRingSpins
          : projection.scene === 'ludora'
            ? [
                'DICE__die_pivot',
                'DICE__tile_1_pivot',
                'DICE__tile_4_pivot',
              ].map((name) => this.craftedNodes.get(name))
            : projection.scene === 'studies'
              ? projection.kind === 'aigen'
                ? this.executionTickets
                : ['EYE__eye_pivot', 'EYE__gimbal_spin'].map((name) =>
                    this.craftedNodes.get(name)
                  )
              : ['NOTE__01_pivot', 'NOTE__02_pivot', 'NOTE__03_pivot'].map(
                  (name) => this.craftedNodes.get(name)
                );
      this.canvas.dataset.sculpturePose = JSON.stringify(
        parts.map((part) =>
          part
            ? {
                name: part.name,
                position: part.position.toArray(),
                scale: part.scale.toArray(),
                rotation: [part.rotation.x, part.rotation.y, part.rotation.z],
              }
            : null
        )
      );
    }
  }

  /** Invalider une seule image, même quand le mouvement est réduit. */
  invalidateSculpture(): void {
    this.lastFrame = -Infinity;
  }

  /** Publie le gonflement de lumière aux éléments éditoriaux (rail, repères). */
  private syncSwellCss(swell: number): void {
    const rounded = Math.round(swell * 50) / 50;
    if (rounded === this.lastSwellCss) return;
    this.lastSwellCss = rounded;
    document.documentElement.style.setProperty(
      '--world-swell',
      rounded.toFixed(2)
    );
  }

  resize(): void {
    this.explorationRig.reset();
    if (!this.renderer) return;
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    const compact = width <= 860;
    const heroTablet = width > 860 && width <= 980;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    // La surface WebGL reste bornée sur les grands écrans et les écrans Retina.
    // Sur ce port uniquement, la surface initiale reste stable et bornée à 1 Mpx.
    // Le CSS adapte sa taille ; la caméra et les proxies suivent le viewport réel.
    if (!this.fixedPresentationSurface || !this.presentationSized) {
      const limited = this.liteMode || this.fixedPresentationSurface;
      const pixelBudget = limited ? 1_000_000 : 1_600_000;
      const budgetRatio = Math.sqrt(pixelBudget / (width * height));
      this.renderer.setPixelRatio(
        Math.min(
          devicePixelRatio || 1,
          limited ? 1 : compact ? 2 : 1.5,
          budgetRatio
        )
      );
      this.renderer.setSize(width, height, false);
      this.presentationSized = true;
    }
    const visibleHeight = 2 * 15 * Math.tan((42 * Math.PI) / 360);
    const visibleWidth = visibleHeight * this.camera.aspect;
    this.compact = compact;
    this.heroTablet = heroTablet;
    this.desktopFormCenterX = visibleWidth * 0.22;
    const lampCompact = compact || heroTablet;
    this.bulbLight.intensity = lampCompact ? 19 : 24;
    this.reflectorBounce.intensity = lampCompact ? 15 : 19;
    this.bulbLight.shadow.mapSize.set(
      lampCompact ? 256 : 512,
      lampCompact ? 256 : 512
    );
    // La lampe partage l'axe projeté des formes malgré sa profondeur différente.
    const heroScale = (lampCompact ? 0.68 : 1.52) * 0.94;
    const formCenterX = lampCompact ? 0 : this.desktopFormCenterX;
    const lampDepth = 1.15 * heroScale;
    this.lampSwing.position.set(
      (formCenterX * (this.camera.position.z - lampDepth)) /
        this.camera.position.z +
        this.lampLab.x,
      (lampCompact ? 2.5 : -0.8) +
        (lampCompact ? 3.82 : 4.14) * heroScale +
        this.lampLab.y,
      lampDepth
    );
    this.lampSwing.scale.setScalar(heroScale);
    this.lampRest = this.lampSwing.position.clone();
    const composition = presenceComposition(lampCompact);
    this.lampPresenceScale = composition.scale;
    this.lampLiftUnits =
      composition.liftFraction *
      2 *
      (this.camera.position.z - lampDepth) *
      Math.tan((42 * Math.PI) / 360);
    // Sur mobile la sculpture est proche : le faisceau s'éteint avant le texte.
    this.lightShaft.mesh.scale.set(0.61, lampCompact ? 0.6 : 0.85, 0.61);
    this.world.position.set(
      compact ? 0 : this.desktopFormCenterX,
      compact ? 3.3 : 0,
      0
    );
    this.world.scale.setScalar(compact ? 0.62 : Math.min(1.1, width / 1200));
    if (this.heroDirector) {
      this.heroEditorial =
        readHeroComposition() === 'r1' && pickProfile(width) === 'editorial';
      this.foundation?.setStudio(!this.heroEditorial);
      this.heroDirector.invalidate();
    }
    this.foundation?.resize(height, compact);
    this.render(0);
  }

  destroy(): void {
    this.destroyed = true;
    this.handoffBindings.clear();
    this.heroDirector?.dispose();
    this.foundation?.dispose();
    this.explorationRig.dispose();
    this.initializedTextures.clear();
    window.clearTimeout(this.safetyTimer);
    this.resourceEpoch++;
    this.resourceAbort.abort();
    this.preparation.destroy();
    this.preparationTarget.dispose();
    for (const request of this.requests.values()) {
      if (!request.installed && request.parsed)
        this.discardAsset(request.parsed);
    }
    this.requests.clear();
    this.knownRenderables.clear();
    this.allRenderables.length = 0;
    this.preparationMasks.length = 0;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointerdown', this.onPreparationInput);
    window.removeEventListener('keydown', this.onPreparationInput);
    document.removeEventListener(
      'visibilitychange',
      this.onPreparationVisibility
    );
    this.contactDisclosure?.removeEventListener('toggle', this.onContactToggle);
    this.setInteractive(false);
    this.clock.traverse((object) => {
      if (object instanceof Mesh) object.geometry.dispose();
    });
    this.lampSwing.traverse((object) => {
      if (object instanceof Mesh) object.geometry.dispose();
    });
    this.clockMaterials.forEach((material) => material.dispose());
    this.pendantMaterials.forEach((material) => material.dispose());
    this.lampMaterials.forEach((material) => material.dispose());
    this.filamentGlowTexture.dispose();
    this.filamentGlowMaterial.dispose();
    this.lightShaft.dispose();
    this.liquid.geometry.dispose();
    this.liquidMaterial.dispose();
    this.features.forEach(({ group, materials }) => {
      group.traverse((object) => {
        if (object instanceof Mesh || object instanceof Line) {
          object.geometry.dispose();
        }
      });
      materials.forEach((material) => material.dispose());
    });
    this.renderer?.domElement.removeEventListener(
      'webglcontextrestored',
      this.onContextRestored
    );
    this.renderer?.domElement.removeEventListener(
      'webglcontextlost',
      this.onContextLost,
      true
    );
    this.heroStage?.dispose();
    this.galaxySignature.dispose();
    this.identityRoughness?.dispose();
    this.metalReflection?.dispose();
    this.renderer?.dispose();
  }

  private createMetalReflection(renderer: WebGLRenderer) {
    if (this.studioPixels) {
      const texture = new DataTexture(
        this.studioPixels,
        384,
        512,
        RGBAFormat,
        HalfFloatType
      );
      texture.mapping = CubeUVReflectionMapping;
      texture.colorSpace = LinearSRGBColorSpace;
      texture.minFilter = texture.magFilter = LinearFilter;
      texture.needsUpdate = true;
      return { texture, dispose: () => texture.dispose() };
    }
    // Reflets de studio fixes sur le métal uniquement ; la lampe visible garde son éclairage.
    const room = new Scene();
    room.background = new Color('#060a10');
    const panels = [
      { color: '#fff0d8', position: [-2.5, 3.5, 2.5], size: [1.1, 5.2] },
      { color: '#9ab5d0', position: [3.8, 1.4, 1.5], size: [1.05, 5.6] },
      { color: '#66788b', position: [-3, -2.8, -1.5], size: [3.5, 0.7] },
    ] as const;
    for (const panel of panels) {
      const mesh = new Mesh(
        new PlaneGeometry(...panel.size),
        new MeshBasicMaterial({ color: panel.color, side: DoubleSide })
      );
      mesh.position.set(
        panel.position[0],
        panel.position[1],
        panel.position[2]
      );
      mesh.lookAt(0, 0, 0);
      room.add(mesh);
    }
    const generator = new PMREMGenerator(renderer);
    const reflection = generator.fromScene(room, 0.07, 0.1, 20, {
      size: 128,
    });
    generator.dispose();
    room.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.geometry.dispose();
      if (object.material instanceof MeshBasicMaterial)
        object.material.dispose();
    });
    return reflection;
  }

  private pointFor(
    scene: VisualScene,
    index: number,
    progress: number,
    time: number
  ): Vector3 {
    if (scene === 'identity') {
      const [x, y] = IDENTITY_POINTS[index];
      return this.identityPoint(index, x, y);
    }
    if (scene === 'galaxy') {
      const ring = Math.floor(index / 6);
      const angle = (index % 6) * (TAU / 6) + time * (0.12 + ring * 0.04);
      return this.galaxyPoint(ring, angle);
    }
    if (scene === 'ludora') {
      const column = index % 6;
      const row = Math.floor(index / 6);
      const rise = smooth(progress * 1.7 - index * 0.018);
      return new Vector3(
        (column - 2.5) * 0.78,
        (1.5 - row) * 0.82,
        (((index * 7) % 5) - 2) * 0.16 + (index === 14 ? 0.5 : 0) * rise
      );
    }
    if (scene === 'magnotes') {
      const card = Math.floor(index / 4);
      const corner = index % 4;
      const center = this.magnotesCenter(card, progress);
      const angle = this.magnotesAngle(card, progress);
      const localX = corner % 2 ? 0.45 : -0.45;
      const localY = corner < 2 ? 0.515 : -0.515;
      return new Vector3(
        center.x + localX * Math.cos(angle) - localY * Math.sin(angle),
        center.y + localX * Math.sin(angle) + localY * Math.cos(angle),
        center.z
      );
    }
    if (scene === 'studies') {
      const side = index < 12 ? -1 : 1;
      const local = index % 12;
      const angle = (local / 12) * TAU;
      return new Vector3(
        side * 1.3 + Math.cos(angle) * 0.68,
        Math.sin(angle) * 1.12,
        side * 0.5 + Math.sin(angle * 2) * 0.43
      );
    }
    if (scene === 'contact') {
      const angle = (index / NODE_COUNT) * TAU;
      return new Vector3(
        Math.cos(angle) * 1.28,
        Math.sin(angle) * 1.28,
        Math.sin(angle * 2) * 0.68
      );
    }
    if (scene === 'selection') {
      const group = index < 7 ? 0 : index < 12 ? 1 : 2;
      const local = index - [0, 7, 12][group];
      const count = [7, 5, 12][group];
      const angle = (local / count) * TAU;
      return new Vector3(
        (group - 1) * 1.6 + Math.cos(angle) * 0.52,
        Math.sin(angle) * 0.82,
        group * 0.42 + Math.sin(angle * 2) * 0.25
      );
    }
    const lane = index < 7 ? 0 : index < 12 ? 1 : 2;
    const step = index - [0, 7, 12][lane];
    const count = [7, 5, 12][lane];
    const t = step / (count - 1);
    return new Vector3(
      (lane === 1 ? 0.5 - t : t - 0.5) * 3.71,
      (lane - 1) * 1.03 +
        (scene === 'solutions'
          ? Math.sin(t * 6.16 + lane * 1.35) * 0.34
          : Math.sin(t * 4.2) * 0.2),
      (scene === 'solutions' ? Math.sin(t * 6.58 + lane * 1.3) : lane - 1) * 0.7
    );
  }

  private identityPoint(index: number, x: number, y: number): Vector3 {
    const strokeDepth = index < 7 ? 0.24 : index < 12 ? 0.64 : 0.46;
    return new Vector3(x, y, strokeDepth);
  }

  private clockPoint(index: number): Vector3 {
    const angle = (-index / NODE_COUNT) * TAU;
    return new Vector3(
      Math.sin(angle) * 1.83,
      Math.cos(angle) * 1.83,
      0.47 + Math.sin(angle * 2) * 0.025
    );
  }

  private flowPoint(
    from: Vector3,
    to: Vector3,
    progress: number,
    index: number,
    amplitude: number
  ): Vector3 {
    const phase = smooth(progress);
    const arc = Math.sin(Math.PI * phase) * amplitude;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.max(Math.hypot(dx, dy), 0.001);
    const lane = Math.floor(index / 7);
    const current = Math.sin(index * 0.42 + lane * 0.65);
    return new Vector3(
      from.x + dx * phase - (dy / length) * arc * current,
      from.y + dy * phase + (dx / length) * arc * current,
      from.z + (to.z - from.z) * phase + arc * (0.7 + current * 0.2)
    );
  }

  private galaxyPoint(ring: number, angle: number): Vector3 {
    const radius = 0.65 + ring * 0.47;
    const inclinations = [
      [-0.52, 0.18],
      [0.72, -0.52],
      [-0.84, 0.35],
      [0.57, -0.25],
    ] as const;
    const [tiltX, tiltY] = inclinations[ring];
    const x = Math.cos(angle) * radius * 1.18;
    const y = Math.sin(angle) * radius * 0.92;
    const raisedY = y * Math.cos(tiltX);
    const depth = y * Math.sin(tiltX);
    return new Vector3(
      x * Math.cos(tiltY) + depth * Math.sin(tiltY),
      raisedY,
      depth * Math.cos(tiltY) - x * Math.sin(tiltY)
    );
  }

  private aperturePoint(index: number): Vector3 {
    const t = index / (NODE_COUNT - 1);
    const angle = -Math.PI * 0.7 + TAU * 1.75 * t;
    const radius = 0.42 + 1.6 * t;
    return new Vector3(
      Math.cos(angle) * radius,
      Math.sin(angle) * radius * 0.78,
      0.3 + Math.cos(angle * 0.7) * 0.42
    );
  }

  private magnotesCenter(card: number, progress: number): Vector3 {
    const column = card % 3;
    const row = Math.floor(card / 3);
    const organized = this.magnotesOrder(card, progress);
    const [looseX, looseY, looseZ] = MAGNOTES_LOOSE_CENTERS[card];
    return new Vector3(
      looseX + ((column - 1) * 1.55 - looseX) * organized,
      looseY + ((0.5 - row) * 1.8 - looseY) * organized,
      looseZ * (1 - organized) +
        (column - 1) * 0.16 * organized +
        Math.sin(Math.PI * organized) * 0.62
    );
  }

  private magnotesOrder(card: number, progress: number): number {
    const column = card % 3;
    const row = Math.floor(card / 3);
    const entry = this.compact ? 0.13 : 0.42;
    const duration = 0.32;
    return smooth((progress - entry - column * 0.03 - row * 0.025) / duration);
  }

  private magnotesAngle(card: number, progress: number): number {
    return (
      (card % 2 === 0 ? -1 : 1) *
      (0.15 + (card % 3) * 0.07) *
      (1 - this.magnotesOrder(card, progress))
    );
  }

  private buildFeatures(): void {
    const identity = new Group();
    const identityMaterials: Feature['materials'] = [];
    const textureSize = 256;
    const roughnessData = new Uint8Array(textureSize * textureSize * 4);
    let grain = 173;
    for (let pixel = 0; pixel < textureSize * textureSize; pixel += 1) {
      grain = (grain * 1664525 + 1013904223) >>> 0;
      const x = pixel % textureSize;
      const y = Math.floor(pixel / textureSize);
      const brushed = Math.sin(y * 0.22 + Math.sin(x * 0.045) * 0.55) * 10;
      const mark = x % 71 === 0 && y % 17 < 9 ? -16 : 0;
      const value = Math.max(
        96,
        Math.min(222, 169 + brushed + ((grain >>> 24) - 128) * 0.11 + mark)
      );
      const offset = pixel * 4;
      roughnessData[offset] = value;
      roughnessData[offset + 1] = value;
      roughnessData[offset + 2] = value;
      roughnessData[offset + 3] = 255;
    }
    // Les stries et micro-entailles travaillent la rugosité et le relief.
    this.identityRoughness = new DataTexture(
      roughnessData,
      textureSize,
      textureSize,
      RGBAFormat
    );
    this.identityRoughness.wrapS = RepeatWrapping;
    this.identityRoughness.wrapT = RepeatWrapping;
    this.identityRoughness.repeat.set(1.25, 1.25);
    this.identityRoughness.needsUpdate = true;
    const heroKey = new DirectionalLight('#e5eeff', 1.8);
    heroKey.position.set(-3, 4, 6);
    heroKey.castShadow = true;
    heroKey.shadow.mapSize.set(512, 512);
    heroKey.shadow.camera.left = -4;
    heroKey.shadow.camera.right = 4;
    heroKey.shadow.camera.top = 4;
    heroKey.shadow.camera.bottom = -4;
    heroKey.shadow.camera.near = 0.5;
    heroKey.shadow.camera.far = 16;
    heroKey.shadow.bias = -0.001;
    // Une lumière de scène permanente évite de recolorer la lampe quand AG disparaît.
    this.scene.add(heroKey, heroKey.target);
    for (const [strokeIndex, indices] of IDENTITY_STROKES.entries()) {
      const points = indices.map((index) => {
        const [x, y] = IDENTITY_POINTS[index];
        return new Vector3(x, y, 0);
      });
      const curve = new CatmullRomCurve3(points, false, 'centripetal');
      const segments = Math.max(40, indices.length * 9);
      const left: Vector3[] = [];
      const right: Vector3[] = [];
      for (let step = 0; step <= segments; step += 1) {
        const t = step / segments;
        const point = curve.getPoint(t);
        const tangent = curve.getTangent(t).normalize();
        const nx = -tangent.y * 0.165;
        const ny = tangent.x * 0.165;
        left.push(new Vector3(point.x + nx, point.y + ny, 0));
        right.push(new Vector3(point.x - nx, point.y - ny, 0));
      }
      const strip = new Shape();
      strip.moveTo(left[0].x, left[0].y);
      left.slice(1).forEach((point) => strip.lineTo(point.x, point.y));
      right.reverse().forEach((point) => strip.lineTo(point.x, point.y));
      strip.closePath();
      // La traverse s'inscrit dans le A avec un léger décalage d'usinage.
      const baseDepth =
        strokeIndex === 2 ? -0.04 : strokeIndex === 3 ? 0.06 : -0.12;
      const shadow = new MeshStandardMaterial({
        color: '#0b1118',
        metalness: 0.62,
        roughness: 0.52,
        transparent: true,
        opacity: 1,
      });
      const face = new MeshStandardMaterial({
        color: '#e9dfc8',
        emissive: '#9a7950',
        emissiveIntensity: 0.6,
        metalness: 0.9,
        roughness: 0.42,
        envMap: this.metalReflection?.texture,
        envMapIntensity: 0.65,
        roughnessMap: this.identityRoughness,
        bumpMap: this.identityRoughness,
        bumpScale: 0.018,
        transparent: true,
        opacity: 1,
      });
      const side = new MeshStandardMaterial({
        color: '#9a7a3f',
        metalness: 0.9,
        roughness: 0.38,
        envMap: this.metalReflection?.texture,
        envMapIntensity: 0.65,
        roughnessMap: this.identityRoughness,
        bumpMap: this.identityRoughness,
        bumpScale: 0.016,
        transparent: true,
        opacity: 1,
      });
      const stroke = new Mesh(
        new ExtrudeGeometry(strip, {
          depth: 0.26,
          bevelEnabled: true,
          bevelThickness: 0.045,
          bevelSize: 0.048,
          bevelSegments: 5,
          steps: 1,
          curveSegments: 1,
        }),
        [face, side]
      );
      const shadowStroke = new Mesh(stroke.geometry, shadow);
      shadowStroke.position.set(-0.035, -0.05, baseDepth - 0.065);
      stroke.position.z = baseDepth;
      stroke.castShadow = true;
      stroke.receiveShadow = true;
      identity.add(shadowStroke, stroke);
      this.identityStrokeOrigins.push(
        shadowStroke.position.clone(),
        stroke.position.clone()
      );
      identityMaterials.push(shadow, face, side);
    }
    // Le monogramme reste contenu sous la suspension sans modifier les autres formes.
    identity.scale.setScalar(0.8);
    this.addFeature('identity', identity, identityMaterials);
    this.buildClock();

    if (!SOLUTIONS_MODULAR) this.buildSystemFeature();
    this.buildRibbonFeature(
      'solutions',
      [7, 5, 12],
      false,
      '#7a8ef4',
      '#d6dcff'
    );
    this.buildRibbonFeature(
      'selection',
      [7, 5, 12],
      true,
      '#749cff',
      '#d6e6ff'
    );
    this.buildRibbonFeature('studies', [12, 12], true, '#8fa2ed', '#dae3ff');

    if (!SOLUTIONS_MODULAR) {
      const galaxy = new Group();
      const galaxyMaterials: Feature['materials'] = [];
      for (let ring = 0; ring < 4; ring += 1) {
        const points = Array.from({ length: 24 }, (_, index) =>
          this.galaxyPoint(ring, (index / 24) * TAU)
        );
        const orbit = new CatmullRomCurve3(points, true, 'centripetal');
        const glow = new MeshBasicMaterial({
          color: ring % 2 === 0 ? '#7fafff' : '#7671e4',
          transparent: true,
          opacity: 0.12,
          blending: AdditiveBlending,
          depthWrite: false,
        });
        const metal = new MeshStandardMaterial({
          color: ring === 2 ? '#bbdfff' : '#709bdf',
          emissive: ring === 2 ? '#5e99ed' : '#304d99',
          emissiveIntensity: 0.8,
          metalness: 0.58,
          roughness: 0.24,
          transparent: true,
          opacity: 0.88,
        });
        galaxy.add(new Mesh(new TubeGeometry(orbit, 96, 0.16, 8, true), glow));
        galaxy.add(
          new Mesh(new TubeGeometry(orbit, 96, 0.07, 10, true), metal)
        );
        galaxyMaterials.push(glow, metal);
      }
      const sunMaterial = new MeshStandardMaterial({
        color: '#ffe6b4',
        emissive: '#ffad56',
        emissiveIntensity: 1.5,
        metalness: 0.35,
        roughness: 0.22,
        transparent: true,
        opacity: 0.98,
      });
      galaxy.add(new Mesh(new IcosahedronGeometry(0.3, 2), sunMaterial));
      galaxyMaterials.push(sunMaterial);
      const coronaMaterial = new MeshBasicMaterial({
        color: '#ffca82',
        transparent: true,
        opacity: 0.045,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      galaxy.add(new Mesh(new SphereGeometry(0.5, 20, 12), coronaMaterial));
      galaxyMaterials.push(coronaMaterial);
      this.addFeature('galaxy', galaxy, galaxyMaterials);
    }

    const ludora = new Group();
    const ludoraMaterials: Feature['materials'] = [];
    const colors = ['#4fa7e1', '#796ee0', '#d49256', '#57b7a5'];
    for (let index = 0; index < NODE_COUNT; index += 1) {
      const color = colors[index % colors.length];
      const material = new MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: index === 14 ? 0.7 : 0.26,
        metalness: 0.48,
        roughness: 0.31,
        transparent: true,
        opacity: 0.88,
      });
      const geometry =
        index % 4 === 0
          ? new BoxGeometry(0.52, 0.52, 0.43)
          : index % 4 === 1
            ? new DodecahedronGeometry(0.34, 0)
            : index % 4 === 2
              ? new IcosahedronGeometry(0.35, 0)
              : new OctahedronGeometry(0.4, 0);
      const piece = new Mesh(geometry, material);
      piece.position.copy(this.pointFor('ludora', index, 1, 0));
      piece.rotation.set(index * 0.31, index * 0.52, index * 0.17);
      ludora.add(piece);
      ludoraMaterials.push(material);
    }
    this.addFeature('ludora', ludora, ludoraMaterials);

    const magnotes = new Group();
    const magnotesMaterials: Feature['materials'] = [];
    const partIndices: number[] = [];
    const outline = new Shape();
    outline.moveTo(-0.46, -0.53);
    outline.lineTo(0.46, -0.53);
    outline.lineTo(0.46, 0.53);
    outline.lineTo(-0.46, 0.53);
    outline.closePath();
    const opening = new Path();
    opening.moveTo(-0.38, -0.45);
    opening.lineTo(-0.38, 0.45);
    opening.lineTo(0.38, 0.45);
    opening.lineTo(0.38, -0.45);
    opening.closePath();
    outline.holes.push(opening);
    for (let index = 0; index < 6; index += 1) {
      const frameMaterial = new MeshStandardMaterial({
        color: index % 2 === 0 ? '#b8aaff' : '#8eb5f0',
        emissive: index % 2 === 0 ? '#7968dc' : '#4b84bd',
        emissiveIntensity: 0.75,
        metalness: 0.52,
        roughness: 0.25,
        transparent: true,
        opacity: 0.92,
        side: DoubleSide,
      });
      const glassMaterial = new MeshBasicMaterial({
        color: index % 2 === 0 ? '#746dc6' : '#5585b2',
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: DoubleSide,
      });
      const card = new Group();
      card.add(
        new Mesh(
          new ExtrudeGeometry(outline, {
            depth: 0.09,
            bevelEnabled: true,
            bevelThickness: 0.015,
            bevelSize: 0.015,
            bevelSegments: 1,
            steps: 1,
            curveSegments: 1,
          }),
          frameMaterial
        )
      );
      const glass = new Mesh(new BoxGeometry(0.77, 0.91, 0.02), glassMaterial);
      glass.position.z = 0.04;
      card.add(glass);
      card.position.copy(this.magnotesCenter(index, 1));
      magnotes.add(card);
      magnotesMaterials.push(frameMaterial, glassMaterial);
      partIndices.push(index, index);
    }
    this.addFeature('magnotes', magnotes, magnotesMaterials, partIndices);

    const contact = new Group();
    const contactPoints = Array.from({ length: NODE_COUNT }, (_, index) =>
      this.pointFor('contact', index, 0, 0)
    );
    const contactCurve = new CatmullRomCurve3(
      contactPoints,
      true,
      'centripetal'
    );
    const contactGlow = new MeshBasicMaterial({
      color: '#e99a62',
      transparent: true,
      opacity: 0.1,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const contactMetal = new MeshStandardMaterial({
      color: '#ffdfaa',
      emissive: '#cb754e',
      emissiveIntensity: 0.7,
      metalness: 0.62,
      roughness: 0.28,
      transparent: true,
      opacity: 0.9,
    });
    contact.add(
      new Mesh(new TubeGeometry(contactCurve, 96, 0.18, 8, true), contactGlow),
      new Mesh(new TubeGeometry(contactCurve, 96, 0.1, 10, true), contactMetal)
    );
    this.addFeature('contact', contact, [contactGlow, contactMetal]);
  }

  private buildSystemFeature(): void {
    const group = new Group();
    const materials: Feature['materials'] = [];
    const outline = new Shape();
    const halfWidth = 1.62;
    const halfHeight = 0.26;
    const corner = 0.1;
    outline.moveTo(-halfWidth + corner, -halfHeight);
    outline.lineTo(halfWidth - corner, -halfHeight);
    outline.quadraticCurveTo(
      halfWidth,
      -halfHeight,
      halfWidth,
      -halfHeight + corner
    );
    outline.lineTo(halfWidth, halfHeight - corner);
    outline.quadraticCurveTo(
      halfWidth,
      halfHeight,
      halfWidth - corner,
      halfHeight
    );
    outline.lineTo(-halfWidth + corner, halfHeight);
    outline.quadraticCurveTo(
      -halfWidth,
      halfHeight,
      -halfWidth,
      halfHeight - corner
    );
    outline.lineTo(-halfWidth, -halfHeight + corner);
    outline.quadraticCurveTo(
      -halfWidth,
      -halfHeight,
      -halfWidth + corner,
      -halfHeight
    );
    const plateGeometry = new ExtrudeGeometry(outline, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.035,
      bevelSegments: 2,
      steps: 1,
      curveSegments: 3,
    });
    const colors = ['#c4e4ef', '#a9cfde', '#8fb6ca', '#b2d1de'];
    for (let layer = 0; layer < 4; layer += 1) {
      const y = 1.11 - layer * 0.74;
      const depth = 0.73 + layer * 0.045;
      const metal = new MeshStandardMaterial({
        color: colors[layer],
        emissive: '#285477',
        emissiveIntensity: 0.18,
        metalness: 0.78,
        roughness: 0.29,
        transparent: true,
        opacity: 0.94,
      });
      const plate = new Mesh(plateGeometry, metal);
      plate.position.set(layer % 2 === 0 ? -0.07 : 0.07, y, depth);
      plate.rotation.y = layer % 2 === 0 ? -0.035 : 0.035;
      group.add(plate);
      materials.push(metal);
    }
    const traceMaterial = new MeshStandardMaterial({
      color: '#d7f3ff',
      emissive: '#4ba9d8',
      emissiveIntensity: 0.32,
      metalness: 0.48,
      roughness: 0.22,
      transparent: true,
      opacity: 0.82,
    });
    for (let layer = 0; layer < 4; layer += 1) {
      const trace = new Mesh(
        new BoxGeometry(2.72, 0.035, 0.018),
        traceMaterial
      );
      trace.position.set(
        layer % 2 === 0 ? -0.07 : 0.07,
        1.11 - layer * 0.74,
        0.91 + layer * 0.045
      );
      group.add(trace);
    }
    materials.push(traceMaterial);
    const spineMaterial = new MeshStandardMaterial({
      color: '#355f79',
      emissive: '#153c58',
      emissiveIntensity: 0.18,
      metalness: 0.72,
      roughness: 0.34,
      transparent: true,
      opacity: 0.95,
    });
    const spine = new Mesh(new BoxGeometry(0.19, 2.72, 0.13), spineMaterial);
    spine.position.set(0, 0, 0.65);
    group.add(spine);
    materials.push(spineMaterial);
    this.addFeature('stack', group, materials);
  }

  private loadClockBreakup(): void {
    this.enqueueGlb('/models/clock_breakup.glb', (asset) => {
      if (this.destroyed) return;
      const pivots: Object3D[] = [];
      let mechanism: Object3D | null = null;
      const materials = new Set<MeshStandardMaterial>();
      asset.scene.traverse((object) => {
        if (/CLOCK_BREAK__0[1-4]_[a-z]+_pivot/.test(object.name))
          pivots.push(object);
        if (object.name === 'CLOCK_BREAK__mechanism_pivot') mechanism = object;
        object.layers.set(2);
        if (!(object instanceof Mesh)) return;
        object.castShadow = false;
        object.receiveShadow = true;
        const meshMaterials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        meshMaterials.forEach((material) => {
          if (!(material instanceof MeshStandardMaterial)) return;
          material.envMap = this.metalReflection?.texture ?? null;
          material.envMapIntensity = 0.85;
          this.tunePrologueMaterial(material);
          material.transparent = true;
          material.needsUpdate = true;
          materials.add(material);
        });
      });
      if (pivots.length !== 4 || !mechanism) return;
      pivots.sort((a, b) => a.name.localeCompare(b.name));
      const previous = this.features.get('stack');
      if (previous) {
        this.medallionContent.remove(previous.group);
        const geometries = new Set<BufferGeometry>();
        previous.group.traverse((object) => {
          if (object instanceof Mesh) geometries.add(object.geometry);
        });
        geometries.forEach((geometry) => geometry.dispose());
        previous.materials.forEach((material) => material.dispose());
      }
      this.clockBreakPivots.push(...pivots);
      this.clockBreakMechanism = mechanism;
      this.addFeature('stack', asset.scene, [...materials]);
      this.medallionContent.remove(asset.scene);
      this.medallion.add(asset.scene);
      this.render(0);
    });
  }

  private loadSolutionsMonolith(): void {
    this.enqueueGlb('/models/solutions_monolith.glb', (asset) => {
      if (this.destroyed) return;
      const pivots: Object3D[] = [];
      const materials = new Set<MeshStandardMaterial>();
      asset.scene.traverse((object) => {
        if (/MONO__0[1-4]_offer_pivot/.test(object.name)) pivots.push(object);
        object.layers.set(2);
        if (!(object instanceof Mesh)) return;
        object.castShadow = false;
        object.receiveShadow = true;
        const meshMaterials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        meshMaterials.forEach((material) => {
          if (!(material instanceof MeshStandardMaterial)) return;
          material.envMap = this.metalReflection?.texture ?? null;
          material.envMapIntensity = 0.7;
          if (material.name.includes('titanium')) {
            material.color.set('#68757f');
            material.metalness = 1;
            material.roughnessMap = this.identityRoughness;
            material.bumpMap = this.identityRoughness;
            material.bumpScale = 0.03;
            material.roughness = 0.62;
          }
          if (material.name.includes('obsidian')) {
            material.color.set('#1a212a');
            material.roughness = 0.42;
          }
          if (material.name.includes('graphite')) {
            material.color.set('#0b1118');
            material.roughness = 0.5;
          }
          if (material.name.includes('rune')) {
            material.emissiveIntensity = 0.48;
            material.envMapIntensity = 0.2;
          }
          if (material.name.includes('seam')) {
            material.emissiveIntensity = 0.06;
            material.envMapIntensity = 0.48;
          }
          material.transparent = true;
          material.needsUpdate = true;
          materials.add(material);
        });
      });
      if (pivots.length !== 4) return;
      pivots.sort((a, b) => a.name.localeCompare(b.name));
      pivots.forEach((pivot) => {
        this.solutionsMonolithBase.push(pivot.position.clone());
      });
      this.solutionsMonolithPivots.push(...pivots);
      const previous = this.features.get('solutions');
      if (previous) {
        this.medallionContent.remove(previous.group);
        previous.group.traverse((object) => {
          if (object instanceof Mesh) object.geometry.dispose();
        });
        previous.materials.forEach((material) => material.dispose());
      }
      this.addFeature('solutions', asset.scene, [...materials]);
      // Hors du médaillon aplati : le monolithe garde sa profondeur réelle.
      this.medallionContent.remove(asset.scene);
      this.medallion.add(asset.scene);
      this.render(0);
    });
  }

  /** Enregistre la sculpture avant de choisir la priorité de son transfert. */
  private enqueueGlb(url: string, onLoad: (asset: GLTF) => void): void {
    const scenes: VisualScene[] = [
      'stack',
      'solutions',
      'selection',
      'galaxy',
      'ludora',
      'magnotes',
      'studies',
      'contact',
    ];
    const scene = url.includes('clock_breakup')
      ? 'stack'
      : (scenes.find((name) => url.includes('/' + name + '_')) ?? 'identity');
    const request: PendingAsset = {
      url,
      scene,
      installed: false,
      install: onLoad,
    };
    this.requests.set(url, request);
  }

  /** Une demande de scène passe devant les transferts de fond déjà lancés. */
  private advanceDownloads(): void {
    if (this.destroyed || this.paused) return;
    const pending = [...this.requests.values()].filter(
      (r) => !r.started && !r.installed
    );
    const start = (r: PendingAsset) => {
      r.started = true;
      this.downloads++;
      void readModel(r.url, this.resourceAbort.signal)
        .then((bytes) => {
          if (this.destroyed) return;
          r.bytes = bytes;
          this.scheduleAsset(r);
        })
        .catch(() => undefined)
        .finally(() => {
          this.downloads--;
          this.advanceDownloads();
        });
    };
    for (const request of pending)
      if (request.scene === this.activeScene) start(request);
    if (!this.programsReady || this.saveData || document.hidden) return;
    for (const request of pending) {
      if (this.downloads >= 2) break;
      if (!request.started) start(request);
    }
  }

  private scheduleAsset(request: PendingAsset): void {
    if (this.destroyed || request.installed || !request.bytes) return;
    const renderer = this.renderer;
    if (!renderer || renderer.getContext().isContextLost()) return;
    this.preparation.enqueue({
      key: request.url + ':parse',
      scene: request.scene,
      run: async () => {
        if (request.installed || this.destroyed) return;
        if (!request.parsed) {
          request.parsing ??= import('three/addons/loaders/GLTFLoader.js')
            .then(({ GLTFLoader }) =>
              new GLTFLoader().parseAsync(
                request.bytes!,
                window.location.origin + '/models/'
              )
            )
            .catch(() => undefined);
          request.parsed = await request.parsing;
        }
        if (this.destroyed) {
          if (request.parsed && !request.installed)
            this.discardAsset(request.parsed);
          return;
        }
        if (!request.parsed) return;
        const epoch = this.resourceEpoch;
        this.preparation.enqueue({
          key: request.url + ':install',
          scene: request.scene,
          run: () => {
            if (
              request.installed ||
              this.destroyed ||
              epoch !== this.resourceEpoch
            )
              return;
            this.installingAsset = true;
            try {
              request.install(request.parsed!);
              request.installed = true;
              // La scène installée possède ses objets ; la préparation GPU utilise ces objets.
              delete request.bytes;
              delete request.parsed;
              delete request.parsing;
            } finally {
              this.installingAsset = false;
            }
            this.prepareRenderables(
              request.url,
              request.scene,
              this.collectUnprepared(),
              () => {
                request.prepared = true;
              }
            );
          },
        });
      },
    });
  }

  private loadHeroGlb(url: string, install: (asset: GLTF) => void): void {
    if (
      !url.endsWith('/lamp.glb') &&
      this.activeScene !== 'identity' &&
      this.activeScene !== 'stack'
    ) {
      this.enqueueGlb(url, install);
      return;
    }
    this.loadingManager.itemStart(url);
    void readModel(url, this.resourceAbort.signal)
      .then(async (bytes) => {
        const { GLTFLoader } =
          await import('three/addons/loaders/GLTFLoader.js');
        return new GLTFLoader().parseAsync(bytes, '/models/');
      })
      .then((asset) => {
        if (this.destroyed) {
          this.discardAsset(asset);
          return;
        }
        if (!this.programsReady) {
          install(asset);
          return;
        }
        const request: PendingAsset = {
          url,
          scene: 'identity',
          parsed: asset,
          started: true,
          installed: false,
          install,
          // Le buffer n'est pas relu : l'objet analysé survit à une restauration GPU.
          bytes: new ArrayBuffer(0),
        };
        this.requests.set(url, request);
        this.scheduleAsset(request);
      })
      .catch(() => undefined)
      .finally(() => this.loadingManager.itemEnd(url));
  }

  private discardAsset(asset: GLTF): void {
    if (this.discardedAssets.has(asset)) return;
    this.discardedAssets.add(asset);
    const materials = new Set<Material>();
    const textures = new Set<Texture>();
    asset.scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      object.geometry.dispose();
      const list = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of list) materials.add(material);
    });
    for (const material of materials) {
      for (const value of Object.values(material))
        if (value instanceof Texture) textures.add(value);
      material.dispose();
    }
    for (const texture of textures) texture.dispose();
  }

  private collectUnprepared(): Renderable[] {
    const objects: Renderable[] = [];
    const present = new Set<Renderable>();
    this.scene.traverse((object) => {
      if (!(
        object instanceof Mesh ||
        object instanceof Points ||
        object instanceof Line ||
        object instanceof Sprite
      ))
        return;
      present.add(object);
      if (this.knownRenderables.has(object)) return;
      this.knownRenderables.add(object);
      this.allRenderables.push(object);
      // Le comparateur monte ses objets à la demande. Une installation GLB
      // ultérieure ne doit pas les masquer pendant sa propre préparation.
      if (object.userData.duoPrototype) return;
      objects.push(object);
    });
    for (const object of this.knownRenderables) {
      if (!present.has(object)) this.knownRenderables.delete(object);
    }
    this.allRenderables.length = 0;
    for (const object of present) this.allRenderables.push(object);
    return objects;
  }

  private checkResourcesReady(): void {
    if (this.resourcesReady || !this.programsReady || this.destroyed) return;
    for (const request of this.requests.values()) if (!request.prepared) return;
    this.resourcesReady = true;
    window.dispatchEvent(new Event('world-resources-ready'));
  }

  // Les pièces restent hors champ. Le parcours peut les utiliser immédiatement,
  // même si le pilote termine encore la compilation en arrière-plan.
  private prepareJourneyAhead(): void {
    const director = this.heroDirector;
    const renderer = this.renderer;
    if (
      !renderer ||
      !(director instanceof JourneyDirector) ||
      !SOLUTIONS_MODULAR
    )
      return;
    const schedule = (part: 'clock' | 'stack' | 'galaxy') => {
      const scene = part === 'clock' ? 'identity' : part;
      this.preparation.enqueue({
        key: 'journey:' + part,
        scene,
        idleOnly: true,
        run: async () => {
          const root = director.preparePiece(part);
          if (!root) return;
          const epoch = this.resourceEpoch;
          const batch: Renderable[] = [];
          root.traverseVisible((node) => {
            if (
              node instanceof Mesh ||
              node instanceof Points ||
              node instanceof Line
            )
              batch.push(node);
          });
          // La vue de compilation emprunte seulement les objets de la première pose.
          const view = new Group();
          view.children = batch;
          await renderer.compileAsync(view, this.camera, this.scene);
          if (epoch !== this.resourceEpoch || this.destroyed) return;
          if (part !== 'stack') return;
          let index = 0;
          root.traverse((node) => {
            if (
              !(node instanceof Mesh) ||
              !(node.material instanceof MeshBasicMaterial)
            )
              return;
            const map = node.material.map;
            if (!map) return;
            this.preparation.enqueue({
              key: 'journey:atlas:' + index++,
              scene,
              idleOnly: true,
              run: () => renderer.initTexture(map),
            });
          });
        },
      });
    };
    if (this.activeScene === 'identity') {
      schedule('clock');
      if (!this.saveData) schedule('stack');
    }
    if (
      this.activeScene === 'stack' ||
      this.activeScene === 'solutions' ||
      this.activeScene === 'selection'
    )
      schedule('galaxy');
  }

  private queueWarmup(): void {
    if (!this.renderer || this.destroyed || this.warmupQueued) return;
    this.warmupQueued = true;
    this.preparation.enqueue({
      key: 'hero:prepare',
      run: () => {
        this.render(0);
        let objects = this.collectUnprepared();
        if (![...this.requests.values()].some((request) => request.installed)) {
          // Ces anciens prototypes restent toujours masqués dans le récit actif ;
          // préparer leurs shaders avant les GLB de remplacement n'apporte rien.
          const prototypes = new Set<Object3D>(
            [...this.features]
              .filter(([chapter]) => chapter !== 'identity')
              .map(([, feature]) => feature.group)
          );
          // Avant le recalage des bandes, les instances du lien profond peuvent
          // encore être invisibles. Ne pas les bloquer derrière la file Stack.
          const required =
            this.heroDirector instanceof JourneyDirector &&
            this.activeScene !== 'identity' &&
            this.activeScene !== 'stack'
              ? new Set<Object3D>(this.heroDirector.productMeshes())
              : undefined;
          const { foreground, background } = initialPreparation(
            objects,
            prototypes,
            required
          );
          // Le premier affichage attend sa propre préparation, pas l'horloge
          // future. Le masque reste posé sur celle-ci jusqu'à sa préparation.
          if (background.length)
            this.prepareRenderables('hero:remainder', 'stack', background);
          objects = foreground;
        }
        this.prepareRenderables('hero', undefined, objects, () => {
          this.warmupQueued = false;
          this.markReady();
          this.advanceDownloads();
          for (const request of this.requests.values()) {
            if (request.installed) {
              request.prepared = true;
            }
          }
          this.canvas.style.visibility = this.paused ? 'hidden' : '';
          this.introArmed = true;
          this.render(0);
          window.dispatchEvent(new Event('world-settled'));
          this.prepareJourneyAhead();
        });
      },
    });
  }

  /** Normalisation, compilation, transferts puis amorçage : une seule chaîne. */
  private prepareRenderables(
    key: string,
    scene: VisualScene | undefined,
    objects: Renderable[],
    complete?: () => void
  ): void {
    const renderer = this.renderer;
    if (!renderer || this.destroyed) return;
    const epoch = this.resourceEpoch;
    if (scene)
      this.preparingScenes.set(
        scene,
        (this.preparingScenes.get(scene) ?? 0) + 1
      );
    const materials = new Set<Material>();
    const textures = new Set<Texture>();
    for (const node of objects) {
      this.preparationMasks.push({ node, visible: node.visible });
      const list = Array.isArray(node.material)
        ? node.material
        : [node.material];
      for (const material of list) {
        // Ne jamais compiler une variante qui sera modifiée juste après.
        if (node instanceof Mesh && material.side === DoubleSide)
          material.forceSinglePass = true;
        materials.add(material);
      }
    }
    for (const material of materials) {
      for (const value of Object.values(material))
        if (value instanceof Texture) textures.add(value);
    }
    const valid = () =>
      !this.destroyed &&
      epoch === this.resourceEpoch &&
      !renderer.getContext().isContextLost();
    const enqueue = (phase: string, run: () => void | Promise<void>) => {
      if (!valid()) return;
      this.preparation.enqueue({
        key: key + ':' + phase,
        scene,
        run: () => {
          if (!valid()) return;
          return run();
        },
      });
    };
    const finish = () => {
      const prepared = new Set(objects);
      this.preparationMasks = this.preparationMasks.filter(
        (entry) => !prepared.has(entry.node)
      );
      if (scene) {
        const remaining = (this.preparingScenes.get(scene) ?? 1) - 1;
        if (remaining) this.preparingScenes.set(scene, remaining);
        else this.preparingScenes.delete(scene);
      }
      complete?.();
      this.render(0);
      window.dispatchEvent(new Event('object-exploration-ready'));
    };
    // Avant la première présentation, aucune image de récit n'est exposée :
    // amorcer ce seul objet d'un coup évite un délai de plusieurs dizaines de
    // frames. Les ressources futures restent préparées par petits lots.
    const primeSize =
      key === 'hero' && !this.programsReady ? Math.max(1, objects.length) : 12;
    const prime = (start = 0) => {
      if (start >= objects.length) {
        finish();
        return;
      }
      enqueue('prime:' + start, () => {
        this.primePipelines(objects.slice(start, start + primeSize));
        prime(start + primeSize);
      });
    };
    const pendingTextures = [...textures];
    const transfer = (index = 0) => {
      if (index >= pendingTextures.length) {
        prime();
        return;
      }
      enqueue('texture:' + index, () => {
        const texture = pendingTextures[index];
        if (!this.initializedTextures.has(texture)) {
          renderer.initTexture(texture);
          if (valid()) this.initializedTextures.mark(texture);
        }
        transfer(index + 1);
      });
    };
    enqueue('compile', async () => {
      const fading = [
        ...this.pendantMaterials,
        ...this.clockMaterials.filter(
          (_, index) => !this.clockTransparency[index]
        ),
      ].filter((material) => materials.has(material));
      try {
        this.compilingMaterials = materials;
        await prepareVariants(
          renderer,
          this.camera,
          this.scene,
          objects,
          this.preparationTarget,
          fading,
          valid
        );
      } catch {
        /* Le fallback natif reste disponible si le pilote refuse compileAsync. */
      } finally {
        if (this.compilingMaterials === materials)
          this.compilingMaterials = null;
      }
      if (valid()) transfer();
    });
  }

  /** Un lot court, même cible/couleurs que le récit ; restauration avant de céder. */
  private primePipelines(batch: Renderable[]): void {
    const renderer = this.renderer;
    if (!renderer) return;
    const saved = new Map<Object3D, boolean>();
    const materialStates = new Map<Material, boolean>();
    for (const node of this.allRenderables) {
      saved.set(node, node.visible);
      node.visible = false;
    }
    for (const node of batch) {
      for (let parent: Object3D | null = node; parent; parent = parent.parent) {
        if (!saved.has(parent)) saved.set(parent, parent.visible);
        parent.visible = true;
      }
      const list = Array.isArray(node.material)
        ? node.material
        : [node.material];
      for (const material of list) {
        if (!materialStates.has(material))
          materialStates.set(material, material.visible);
        material.visible = true;
      }
    }
    const scissor = renderer.getScissor(new Vector4());
    const scissorTest = renderer.getScissorTest();
    try {
      renderer.setScissorTest(true);
      renderer.setScissor(0, 0, 1, 1);
      renderer.render(this.scene, this.camera);
    } finally {
      renderer.setScissor(scissor);
      renderer.setScissorTest(scissorTest);
      for (const [material, visible] of materialStates)
        material.visible = visible;
      for (const [object, visible] of saved) object.visible = visible;
      if (this.programsReady) this.render(0);
    }
  }

  private loadCraftedFeature(
    url: string,
    scene: VisualScene,
    collect: (object: Object3D) => void,
    ready: (root: Object3D) => void
  ): void {
    this.enqueueGlb(url, (asset) => {
      if (this.destroyed) return;
      const materials = new Set<MeshStandardMaterial>();
      asset.scene.traverse((object) => {
        collect(object);
        object.layers.set(2);
        if (!(object instanceof Mesh)) return;
        object.castShadow = false;
        object.receiveShadow = true;
        const meshMaterials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        meshMaterials.forEach((material) => {
          if (!(material instanceof MeshStandardMaterial)) return;
          this.tuneCraftedMaterial(material);
          material.transparent = true;
          material.needsUpdate = true;
          materials.add(material);
        });
      });
      const previous = this.features.get(scene);
      if (previous) {
        this.medallionContent.remove(previous.group);
        previous.group.traverse((object) => {
          if (object instanceof Mesh) object.geometry.dispose();
        });
        previous.materials.forEach((material) => material.dispose());
      }
      this.craftedScenes.add(scene);
      this.addFeature(scene, asset.scene, [...materials]);
      // Hors du médaillon aplati : l'objet garde sa profondeur réelle.
      this.medallionContent.remove(asset.scene);
      this.medallion.add(asset.scene);
      ready(asset.scene);
      if (import.meta.env.MODE === 'startup-experiment') {
        performance.mark(`scene-loaded-${scene}`);
      }
      this.render(0);
    });
  }

  /** Gravure du monogramme au dos de l'horloge : le dos visible pendant la rotation n'est plus vide. */
  private addClockBackEngraving(root: Object3D): void {
    const back = root.getObjectByName('Back__dark_steel');
    if (!back) return;
    root.updateMatrixWorld(true);
    const box = new Box3().setFromObject(back);
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const diameter = Math.min(size.x, size.y) * 0.8;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.strokeStyle = '#b58e56';
    context.fillStyle = '#b58e56';
    context.lineWidth = 4;
    context.beginPath();
    context.arc(256, 256, 238, 0, TAU);
    context.stroke();
    context.lineWidth = 2;
    context.beginPath();
    context.arc(256, 256, 214, 0, TAU);
    context.stroke();
    for (let tick = 0; tick < 60; tick += 1) {
      const angle = (tick / 60) * TAU;
      const inner = tick % 5 === 0 ? 190 : 200;
      context.lineWidth = tick % 5 === 0 ? 4 : 2;
      context.beginPath();
      context.moveTo(
        256 + Math.cos(angle) * inner,
        256 + Math.sin(angle) * inner
      );
      context.lineTo(256 + Math.cos(angle) * 210, 256 + Math.sin(angle) * 210);
      context.stroke();
    }
    context.font = '700 170px system-ui, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('AG', 256, 262);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const plane = new Mesh(
      new PlaneGeometry(diameter, diameter),
      new MeshStandardMaterial({
        map: texture,
        emissive: '#bd9c6e',
        emissiveMap: texture,
        emissiveIntensity: 0.28,
        color: '#000000',
        metalness: 0,
        roughness: 0.6,
        transparent: true,
        depthWrite: false,
      })
    );
    plane.name = 'Engraving__AG';
    plane.rotation.y = Math.PI;
    plane.position.set(center.x, center.y, box.min.z - 0.003);
    root.add(plane);
  }

  /** Charte du prologue : titane brossé, graphite, laiton et un accent ambre (la lampe). */
  private tunePrologueMaterial(material: MeshStandardMaterial): void {
    const name = material.name;
    const brushed = (color: string, roughness: number): void => {
      material.color.set(color);
      material.metalness = 1;
      material.roughness = roughness;
      material.roughnessMap = this.identityRoughness;
      material.bumpMap = this.identityRoughness;
      material.bumpScale = 0.025;
    };
    if (
      /satin silver|satin titanium|rear titanium|blue steel|gear steel/.test(
        name
      )
    )
      brushed('#68757f', 0.55);
    else if (name.includes('satin rhodium hour')) {
      brushed('#c6bcaa', 0.38);
      material.emissive.set('#413524');
    } else if (name.includes('frosted ice minute')) {
      brushed('#cad5df', 0.41);
      material.emissive.set('#323e4a');
    } else if (/polished rhodium|satin rhodium|frosted ice/.test(name)) {
      brushed('#b4bec6', 0.34);
      material.emissive.set('#2a2218');
    } else if (
      /cobalt enamel|midnight dial|dark recess|dark steel|graphite|brushed enamel/.test(
        name
      )
    ) {
      material.color.set('#141a22');
      material.roughness = Math.max(material.roughness, 0.45);
    } else if (/mechanism violet/.test(name)) {
      brushed('#9a7a3f', 0.4);
      material.emissive.set('#000000');
    } else if (/smoked crystal/.test(name)) {
      material.color.set('#aab4bd');
    } else if (/luminous cyan/.test(name)) {
      material.color.set('#e0a24a');
      material.emissive.set('#e0a24a');
      material.emissiveIntensity = 0.55;
    } else if (/luminous numerals/.test(name)) {
      material.color.set('#f2e6cf');
      material.emissive.set('#e8c98e');
      material.emissiveIntensity = 0.49;
    }
  }

  /** Réglages de matière communs aux objets usinés : métal sombre brossé, runes colorées. */
  private tuneCraftedMaterial(material: MeshStandardMaterial): void {
    material.envMap = this.metalReflection?.texture ?? null;
    material.envMapIntensity = 0.7;
    const name = material.name;
    if (name.includes('titanium')) {
      material.color.set('#68757f');
      material.metalness = 1;
      material.roughnessMap = this.identityRoughness;
      material.bumpMap = this.identityRoughness;
      material.bumpScale = 0.03;
      material.roughness = 0.62;
    }
    if (name.includes('obsidian')) {
      material.color.set('#1a212a');
      material.roughness = 0.3;
    }
    if (name.includes('graphite')) {
      material.color.set('#0b1118');
      material.roughness = 0.5;
    }
    if (name.includes('brass')) material.envMapIntensity = 0.9;
    if (name.includes('rune')) {
      // L'émission forte du GLB brûle les couleurs : on la ramène à l'accent.
      material.emissiveIntensity = name.startsWith('SEAL') ? 0.48 : 0.58;
      material.envMapIntensity = 0.2;
    }
    if (name.includes('sun')) {
      material.color.set('#ffc872');
      material.emissive.set('#ffb44a');
      material.emissiveIntensity = 1.5;
      material.envMapIntensity = 0;
    }
    if (name.includes('seal glow') || name.includes('pupil')) {
      material.emissiveIntensity = name.startsWith('ART') ? 0.85 : 1.6;
      material.envMapIntensity = 0;
    }
    if (name.includes('lens glass')) {
      material.roughness = 0.08;
      material.envMapIntensity = 1.1;
    }
    // Ludora : le titane reste lisible sans éclairage supplémentaire.
    if (name.startsWith('DICE') && name.includes('titanium')) {
      material.color.set('#94a4b4');
      material.roughness = 0.43;
      material.bumpScale = 0.012;
    }
    if (name.includes('energy')) {
      material.emissiveIntensity = 0.42;
      material.envMapIntensity = 0.2;
    }
    this.applyCraftedDetail(material);
    if (name.startsWith('LETTER / ')) {
      const finish = LETTER_FINISHES[name.slice('LETTER / '.length)];
      if (finish) {
        material.color.set(finish[0]);
        material.envMapIntensity = finish[1];
      }
    }
  }

  /**
   * Identité de matière des objets usinés : relief, rugosité et patine procéduraux
   * (voir materialDetail.ts). Les GLB n'ont pas d'UV, les anciennes cartes ne s'y appliquaient pas.
   */
  private applyCraftedDetail(material: MeshStandardMaterial): void {
    const kind = detailKindFor(material.name);
    if (!kind) return;
    // L'ancienne carte (sans UV, lue en un seul texel ≈ 0,66) réduisait la rugosité effective.
    if (material.roughnessMap) material.roughness *= 0.66;
    material.roughnessMap = null;
    material.bumpMap = null;
    // Tranche des pages MagNotes : dorure sur les côtés du bloc de papier.
    const letterPaper = kind === 'paper' && material.name.startsWith('LETTER');
    const gilt = /^BOOK.*paper/i.test(material.name)
      ? { color: [0.86, 0.66, 0.27] as [number, number, number], mix: 0.24 }
      : undefined;
    // Matières non métalliques : le reflet froid d'environnement les rendrait argentées.
    if (kind === 'paper') {
      material.envMapIntensity = 0.22;
      // La clé froide de la galerie grisaille le papier : on le chauffe à la source.
      material.color.multiply(new Color('#fff9f0'));
    } else if (kind === 'leather') material.envMapIntensity = 0.3;
    // Le châssis satiné garde un reflet plus large que les pièces rapportées polies.
    if (kind === 'brushed')
      material.roughness = Math.max(0.34, material.roughness);
    if (kind === 'enamel')
      material.roughness = Math.max(0.31, material.roughness);
    applyMaterialDetail(
      material,
      kind,
      letterPaper ? (this.compact ? 0.34 : 0.46) : this.compact ? 0.8 : 1,
      gilt,
      !this.compact
    );
  }

  private loadSelectionSeals(): void {
    const pivots: Object3D[] = [];
    this.loadCraftedFeature(
      '/models/selection_seals.glb',
      'selection',
      (object) => {
        if (/SEAL__0[1-3]_[a-z]+_pivot/.test(object.name)) pivots.push(object);
      },
      () => {
        if (pivots.length !== 3) return;
        pivots.sort((a, b) => a.name.localeCompare(b.name));
        pivots.forEach((pivot) =>
          this.selectionSeals.push({ pivot, base: pivot.position.clone() })
        );
      }
    );
  }

  /**
   * Sélection modulaire (PORT-3D-SELECTION-001) : les sceaux du GLB ne sont plus montrés, mais ils restent
   * les trois points de départ du raccord vers l'astrolabe. On les pose sur le projet que Sélection
   * précède (Galaxy) : les anneaux naissent de la composition, qui s'y replie.
   */
  private alignSelectionSeals(): void {
    const director = this.heroDirector;
    if (!(director instanceof JourneyDirector)) return;
    if (this.selectionSeals.length !== 3) return;
    if (!director.handoff(this.handoffPoint)) return;
    for (const { pivot } of this.selectionSeals) {
      if (!pivot.parent) continue;
      pivot.parent.updateWorldMatrix(true, false);
      pivot.position.copy(
        pivot.parent.worldToLocal(this.scratchHandoff.copy(this.handoffPoint))
      );
    }
  }

  /**
   * Galaxy modulaire : les anneaux du GLB ne sont plus montrés, mais ils restent les points de départ du
   * raccord vers Ludora (anneaux → dé). On les pose au centre de la composition de Galaxy : le dé naît où la
   * matière se replie.
   */
  private alignGalaxyRings(): void {
    const director = this.heroDirector;
    if (!(director instanceof JourneyDirector)) return;
    if (this.galaxyRingSpins.length !== 3) return;
    if (!director.handoff(this.handoffPoint, 'galaxy')) return;
    for (const ring of this.galaxyRingSpins) {
      if (!ring.parent) continue;
      ring.parent.updateWorldMatrix(true, false);
      ring.position.copy(
        ring.parent.worldToLocal(this.scratchHandoff.copy(this.handoffPoint))
      );
    }
  }

  /**
   * Ludora modulaire : le dé et les tuiles du GLB ne sont plus montrés, mais ils restent les points de départ du
   * raccord vers MagNotes (dé → livre, tuiles → fiches). On les pose au centre de la salle des règles : le livre et
   * les fiches naissent où la matière se replie.
   */
  private alignLudoraProxies(): void {
    const director = this.heroDirector;
    if (!(director instanceof JourneyDirector)) return;
    if (!director.handoff(this.handoffPoint, 'ludora')) return;
    const names = ['DICE__die_pivot'];
    for (let k = 1; k <= 6; k += 1) names.push(`DICE__tile_${k}_pivot`);
    for (const name of names) {
      const pivot = this.craftedNodes.get(name);
      if (!pivot?.parent) continue;
      pivot.parent.updateWorldMatrix(true, false);
      pivot.position.copy(
        pivot.parent.worldToLocal(this.scratchHandoff.copy(this.handoffPoint))
      );
    }
  }

  private updateSelectionSeals(time: number, appear: number): void {
    const group = this.features.get('selection')?.group;
    if (!group || this.selectionSeals.length !== 3) return;
    group.scale.setScalar((this.compact ? 0.95 : 1.05) * (0.7 + 0.3 * appear));
    group.rotation.set(-0.06, 0.18, 0);
    // Chaque sceau lévite à son rythme et se retourne en apparaissant.
    this.selectionSeals.forEach(({ pivot, base }, index) => {
      const lift = Math.sin(time * 0.8 + index * 2.1) * 0.06;
      pivot.position.set(base.x, base.y, base.z + lift);
      pivot.rotation.set(
        0,
        (1 - appear) * Math.PI * (index % 2 === 0 ? 1.5 : -1.5) +
          Math.sin(time * 0.5 + index) * 0.22,
        0
      );
    });
  }

  private loadGalaxyAstrolabe(): void {
    const spins: Object3D[] = [];
    this.loadCraftedFeature(
      '/models/galaxy_astrolabe.glb',
      'galaxy',
      (object) => {
        if (/ASTRO__ring_\d_spin$/.test(object.name)) spins.push(object);
      },
      (root) => {
        this.galaxySignature.install(root);
        spins.sort((a, b) => a.name.localeCompare(b.name));
        this.galaxyRingSpins.push(...spins);
        this.explorationRig.installProduct('galaxy', root, spins);
      }
    );
  }

  private updateGalaxyAstrolabe(time: number, appear: number): void {
    const group = this.features.get('galaxy')?.group;
    if (!group || this.galaxyRingSpins.length === 0) return;
    group.scale.setScalar((this.compact ? 1.33 : 1.15) * (0.6 + 0.4 * appear));
    group.position.y = this.compact ? -0.16 : -0.06;
    group.rotation.set(-0.28, 0.5 + Math.sin(time * 0.25) * 0.2, 0);
    // Les anneaux tournent autour de leur axe, plus vite à l'apparition.
    this.galaxyRingSpins.forEach((spin, index) => {
      const projection = this.state?.sculpture;
      const live =
        projection?.scene === 'galaxy' && this.state?.scene === 'galaxy';
      // Terre/Jupiter/Neptune : rayons normalisés calculés dans l'observatoire.
      // L'armature et les tailles d'astres restent une interprétation d'atelier.
      spin.scale.setScalar(
        live ? (projection.radii[index] * 0.98) / [0.98, 0.8, 0.62][index] : 1
      );
      const speed = 0.35 + index * 0.22;
      spin.rotation.y =
        (live ? 0.5 * index : time * speed * (index % 2 === 0 ? 1 : -1)) +
        (1 - appear) * 4 * (index + 1);
    });
  }

  private restoreMorph(): void {
    this.morphRest.forEach((rest, node) => {
      node.position.copy(rest.position);
      node.scale.copy(rest.scale);
      node.rotation.copy(rest.rotation);
    });
    this.morphRest.clear();
  }

  private remember(node: Object3D): void {
    if (this.morphRest.has(node)) return;
    this.morphRest.set(node, {
      position: node.position.clone(),
      scale: node.scale.clone(),
      rotation: node.rotation.clone(),
    });
  }

  /** Paires pièce sortante → pièce entrante : chaque objet devient le suivant, sans disparaître. */
  private morphPairs(crossing: Crossing): MorphPair[] {
    const node = (name: string): Object3D | undefined =>
      this.craftedNodes.get(name);
    const pairs: MorphPair[] = [];
    const add = (
      from: Object3D | undefined,
      to: Object3D | undefined,
      spin: number,
      moveFrom = true,
      end = 0.5,
      begin = 0.45
    ): void => {
      if (from && to) pairs.push({ from, to, spin, moveFrom, end, begin });
    };
    const seals = this.selectionSeals.map((seal) => seal.pivot);
    const rings = this.galaxyRingSpins;
    if (crossing === 'stack-solutions') {
      // Chaque module du cube se transfère dans le bloc de la même offre.
      this.stackCubePivots.forEach((pivot, index) =>
        add(pivot, this.solutionsMonolithPivots[index], index % 2 ? -1.6 : 1.6)
      );
    } else if (crossing === 'solutions-selection') {
      // Les quatre blocs se tassent en trois sceaux ; le dernier rejoint le troisième.
      this.solutionsMonolithPivots.forEach((pivot, index) =>
        add(
          pivot,
          seals[Math.min(index, 2)],
          index % 2 ? 2.2 : -2.2,
          true,
          0.85,
          0.8
        )
      );
    } else if (crossing === 'selection-galaxy') {
      // Les sceaux s'ouvrent en anneaux : chaque anneau naît à la place d'un sceau.
      seals.forEach((pivot, index) =>
        add(pivot, rings[index], 3 - index, true, [1.5, 1.05, 0.7][index])
      );
    } else if (crossing === 'galaxy-ludora') {
      // Les anneaux se resserrent en dé, puis se fragmentent en tuiles du plateau.
      const die = node('DICE__die_pivot');
      rings.forEach((ring) => add(ring, die, 4));
      for (let k = 1; k <= 6; k += 1)
        add(rings[(k - 1) % 3], node(`DICE__tile_${k}_pivot`), 2, false);
    } else if (crossing === 'ludora-magnotes') {
      // Le dé s'aplatit en livre ; chaque tuile se relève en note.
      add(node('DICE__die_pivot'), node('BOOK__book_pivot'), 1.5);
      for (let k = 1; k <= 6; k += 1)
        add(node(`DICE__tile_${k}_pivot`), node(`NOTE__0${k}_pivot`), 2.4);
    } else if (crossing === 'magnotes-studies') {
      // Les notes se replient dans l'œil et la lentille, le livre se referme sur elle.
      const eye = node('EYE__eye_pivot');
      const lens = node('LENS__lens_pivot');
      for (let k = 1; k <= 6; k += 1)
        add(node(`NOTE__0${k}_pivot`), k <= 3 ? eye : lens, 2.2);
      add(node('BOOK__book_pivot'), lens, 1.2);
    } else if (crossing === 'studies-contact') {
      // L'œil devient le sceau de la lettre, la lentille son papier.
      const letter = node('LETTER__letter_pivot');
      add(node('EYE__eye_pivot'), letter, 2);
      add(node('LENS__lens_pivot'), letter, -2);
    }
    return pairs;
  }

  /**
   * Toupie : la forme sortante accélère jusqu'à devenir floue, la permutation se fait
   * au pic de vitesse (autour de 0,5), puis la forme entrante ralentit jusqu'au repos.
   */
  private spinGroups(crossing: Crossing, c: number): void {
    if (this.reduced) return;
    let out: Object3D | undefined;
    let incoming: Object3D | undefined;
    if (crossing === 'stack-solutions') {
      out = this.stackCube ?? undefined;
      incoming = this.features.get('solutions')?.group;
    } else if (crossing) {
      const [from, to] = crossing.split('-') as VisualScene[];
      out = this.features.get(from)?.group;
      incoming = this.features.get(to)?.group;
    }
    // Un raccord articulé laisse lire les pièces : la toupie globale est presque éteinte.
    const turns =
      crossing && ARTICULATED[crossing] ? Math.PI * 1.2 : Math.PI * 6;
    const rise = smooth(c / 0.55);
    const fall = 1 - smooth((c - 0.45) / 0.55);
    if (out) {
      this.remember(out);
      out.rotation.y += rise * rise * turns;
      out.scale.multiplyScalar(1 - 0.3 * rise);
    }
    if (incoming) {
      this.remember(incoming);
      incoming.rotation.y -= fall * fall * turns;
      incoming.scale.multiplyScalar(1 - 0.3 * fall);
    }
  }

  /**
   * Métamorphose : pendant le passage, chaque pièce sortante glisse et pivote vers
   * l'emplacement de la pièce entrante, qui naît à l'emplacement de l'ancienne.
   */
  private applyMorph(crossing: Crossing, crossingProgress: number): void {
    if (!crossing || crossing === 'identity-stack') return;
    if (
      this.state?.cinematic &&
      !this.reduced &&
      this.animated &&
      (crossing === 'selection-galaxy' || crossing === 'studies-contact')
    ) {
      this.applyCinematicHandoff(crossing, crossingProgress);
      return;
    }
    const pairs = this.morphPairs(crossing);
    if (pairs.length === 0) return;
    const travel = smooth((crossingProgress - 0.04) / 0.66);
    this.spinGroups(crossing, crossingProgress);
    this.medallion.updateMatrixWorld(true);
    const fromWorld = pairs.map(({ from }) =>
      from.getWorldPosition(new Vector3())
    );
    const toWorld = pairs.map(({ to }) => to.getWorldPosition(new Vector3()));
    const profile = ARTICULATED[crossing];
    if (profile) {
      this.applyArticulatedMorph(
        pairs,
        fromWorld,
        toWorld,
        crossing,
        crossingProgress,
        profile
      );
      return;
    }
    const movedFrom = new Set<Object3D>();
    const movedTo = new Set<Object3D>();
    pairs.forEach(({ from, to, spin, moveFrom, end, begin }, index) => {
      if (moveFrom && from.parent && !movedFrom.has(from)) {
        movedFrom.add(from);
        this.remember(from);
        from.position.lerp(
          from.parent.worldToLocal(toWorld[index].clone()),
          travel
        );
        from.scale.multiplyScalar(1 + (end - 1) * travel);
        from.rotation.y += travel * spin;
      }
      if (to.parent && !movedTo.has(to)) {
        movedTo.add(to);
        this.remember(to);
        const start = to.parent.worldToLocal(fromWorld[index].clone());
        to.position.lerp(start, 1 - travel);
        to.scale.multiplyScalar(begin + (1 - begin) * travel);
        to.rotation.y -= (1 - travel) * spin;
      }
    });
  }

  /** Liaison des objets existants une fois chargés, sans copie ni reparentage. */
  private cinematicBindings(
    kind: CinematicHandoff
  ): HandoffBinding[] | undefined {
    const cached = this.handoffBindings.get(kind);
    if (cached) return cached;
    if (
      kind === 'selection-galaxy' &&
      (this.selectionSeals.length !== 3 || this.galaxyRingSpins.length !== 3)
    )
      return;
    if (
      kind === 'studies-contact' &&
      (!this.craftedScenes.has('studies') || !this.craftedScenes.has('contact'))
    )
      return;
    const pairs: { from: Object3D; to: Object3D; incoming: boolean }[] = [];
    if (kind === 'selection-galaxy') {
      if (this.selectionSeals.length !== 3 || this.galaxyRingSpins.length !== 3)
        return;
      this.selectionSeals.forEach((seal, index) =>
        pairs.push({
          from: seal.pivot,
          to: this.galaxyRingSpins[index],
          incoming: true,
        })
      );
    } else {
      const lens = this.craftedNodes.get('LENS__lens_pivot');
      const eye = this.craftedNodes.get('EYE__eye_pivot');
      const letter = this.craftedNodes.get('LETTER__letter_pivot');
      const seal = this.features
        .get('contact')
        ?.group.getObjectByName('LETTER__seal_pivot');
      if (!lens || !eye || !letter || !seal) return;
      pairs.push(
        { from: lens, to: letter, incoming: true },
        { from: eye, to: seal, incoming: false }
      );
    }
    const rest = () => ({
      position: new Vector3(),
      scale: new Vector3(),
      rotation: new Euler(),
    });
    const bindings = pairs.map((pair) => ({
      ...pair,
      fromWorld: new Vector3(),
      toWorld: new Vector3(),
      local: new Vector3(),
      fromRest: rest(),
      toRest: rest(),
    }));
    this.handoffBindings.set(kind, bindings);
    return bindings;
  }

  /** Trois sceaux ouvrent les plans orbitaux ; la lentille devient pli et l'œil sceau. */
  private applyCinematicHandoff(kind: CinematicHandoff, p: number): void {
    const bindings = this.cinematicBindings(kind);
    if (!bindings) return;
    p = handoffProgress(kind, p, this.compact || this.heroTablet);
    for (let index = 0; index < bindings.length; index++) {
      const binding = bindings[index];
      const { from, to } = binding;
      if (!from.parent || !to.parent) continue;
      this.rememberHandoff(from, binding.fromRest);
      from.getWorldPosition(binding.fromWorld);
      to.getWorldPosition(binding.toWorld);
      writeHandoff(this.handoffFrame, kind, p, index);
      const frame = this.handoffFrame;
      if (binding.incoming) {
        this.rememberHandoff(to, binding.toRest);
        binding.local.copy(binding.toWorld).lerp(binding.fromWorld, frame.fold);
        binding.local.y +=
          frame.spread * (kind === 'selection-galaxy' ? 0.35 : -0.18);
        to.position.copy(to.parent.worldToLocal(binding.local));
        if (kind === 'selection-galaxy') {
          to.scale.y *= 0.16 + 0.84 * frame.incoming;
          to.rotation.x += frame.fold * (0.65 - index * 0.2);
        } else {
          // Le papier naît par la tranche, sans ouvrir le rabat d'exploration.
          to.scale.y *= 0.035 + 0.965 * frame.incoming;
          to.rotation.x += frame.fold * 0.35;
          to.rotation.z -= frame.fold * 0.16;
        }
      }
      // Pour l'œil, la destination est le sceau porté par la lettre déjà déplacée.
      if (!binding.incoming) to.getWorldPosition(binding.toWorld);
      binding.local.copy(binding.fromWorld).lerp(binding.toWorld, frame.out);
      binding.local.x +=
        frame.arc *
        (kind === 'selection-galaxy'
          ? (index - 1) * 0.4
          : index
            ? 0.18
            : -0.18);
      binding.local.y += frame.arc * 0.18;
      from.position.copy(from.parent.worldToLocal(binding.local));
      from.scale.multiplyScalar(
        1 - frame.out * (kind === 'selection-galaxy' ? 0.35 : 0.8)
      );
      if (kind === 'selection-galaxy') {
        from.scale.z *= 1 - frame.arc * 0.82;
        from.rotation.x += frame.out * (0.7 - index * 0.25);
      } else {
        from.scale.z *= 1 - frame.arc * 0.88;
        from.rotation.y += frame.arc * (index ? -0.2 : 0.2);
      }
    }
  }

  /** Sauvegarde réutilisée, avant la surcouche de raccord uniquement. */
  private rememberHandoff(
    node: Object3D,
    rest: HandoffBinding['fromRest']
  ): void {
    if (this.morphRest.has(node)) return;
    rest.position.copy(node.position);
    rest.scale.copy(node.scale);
    rest.rotation.copy(node.rotation);
    this.morphRest.set(node, rest);
  }

  /** Désassemblage, transfert en arc puis assemblage des raccords existants. */
  private applyArticulatedMorph(
    pairs: MorphPair[],
    fromWorld: Vector3[],
    toWorld: Vector3[],
    crossing: Exclude<Crossing, null>,
    p: number,
    profile: ArticulatedProfile
  ): void {
    const [fromScene] = crossing.split('-') as VisualScene[];
    const centre =
      this.features.get(fromScene)?.group.getWorldPosition(new Vector3()) ??
      new Vector3();
    const window = 0.5;
    const count = Math.max(1, pairs.length - 1);
    const movedFrom = new Set<Object3D>();
    const movedTo = new Set<Object3D>();
    const unit = (value: number): number => Math.min(1, Math.max(0, value));
    const offset = (
      parent: Object3D,
      local: Vector3,
      world: Vector3
    ): Vector3 =>
      parent.worldToLocal(parent.localToWorld(local.clone()).add(world));
    pairs.forEach(({ from, to, spin, moveFrom, end, begin }, index) => {
      const delay = (profile.stagger * index) / count;
      const tOut = smooth(unit((p - 0.04 - delay) / window));
      const tIn = smooth(unit((p - 0.04 - delay - profile.handoff) / window));
      const side = index % 2 === 0 ? 1 : -1;
      // Direction d'écartement : depuis le centre de la forme sortante.
      const away = fromWorld[index].clone().sub(centre);
      away.y *= 0.4;
      if (away.lengthSq() < 1e-4)
        away.set(Math.cos(index * 2.4), 0.3, Math.sin(index * 2.4));
      away.normalize();
      if (moveFrom && from.parent && !movedFrom.has(from)) {
        movedFrom.add(from);
        this.remember(from);
        const lift = Math.sin(Math.PI * tOut);
        from.position.lerp(
          from.parent.worldToLocal(toWorld[index].clone()),
          tOut
        );
        from.position.copy(
          offset(
            from.parent,
            from.position,
            away
              .clone()
              .multiplyScalar(profile.burst * lift)
              .add(new Vector3(0, profile.arc * lift, 0))
          )
        );
        from.scale.multiplyScalar(1 + (end - 1) * tOut);
        from.rotation.y += tOut * spin;
        from.rotation.x += Math.sin(Math.PI * tOut) * profile.tumble * side;
        from.rotation.z += tOut * profile.tumble * 0.5 * -side;
      }
      if (to.parent && !movedTo.has(to)) {
        movedTo.add(to);
        this.remember(to);
        const start = to.parent.worldToLocal(fromWorld[index].clone());
        to.position.lerp(start, 1 - tIn);
        const settle = Math.sin(Math.PI * tIn);
        to.position.copy(
          offset(
            to.parent,
            to.position,
            away
              .clone()
              .multiplyScalar(-profile.burst * 0.7 * settle)
              .add(new Vector3(0, profile.arc * 0.6 * settle, 0))
          )
        );
        to.scale.multiplyScalar(begin + (1 - begin) * tIn);
        to.rotation.y -= (1 - tIn) * spin;
        to.rotation.x -= (1 - tIn) * (1 - tIn) * profile.tumble * side;
        to.rotation.z += (1 - tIn) * profile.tumble * 0.5 * side;
      }
    });
  }

  /** Part de visibilité d'une forme : la plus opaque de ses matières, rapportée à sa base. */
  private featureAppear(scene: VisualScene): number {
    const feature = this.features.get(scene);
    if (!feature) return 1;
    let best = 0;
    feature.materials.forEach((material, index) => {
      if (feature.opacities[index] > 0)
        best = Math.max(best, material.opacity / feature.opacities[index]);
    });
    return clamp01(best);
  }

  private collectCraftedNode = (object: Object3D): void => {
    if (!/_(pivot|spin)$/.test(object.name)) return;
    this.craftedNodes.set(object.name, object);
    this.craftedBase.set(object.name, object.position.clone());
  };

  private loadLudoraDice(): void {
    this.loadCraftedFeature(
      '/models/ludora_dice.glb',
      'ludora',
      this.collectCraftedNode,
      (root) =>
        this.explorationRig.installProduct('ludora', root, [
          this.craftedNodes.get('DICE__die_pivot'),
          this.craftedNodes.get('DICE__tile_1_pivot'),
          this.craftedNodes.get('DICE__tile_4_pivot'),
        ])
    );
  }

  private updateLudoraDice(time: number, appear: number): void {
    const group = this.features.get('ludora')?.group;
    const die = this.craftedNodes.get('DICE__die_pivot');
    const board = this.craftedNodes.get('DICE__board_pivot');
    if (!group || !die || !board) return;
    group.scale.setScalar((this.compact ? 1.25 : 1.12) * (0.7 + 0.3 * appear));
    group.position.y = this.compact ? 0.3 : 0;
    group.rotation.set(0.42, -0.35, 0);
    // Le dé ancien roule en arrivant, puis se pose sur une lente rotation.
    const tumble = (1 - appear) * Math.PI * 2.5;
    die.rotation.set(
      0.12 + tumble + Math.sin(time * 0.22) * 0.06,
      0.25 + tumble + Math.sin(time * 0.18) * 0.12,
      0.08
    );
    die.position.y = Math.sin(time * 0.65) * 0.018;
    // Les tuiles du plateau viennent se placer en couronne autour du dé.
    board.rotation.y = Math.sin(time * 0.18) * 0.035 - (1 - appear) * 1.6;
    for (let k = 1; k <= 6; k += 1) {
      const tile = this.craftedNodes.get(`DICE__tile_${k}_pivot`);
      const base = this.craftedBase.get(`DICE__tile_${k}_pivot`);
      if (!tile || !base) continue;
      const spread = 1 + (1 - appear) * (0.4 + k * 0.05);
      tile.position.set(
        base.x * spread,
        base.y + Math.sin(time * 0.65 + k) * 0.008,
        base.z * spread
      );
      const projection = this.state?.sculpture;
      if (projection?.scene === 'ludora' && this.state?.scene === 'ludora') {
        const version = projection.versions[1];
        die.rotation.set(
          0.12,
          0.25 + (version * Math.PI) / 3,
          projection.rejected ? -0.32 : 0.08
        );
        die.position.y = projection.phase === 'accepted' ? 0.22 : 0;
        board.rotation.y = 0;
        // Modules à un et quatre points : copies A/B. Le dé représente l'autorité.
        if (k === 1 || k === 4) {
          const peer = k === 1 ? 0 : 2;
          const busy = projection.busy[k === 1 ? 0 : 1];
          const behind = projection.versions[peer] !== version;
          const radial = busy ? 0.72 : behind ? 1.18 : 1;
          tile.position.set(
            base.x * radial,
            base.y + (busy ? 0.45 : behind ? 0.24 : 0),
            base.z * radial
          );
          tile.rotation.y = projection.rejected && busy ? -0.28 : 0;
        }
      } else tile.rotation.y = 0;
    }
  }

  private loadMagnotesGrimoire(): void {
    this.loadCraftedFeature(
      '/models/magnotes_grimoire.glb',
      'magnotes',
      this.collectCraftedNode,
      (root) =>
        this.explorationRig.installProduct(
          'magnotes',
          root,
          [1, 2, 3].map((index) =>
            this.craftedNodes.get(`NOTE__0${index}_pivot`)
          )
        )
    );
  }

  private updateMagnotesGrimoire(time: number, appear: number): void {
    const group = this.features.get('magnotes')?.group;
    const book = this.craftedNodes.get('BOOK__book_pivot');
    if (!group || !book) return;
    group.scale.setScalar((this.compact ? 1.2 : 1.04) * (0.75 + 0.25 * appear));
    group.position.y = this.compact ? 0.3 : 0;
    // Le registre vivant se décale de la lampe : les fiches hautes restent entières.
    group.position.x =
      this.compact && this.state?.sculpture?.scene === 'magnotes' ? 0.8 : 0;
    group.rotation.set(0.42, 0.28, 0);
    book.position.y =
      (this.craftedBase.get('BOOK__book_pivot')?.y ?? 0) +
      Math.sin(time * 0.5) * 0.015;
    // Les mêmes fiches passent du placement libre à un registre aligné, au scroll.
    const order = magnotesOrganization(
      this.state?.scene,
      this.state?.sceneProgress ?? 0,
      this.reduced
    );
    for (let k = 0; k < 6; k += 1) {
      const note = this.craftedNodes.get(`NOTE__0${k + 1}_pivot`);
      if (!note) continue;
      const column = k % 3;
      const row = Math.floor(k / 3);
      const settle = smooth(appear * 1.4 - k * 0.07);
      const tx = (column - 1) * 0.7 + (1 - order) * (row ? 0.14 : -0.08);
      const ty =
        0.08 +
        row * 0.55 +
        (1 - order) * Math.sin(k * 1.7) * 0.12 +
        Math.sin(time * 0.55 + k * 1.3) * 0.012;
      note.position.set(
        tx * settle,
        -0.6 + (ty + 0.6) * settle,
        0.1 + row * 0.12 + (1 - settle) * 0.2
      );
      note.rotation.set(
        0,
        (1 - settle) * 1.4,
        (column - 1) * -0.12 * settle * (1 - order)
      );
      note.scale.setScalar(0.4 + 0.6 * settle);
      const projection = this.state?.sculpture;
      if (
        projection?.scene === 'magnotes' &&
        this.state?.scene === 'magnotes'
      ) {
        if (k < 3) {
          const data = projection.notes[k];
          note.position.set(data.x, data.y, 0.2 + data.z);
          note.rotation.set(
            projection.view === 'timeline' ? -0.35 : 0,
            projection.view === 'kanban' ? -0.2 : 0,
            0
          );
          note.scale.setScalar(1);
        } else {
          // Trois fiches seulement sont des notes ; les autres restent décoratives.
          note.position.set((k - 4) * 0.4, -0.42, -0.08);
          note.scale.setScalar(0.4);
        }
      }
    }
  }

  private loadStudiesArtifacts(): void {
    this.loadCraftedFeature(
      '/models/studies_artifacts.glb',
      'studies',
      this.collectCraftedNode,
      (root) => {
        // Quatre bons métalliques : seule géométrie ajoutée, matériau déjà qualifié.
        const material = this.features.get('studies')?.materials[0];
        if (!material) return;
        const geometry = new BoxGeometry(0.7, 0.48, 0.055);
        for (let index = 0; index < 4; index++) {
          const ticket = new Mesh(geometry, material);
          ticket.name = `AIGEN__ticket_${index + 1}`;
          ticket.layers.set(2);
          ticket.visible = false;
          root.add(ticket);
          this.executionTickets.push(ticket);
        }
      }
    );
  }

  private updateStudiesArtifacts(time: number, appear: number): void {
    const group = this.features.get('studies')?.group;
    const eye = this.craftedNodes.get('EYE__eye_pivot');
    const gimbal = this.craftedNodes.get('EYE__gimbal_spin');
    const lens = this.craftedNodes.get('LENS__lens_pivot');
    if (!group || !eye || !gimbal || !lens) return;
    const projection = this.state?.sculpture;
    const live =
      projection?.scene === 'studies' && this.state?.scene === 'studies'
        ? projection
        : undefined;
    eye.visible = !live || live.kind === 'siteguardian';
    // Parcours modulaire : AIGen a sa propre sculpture, la lentille du GLB ne reste pas à côté de l'œil de SiteGuardian.
    lens.visible = !SOLUTIONS_MODULAR && (!live || live.kind === 'aigen');
    eye.position.copy(this.craftedBase.get(eye.name)!);
    lens.position.copy(this.craftedBase.get(lens.name)!);
    if (live?.kind === 'aigen') lens.position.set(0, 0.15, 0);
    if (live?.kind === 'siteguardian' || SOLUTIONS_MODULAR)
      eye.position.set(0, 0, 0);
    const displayScale = this.compact
      ? innerHeight > innerWidth
        ? 0.86
        : 0.66
      : 0.85;
    // Parcours modulaire : la matière des études remplace l'œil, qui ne reparaît jamais.
    const reveal = SOLUTIONS_MODULAR ? 0 : 1;
    group.scale.setScalar(
      (live || SOLUTIONS_MODULAR ? (this.compact ? 1.08 : 1.3) : displayScale) *
        (0.75 + 0.25 * appear) *
        Math.max(1e-4, reveal)
    );
    group.rotation.set(-0.05, 0.2, 0);
    // L'œil balaie lentement la scène ; l'anneau de veille tourne autour.
    eye.rotation.set(
      Math.sin(time * 0.6) * 0.12,
      Math.sin(time * 0.4) * 0.35 + (1 - appear) * 1.2,
      0
    );
    gimbal.rotation.set(0, time * 0.5 + (1 - appear) * 3, 0);
    lens.rotation.set(
      Math.sin(time * 0.5) * 0.1,
      -0.25 + Math.sin(time * 0.35) * 0.3 - (1 - appear) * 1.2,
      Math.sin(time * 0.3) * 0.08
    );
    if (live?.kind === 'aigen') {
      const task = live.tasks.find((item) => item.id === live.active);
      // Le fût se déploie avec les paliers autoritaires, sans horloge de simulation.
      lens.rotation.set(-0.16, 0.85 + (task?.progress ?? 0) * 0.006, -0.12);
      lens.scale.setScalar(task ? 1 + task.progress * 0.002 : 1);
    } else lens.scale.setScalar(1);
    this.executionTickets.forEach((ticket, index) => {
      const task = live?.kind === 'aigen' ? live.tasks[index] : undefined;
      ticket.visible = Boolean(task);
      if (!task) return;
      const queued = task.state === 'queued';
      const running = task.state === 'running';
      const failed = task.state === 'failed';
      const cancelled = task.state === 'cancelled';
      ticket.position.set(
        queued ? -1.1 : running ? 0.55 : 1.15,
        queued
          ? 0.25 - index * 0.42
          : running
            ? -0.25 + task.progress * 0.003
            : 0.25 - index * 0.42,
        running ? 0.65 : 0.1
      );
      ticket.rotation.set(
        cancelled ? 1.3 : -0.12,
        failed ? -0.8 : 0.18,
        failed ? -0.5 : cancelled ? 0.7 : 0
      );
      ticket.scale.setScalar(running ? 1.15 : cancelled ? 0.65 : 1);
    });
    if (live?.kind === 'siteguardian') {
      const data = live.diagnostic;
      const latest = data.history[data.history.length - 1];
      const failure = Math.min(1, data.failures / data.thresholds.failure);
      const recovery = Math.min(1, data.successes / data.thresholds.recovery);
      // L'œil se détourne à l'incident, puis revient ; la rechute garde le même identifiant.
      eye.rotation.set(
        data.state === 'recovering' ? -0.25 * (1 - recovery) : failure * 0.32,
        data.state === 'incident'
          ? -0.65
          : data.state === 'suspected'
            ? 0.3
            : 0,
        latest?.event === 'relapse' ? -0.28 : 0
      );
      gimbal.rotation.set(
        0,
        failure * 1.2 - recovery * 0.8,
        data.state === 'operational' ? 0 : 0.45
      );
    }
  }

  private loadContactLetter(): void {
    this.loadCraftedFeature(
      '/models/contact_letter.glb',
      'contact',
      this.collectCraftedNode,
      (root) => {
        this.explorationRig.installLetter(root);
        window.dispatchEvent(new Event('object-exploration-ready'));
      }
    );
  }

  private updateContactLetter(time: number, appear: number): void {
    const group = this.features.get('contact')?.group;
    const letter = this.craftedNodes.get('LETTER__letter_pivot');
    if (!group || !letter) return;
    const short = this.compact && this.canvas.clientHeight <= 520;
    const displayScale = short ? 2.92 : this.compact ? 1.55 : 1.62;
    group.scale.setScalar(
      displayScale * (1 - 0.12 * this.contactOffset) * (0.75 + 0.25 * appear)
    );
    // La lettre trouve sa place à droite du texte en paysage et sous la
    // suspension sur les autres écrans. La lampe garde son point d'attache.
    group.position.x = short ? 2.45 * appear : 0;
    group.position.y = (short ? -1.05 : this.compact ? 0.37 : 0.72) * appear;
    group.rotation.set(-0.09, 0.34, 0.025);
    // La lettre se retourne en arrivant puis flotte, sceau tourné vers le visiteur.
    letter.rotation.set(
      Math.sin(time * 0.6) * 0.05,
      Math.sin(time * 0.4) * 0.12 +
        (this.state?.cinematic &&
        !this.reduced &&
        this.animated &&
        this.state.studiesContactProgress > 0 &&
        this.state.studiesContactProgress < 1
          ? 0
          : (1 - appear) * Math.PI),
      Math.sin(time * 0.5) * 0.03
    );
    letter.position.y = Math.sin(time * 0.8) * 0.06;
  }

  private updateSolutionsMonolith(time: number, visibility: number): void {
    const group = this.features.get('solutions')?.group;
    if (!group || this.solutionsMonolithPivots.length !== 4) return;
    // Sur téléphone, la tour tient en entier entre la lampe et le titre.
    const phone = innerWidth <= 600;
    group.scale.setScalar(
      (this.compact ? (phone ? 0.95 : 0.84) : 1.05) * (0.8 + 0.2 * visibility)
    );
    // Dégager la pièce du texte sur téléphone et sous le texte sur tablette.
    group.position.y = this.compact ? (phone ? 0.5 : -0.45) : 0;
    group.rotation.set(
      -0.08,
      0.5 + (this.reduced ? 0 : Math.sin(time * 0.4) * 0.18),
      0
    );
    // Les quatre blocs lévitent à des rythmes distincts : une offre chacun.
    this.solutionsMonolithPivots.forEach((pivot, index) => {
      const base = this.solutionsMonolithBase[index];
      const lift = this.reduced ? 0 : Math.sin(time * 0.9 + index * 1.7) * 0.05;
      const spread = 0.12 * (index - 1.5) * -1;
      pivot.position.set(base.x, base.y, base.z + lift - spread * 0.4);
    });
  }

  private loadStackCube(): void {
    this.enqueueGlb('/models/stack_cube.glb', (asset) => {
      if (this.destroyed) return;
      const pivots: Object3D[] = [];
      asset.scene.traverse((object) => {
        if (/CUBE__0[1-4]_[a-z]+_pivot/.test(object.name)) pivots.push(object);
        if (/CUBE__core_(glass|crystal)$/.test(object.name))
          this.stackCubeCore.push(object);
        if (/CUBE__core_ring_\d$/.test(object.name))
          this.stackCubeRings.push({
            object,
            base: new Euler().setFromQuaternion(object.quaternion),
          });
        object.layers.set(2);
        if (!(object instanceof Mesh)) return;
        object.castShadow = false;
        object.receiveShadow = true;
        const meshMaterials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        meshMaterials.forEach((material) => {
          if (!(material instanceof MeshStandardMaterial)) return;
          material.envMap = this.metalReflection?.texture ?? null;
          material.envMapIntensity = 0.9;
          if (material.name.includes('titanium')) {
            // Métal brossé : stries et micro-entailles de la carte d'identité.
            material.color.set('#77848e');
            material.metalness = 1;
            material.envMapIntensity = 0.85;
            material.roughnessMap = this.identityRoughness;
            material.bumpMap = this.identityRoughness;
            material.bumpScale = 0.03;
            material.roughness = 0.54;
          }
          if (material.name.includes('rune')) {
            // L'émission forte du GLB brûle les couleurs : on la ramène à l'accent.
            material.emissiveIntensity = 0.5;
            material.envMapIntensity = 0.2;
          }
          if (material.name.includes('brass')) material.envMapIntensity = 0.6;
          if (material.name.includes('graphite')) {
            material.color.set('#0b1118');
            material.roughness = 0.5;
          }
          if (material.name.includes('core glass')) {
            material.transparent = true;
            material.opacity = 0.2;
            material.depthWrite = false;
            material.envMapIntensity = 1.4;
          }
          if (material.name.includes('core crystal')) {
            // L'émission du GLB sature en blanc sous le tone mapping.
            material.color.set('#2f7fc4');
            material.emissive.set('#3b9dff');
            material.emissiveIntensity = 0.66;
            material.envMapIntensity = 0;
          }
          material.needsUpdate = true;
        });
      });
      if (pivots.length !== 4) return;
      pivots.sort((a, b) => a.name.localeCompare(b.name));
      this.stackCubePivots.push(...pivots);
      this.explorationRig.installCube(asset.scene, pivots);
      asset.scene.visible = false;
      this.stackCube = asset.scene;
      this.stackCubeSparks = this.createSparks();
      asset.scene.add(this.stackCubeSparks);
      this.medallion.add(asset.scene);
      this.render(0);
      window.dispatchEvent(new Event('object-exploration-ready'));
    });
  }

  /**
   * Horloge éclatée → cube-puzzle. `burst` écarte les pièces de l'horloge,
   * `change` les remplace par les modules du cube (même quadrant, même famille),
   * `presence` referme le cube quand le récit passe à Solutions.
   */
  private updateStackAssembly(
    burst: number,
    change: number,
    presence: number,
    time: number
  ): void {
    if (this.clockBreakPivots.length !== 4) return;
    const unfold = smooth(burst);
    const clockGroup = this.features.get('stack')?.group;
    clockGroup?.scale.setScalar(0.705 + unfold * 0.08);
    if (clockGroup) clockGroup.visible = change < 0.999 && presence > 0.002;
    this.clockBreakPivots.forEach((pivot, index) => {
      const [x, y, z, tilt] = CLOCK_BREAK_OFFSETS[index];
      pivot.position.set(x * unfold, y * unfold, z * unfold);
      pivot.rotation.set(
        (index % 2 === 0 ? 1 : -1) * unfold * 0.22,
        (index === 3 ? -0.95 : index < 2 ? 0.4 : -0.4) * unfold,
        tilt * unfold + change * (index % 2 === 0 ? 1.2 : -1.2)
      );
      pivot.scale.setScalar((1 - unfold * 0.3) * (1 - change));
    });
    if (this.clockBreakMechanism)
      this.clockBreakMechanism.position.z = unfold * 0.72;

    const cube = this.stackCube;
    if (!cube) return;
    const visible = change > 0.002 && presence > 0.002;
    cube.visible = visible;
    if (!visible) return;
    const scale = this.compact ? 0.74 : 0.88;
    cube.scale.setScalar(scale);
    cube.rotation.set(
      -0.24,
      0.52 + (this.reduced ? 0 : Math.sin(time * 0.5) * 0.12) + (1 - presence),
      -0.08 * presence
    );
    const clockScale = clockGroup?.scale.x ?? 0.78;
    this.stackCubePivots.forEach((pivot, index) => {
      const [cx, cz] = CUBE_CENTERS[index];
      const open = 1 + 0.62 * presence;
      const from = this.clockBreakPivots[index].position;
      const startX = (from.x * clockScale) / scale;
      const startY = (from.y * clockScale) / scale;
      pivot.position.set(
        startX + (cx * open - startX) * change,
        startY + (cz * open - startY) * change,
        (index === 0 || index === 3 ? 0.18 : -0.18) * change * presence
      );
      pivot.scale.setScalar(change * presence);
    });
    const glow = change * presence * (1 + 0.5 * Math.sin(Math.PI * change));
    this.stackCubeCore.forEach((object) => object.scale.setScalar(glow));
    this.stackCubeRings.forEach(({ object, base }, index) => {
      object.scale.setScalar(glow);
      const speed = 0.35 + index * 0.18;
      object.rotation.set(
        base.x + time * speed,
        base.y + time * speed * 0.6,
        base.z - time * speed * 0.4
      );
    });
    if (this.stackCubeSparks) {
      this.stackCubeSparks.rotation.y = time * 0.12;
      this.stackCubeSparks.rotation.x = Math.sin(time * 0.2) * 0.1;
      (this.stackCubeSparks.material as PointsMaterial).opacity =
        0.9 * change * presence;
    }
  }

  /** Étincelles en suspension autour du cube : la touche magique. */
  private createSparks(): Points {
    const count = 90;
    const positions = new Float32Array(count * 3);
    let seed = 7;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < count; i += 1) {
      const radius = 1.15 + random() * 1.1;
      const theta = random() * TAU;
      const phi = Math.acos(2 * random() - 1);
      positions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = radius * Math.cos(phi) * 0.9;
      positions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    const sparks = new Points(
      geometry,
      new PointsMaterial({
        color: '#9fd8ff',
        size: 0.035,
        transparent: true,
        opacity: 0,
        blending: AdditiveBlending,
        depthWrite: false,
      })
    );
    sparks.layers.set(2);
    return sparks;
  }

  private buildRibbonFeature(
    scene: VisualScene,
    counts: readonly number[],
    closed: boolean,
    glowColor: string,
    metalColor: string
  ): void {
    const group = new Group();
    const materials: Feature['materials'] = [];
    let start = 0;
    for (const count of counts) {
      const points = Array.from({ length: count }, (_, index) =>
        this.pointFor(scene, start + index, 0.5, 0)
      );
      start += count;
      const curve = new CatmullRomCurve3(points, closed, 'centripetal');
      const segments = closed ? 64 : 48;
      const glow = new MeshBasicMaterial({
        color: glowColor,
        transparent: true,
        opacity: 0.11,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const metal = new MeshStandardMaterial({
        color: metalColor,
        emissive: glowColor,
        emissiveIntensity: 0.65,
        metalness: 0.64,
        roughness: 0.24,
        transparent: true,
        opacity: 0.9,
      });
      group.add(
        new Mesh(new TubeGeometry(curve, segments, 0.2, 8, closed), glow),
        new Mesh(new TubeGeometry(curve, segments, 0.105, 10, closed), metal)
      );
      materials.push(glow, metal);
    }
    this.addFeature(scene, group, materials);
  }

  private addFeature(
    scene: VisualScene,
    group: Group,
    materials: Feature['materials'],
    partIndices = materials.map((_, index) => index)
  ): void {
    group.visible = false;
    this.medallionContent.add(group);
    materials.forEach((material) => {
      if (this.legacyMorphEnabled && material instanceof MeshStandardMaterial)
        this.attachLiquidMask(material, scene === 'identity');
    });
    this.features.set(scene, {
      group,
      materials,
      opacities: materials.map((material) => material.opacity),
      partIndices,
    });
  }

  private attachLiquidMask(
    material: MeshStandardMaterial,
    cohesive = false,
    clock = false
  ): void {
    if (this.liquidReveals.has(material)) return;
    const reveal = { value: 1 };
    this.liquidReveals.set(material, reveal);
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uLiquidReveal = reveal;
      if (clock) {
        shader.uniforms.uClockMelt = this.clockMelt;
        shader.uniforms.uClockMorph = this.clockMorph;
        shader.uniforms.uClockDirect = this.clockDirect;
      }
      shader.vertexShader = shader.vertexShader.replace(
        'void main() {',
        `uniform float uLiquidReveal;
         ${clock ? 'uniform float uClockMelt;\nuniform float uClockMorph;\nuniform float uClockDirect;\nattribute vec3 aClockTarget;\nattribute vec3 aClockBridgeTarget;\nattribute vec3 aClockDirectTarget;' : ''}
         varying vec3 vLiquidWorld;
         void main() {`
      );
      if (clock) {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
           float wetNormal = sin(3.14159265 * uClockMorph) * 0.68;
           objectNormal = normalize(mix(
             objectNormal,
             normalize(vec3(position.x * 0.14, 0.55 + position.y * 0.08, 0.82)),
             wetNormal
           ));`
        );
      }
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         ${
           clock
             ? `vec3 agShape = mix(position, aClockBridgeTarget,
           smoothstep(0.0, 0.5, uClockMorph));
         agShape = mix(agShape, aClockTarget,
           smoothstep(0.66, 0.98, uClockMorph));
         vec3 directShape = mix(position, aClockBridgeTarget,
           smoothstep(0.0, 0.48, uClockMorph));
         directShape = mix(directShape, aClockDirectTarget,
           smoothstep(0.6, 0.98, uClockMorph));
         transformed = mix(agShape, directShape, uClockDirect);
         float fluid = mix(0.5, 1.0, uClockDirect)
           * sin(3.14159265 * uClockMorph);
         transformed.x += sin(position.y * 5.2 + position.z * 3.1 + uClockMorph * 8.0)
           * fluid * 0.035;
         transformed.y += cos(position.x * 4.8 - position.z * 2.4 - uClockMorph * 7.0)
           * fluid * 0.03;
         transformed.z += sin(position.x * 5.1 + position.y * 4.3 + uClockMorph * 6.0)
           * fluid * 0.025;
         transformed.x += sin(position.y * 4.5 + position.x * 2.4)
           * uClockMelt * 0.09;
         transformed.y += cos(position.x * 4.2 - position.y * 2.8)
           * uClockMelt * 0.07;
         transformed += normal * sin(position.x * 7.0 + position.y * 5.0)
           * uClockMelt * 0.06;`
             : ''
         }
         vLiquidWorld = (modelMatrix * vec4(${clock ? 'transformed' : 'position'}, 1.0)).xyz;
         float meltLine = clamp(
           0.5 + vLiquidWorld.y * ${cohesive ? '0.15' : '0.13'}
             + sin(vLiquidWorld.x * ${cohesive ? '1.35' : '2.8'} + vLiquidWorld.y * ${cohesive ? '0.35' : '1.6'}) * ${cohesive ? '0.055' : '0.13'},
           0.04, 0.96
         );
         float transitionActive = step(0.005, uLiquidReveal)
           * (1.0 - step(0.995, uLiquidReveal));
         float meltBand = transitionActive
           * (1.0 - smoothstep(0.0, 0.18, abs(uLiquidReveal - meltLine)));
         transformed.x += sin(vLiquidWorld.y * 4.0 + vLiquidWorld.x * 1.8)
           * meltBand * 0.12;
         transformed.y -= meltBand * 0.1;`
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        'void main() {',
        'uniform float uLiquidReveal;\nvarying vec3 vLiquidWorld;\nfloat liquidEdge;\nvoid main() {'
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <alphatest_fragment>',
        `#include <alphatest_fragment>
         liquidEdge = clamp(
           0.5 + vLiquidWorld.y * ${cohesive ? '0.15' : '0.13'}
             + sin(vLiquidWorld.x * ${cohesive ? '1.35' : '2.8'} + vLiquidWorld.y * ${cohesive ? '0.35' : '1.6'}) * ${cohesive ? '0.055' : '0.13'}
             + sin(vLiquidWorld.x * 5.4 - vLiquidWorld.y * 3.2) * ${cohesive ? '0.012' : '0.045'},
           0.04, 0.96
         );
         if (uLiquidReveal < ${clock ? '1.0 - liquidEdge' : 'liquidEdge'}) discard;`
      );
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <dithering_fragment>',
        `float wetEdge = (1.0 - smoothstep(0.0, 0.07, uLiquidReveal - ${clock ? '(1.0 - liquidEdge)' : 'liquidEdge'}))
           * (1.0 - step(0.995, uLiquidReveal));
         gl_FragColor.rgb += vec3(0.13, 0.21, 0.26) * wetEdge;
         #include <dithering_fragment>`
      );
    };
  }

  private prepareClockMorph(root: Object3D): void {
    root.updateMatrixWorld(true);
    root.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const positions = object.geometry.getAttribute('position');
      if (!positions) return;
      const indices = CLOCK_STROKE_MESHES[object.name];
      const curve = indices
        ? new CatmullRomCurve3(
            indices.map((index) => {
              const [x, y] = IDENTITY_POINTS[index];
              return new Vector3(x, y, 0);
            }),
            true,
            'centripetal'
          )
        : null;
      const target = new Float32Array(positions.count * 3);
      const bridgeTarget = new Float32Array(positions.count * 3);
      const directTarget = new Float32Array(positions.count * 3);
      const lane =
        object.name.startsWith('Case') ||
        object.name === 'Bezel__outer_polished_edge'
          ? 0
          : object.name.startsWith('Dial') ||
              object.name === 'Bezel__cyan_inner_lip'
            ? 1
            : 2;
      const laneStart = [0, 7, 12][lane];
      const laneCount = [7, 5, 12][lane];
      const directCurve = new CatmullRomCurve3(
        Array.from({ length: laneCount }, (_, index) =>
          this.pointFor('stack', laneStart + index, 0.5, 0)
        ),
        false,
        'centripetal'
      );
      const agCurve = new CatmullRomCurve3(
        IDENTITY_STROKES[lane === 2 ? 3 : lane].map((index) => {
          const [x, y] = IDENTITY_POINTS[index];
          return new Vector3(x, y, 0);
        }),
        false,
        'centripetal'
      );
      const source = new Vector3();
      const clockPoint = new Vector3();
      const strokePoint = new Vector3();
      const tangent = new Vector3();
      const directPoint = new Vector3();
      const bridgePoint = new Vector3();
      const inverse = object.matrixWorld.clone().invert();
      const centerZ = object.getWorldPosition(new Vector3()).z;
      const radius =
        object.name === 'Bezel__outer_polished_edge'
          ? 1.82
          : object.name === 'Bezel__cyan_inner_lip'
            ? 1.69
            : 1.5;
      for (let index = 0; index < positions.count; index += 1) {
        source.fromBufferAttribute(positions, index);
        strokePoint.copy(source);
        clockPoint.copy(source).applyMatrix4(object.matrixWorld);
        const distance = Math.hypot(clockPoint.x, clockPoint.y);
        const lowerEdge = Math.max(0, -clockPoint.y / 1.9) ** 3;
        const drip =
          lowerEdge * (0.2 + 0.16 * Math.sin(clockPoint.x * 3.8) ** 2);
        bridgePoint.set(
          clockPoint.x * 0.78 + 0.055 * Math.sin(clockPoint.y * 2.5),
          clockPoint.y * 0.73 - drip,
          0.2 +
            0.24 * Math.max(0, 1 - (distance / 2.1) ** 2) +
            0.12 * Math.sin(clockPoint.x * 3.2) * Math.cos(clockPoint.y * 2.6) +
            (clockPoint.z - centerZ) * 0.48
        );
        bridgePoint.applyMatrix4(inverse);
        const turn = (Math.atan2(clockPoint.y, clockPoint.x) + Math.PI) / TAU;
        const travel = (1 - Math.cos(turn * TAU)) * 0.5;
        directCurve.getPoint(travel, directPoint);
        directCurve.getTangent(travel, tangent).normalize();
        const radialOffset = Math.hypot(clockPoint.x, clockPoint.y) - radius;
        directPoint.x -= tangent.y * radialOffset * 0.22;
        directPoint.y += tangent.x * radialOffset * 0.22;
        directPoint.z += (clockPoint.z - centerZ) * 0.35;
        directPoint.applyMatrix4(inverse);
        if (curve) {
          curve.getPoint(turn, strokePoint);
          curve.getTangent(turn, tangent).normalize();
          const edge = (Math.hypot(clockPoint.x, clockPoint.y) - radius) * 1.5;
          strokePoint.x -= tangent.y * edge;
          strokePoint.y += tangent.x * edge;
          strokePoint.z =
            (object.name === 'Bezel__cyan_inner_lip' ? 0.45 : 0.24) +
            (clockPoint.z - centerZ) * 0.7;
          strokePoint.applyMatrix4(inverse);
        } else {
          agCurve.getPoint(travel, strokePoint);
          agCurve.getTangent(travel, tangent).normalize();
          strokePoint.x -= tangent.y * radialOffset * 0.22;
          strokePoint.y += tangent.x * radialOffset * 0.22;
          strokePoint.z = 0.25 + (clockPoint.z - centerZ) * 0.35;
          strokePoint.applyMatrix4(inverse);
        }
        strokePoint.toArray(target, index * 3);
        bridgePoint.toArray(bridgeTarget, index * 3);
        directPoint.toArray(directTarget, index * 3);
      }
      object.geometry.setAttribute(
        'aClockTarget',
        new Float32BufferAttribute(target, 3)
      );
      object.geometry.setAttribute(
        'aClockBridgeTarget',
        new Float32BufferAttribute(bridgeTarget, 3)
      );
      object.geometry.setAttribute(
        'aClockDirectTarget',
        new Float32BufferAttribute(directTarget, 3)
      );
      if (
        curve ||
        object.name === 'Case__cobalt_body' ||
        object.name === 'Dial__recessed_enamel'
      ) {
        const original = object.material;
        object.material = Array.isArray(original)
          ? original.map((material) => material.clone())
          : original.clone();
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        materials.forEach((material) => {
          if (!(material instanceof MeshStandardMaterial)) return;
          material.side = DoubleSide;
          this.clockMorphMaterials.add(material);
          this.clockMorphColors.set(material, {
            start: material.color.clone(),
            end: new Color(
              object.name === 'Bezel__cyan_inner_lip' ? '#95bcd4' : '#b4d0df'
            ),
          });
        });
      }
    });
  }

  private buildClock(): void {
    this.clock.visible = false;
    this.clock.scale.setScalar(0.705);
    // La suspension garde un pivot au plafond pour une interaction future.
    this.lampSwing.name = 'LAMP_SWING_RUNTIME';
    this.lampSwing.visible = false;
    this.scene.add(this.lampSwing);
    // Le point d'éclairage du musée conserve la pose et les ombres historiques.
    // Le halo et la diffusion visible partent de la nouvelle bobine.
    const filamentCenter = new Vector3(0, -1.378, 0);
    this.bulbLight.position.set(0, -1.69, 0);
    this.bulbLight.layers.set(1);
    this.bulbLight.layers.enable(0);
    // L'ampoule garde le calque de la lampe ; le modelé latéral partage celui
    // des sculptures. L'inventaire des lumières ne change pas.
    this.bulbLight.castShadow = true;
    this.bulbLight.shadow.camera.near = 0.08;
    this.bulbLight.shadow.camera.far = 9;
    this.bulbLight.shadow.bias = -0.0005;
    this.bulbLight.shadow.normalBias = 0.012;
    this.bulbLight.shadow.radius = 2;
    this.lampSwing.add(this.bulbLight);
    // Le même réflecteur éclaire le cadran et les formes qui lui succèdent.
    this.reflectorBounce.position.set(0, -1.33, 0);
    this.reflectorBounce.target.position.set(0, -4.02, 0);
    this.reflectorBounce.layers.set(2);
    this.reflectorBounce.layers.enable(0);
    this.lampSwing.add(this.reflectorBounce, this.reflectorBounce.target);
    this.filamentGlow.position.copy(filamentCenter);
    this.filamentGlow.scale.set(0.32, 0.32, 1);
    this.filamentGlow.layers.set(1);
    this.lampSwing.add(this.filamentGlow);
    // Faisceau visible sous le réflecteur : la lampe éclaire l'atelier.
    this.lightShaft.mesh.position.copy(filamentCenter);
    this.lightShaft.mesh.layers.set(1);
    this.lampSwing.add(this.lightShaft.mesh);
    this.loadHeroGlb('/models/lamp.glb', (asset) => {
      if (this.destroyed) return;
      const materials = new Set<MeshStandardMaterial>();
      asset.scene.traverse((object) => {
        object.layers.set(1);
        if (!(object instanceof Mesh)) return;
        object.receiveShadow = true;
        // Le chargeur glTF conserve ici le nom Blender complet.
        const name: unknown = object.userData.name;
        if (
          name === 'Bulb / clear glass envelope' ||
          name === 'Bulb / glass stem'
        ) {
          object.receiveShadow = false;
          const glass = object.material;
          if (glass instanceof MeshPhysicalMaterial) {
            // Le GLB donne le profil et l'IOR. En temps réel, la paroi est
            // transparente au centre et accroche le reflet aux angles rasants.
            glass.transmission = 0;
            glass.thickness = 0;
            glass.transparent = true;
            glass.depthWrite = false;
            glass.opacity = name === 'Bulb / glass stem' ? 0.24 : 0.044;
            if (name === 'Bulb / clear glass envelope') {
              glass.onBeforeCompile = (shader) => {
                shader.fragmentShader = shader.fragmentShader.replace(
                  '#include <opaque_fragment>',
                  `#include <opaque_fragment>
                  float glassRim = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
                  gl_FragColor.a += 0.38 * pow(glassRim, 2.5);`
                );
              };
            }
          }
        }
        if (name === 'Filament / glowing coil') {
          const filament = object.material;
          if (filament instanceof MeshStandardMaterial) {
            this.filamentMaterial = filament;
            filament.emissive.set('#ffc48a');
          }
        }
        const meshMaterials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        meshMaterials.forEach((material) => {
          if (material instanceof MeshStandardMaterial) materials.add(material);
        });
      });
      materials.forEach((material) => {
        material.envMap = this.metalReflection?.texture ?? null;
        material.envMapIntensity = /enamel|glass|brass/.test(material.name)
          ? 0.84
          : 0.28;
        const lampPart = material.name.toLowerCase();
        if (lampPart.includes('porcelain reflector')) {
          // La porcelaine garde son albédo ivoire ; le lobe du filament et
          // l'épaule locale remplacent l'atténuation uniforme précédente.
          material.color.multiplyScalar(LAMP_REFLECTOR_ALBEDO);
          this.lampReflector = material;
          this.lampReflectorColor = material.color.clone();
          applyLampFinish(material, 'reflector');
        } else if (lampPart.includes('brass')) {
          applyLampFinish(material, 'brass');
        } else if (!/glass|tungsten/.test(lampPart)) {
          applyLampFinish(material, 'metal');
        }
        if (
          lampPart.includes('midnight enamel') &&
          material instanceof MeshPhysicalMaterial
        ) {
          // Un vernis plus tendu et un reflet un peu plus présent dessinent la coque.
          material.clearcoat = LAMP_ENAMEL_COAT;
          material.clearcoatRoughness = 0.12;
          material.envMapIntensity = LAMP_ENAMEL_REFLECTION;
        }
        this.lampMaterials.push(material);
      });
      this.lampSwing.add(asset.scene);
      this.lampReady = true;
      this.lampSwing.visible = true;
      this.render(0);
    });
    this.loadHeroGlb('/models/clock.glb', (asset) => {
      if (this.destroyed) return;
      asset.scene.traverse((object) => object.layers.set(2));
      const hands = ['HAND_HOUR', 'HAND_MINUTE', 'HAND_SECOND'].map((name) =>
        asset.scene.getObjectByName(name)
      );
      if (hands.some((hand) => !hand)) return;
      this.clockHands.push(...(hands as Object3D[]));
      if (this.legacyMorphEnabled) this.prepareClockMorph(asset.scene);
      this.addClockBackEngraving(asset.scene);
      const materials = new Set<MeshStandardMaterial>();
      asset.scene.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        const housing =
          object.name.startsWith('Case__') ||
          object.name.startsWith('Back__') ||
          object.name.startsWith('Bezel__') ||
          object.name.startsWith('Crystal__') ||
          object.name === 'Dial__recessed_enamel' ||
          object.name === 'Dial__brushed_face' ||
          object.name === 'Dial__circular_minute_track';
        if (housing) {
          const original = object.material;
          const originalMaterials = Array.isArray(original)
            ? original
            : [original];
          if (
            !originalMaterials.some((material) =>
              this.clockMorphMaterials.has(material)
            )
          )
            object.material = Array.isArray(original)
              ? original.map((material) => material.clone())
              : original.clone();
        }
        // Les aiguilles gardent leur ombre ; les index miniatures n'en ont pas besoin.
        object.castShadow =
          object.name.startsWith('HAND_') ||
          object.name === 'Case / cobalt body' ||
          object.name === 'Bezel / outer polished edge' ||
          object.name === 'Dial / brushed face';
        object.receiveShadow = true;
        if (object.name === 'Crystal / smoked glass') {
          object.renderOrder = 4;
          object.castShadow = false;
          object.receiveShadow = false;
        }
        if (object.name === 'Dial / brushed face') {
          const face = object.material;
          if (face instanceof MeshStandardMaterial) {
            face.emissive.set('#2a2012');
            face.emissiveIntensity = 0.16;
          }
        }
        const meshMaterials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        meshMaterials.forEach((material) => {
          if (!(material instanceof MeshStandardMaterial)) return;
          this.tunePrologueMaterial(material);
          materials.add(material);
          if (housing) {
            this.clockHousingMaterials.add(material);
            material.envMap = this.metalReflection?.texture ?? null;
            material.envMapIntensity = 0.28;
            material.needsUpdate = true;
            if (!object.name.startsWith('Crystal__')) {
              const dial = object.name.startsWith('Dial__');
              const back = object.name.startsWith('Back__');
              const seam =
                object.name.includes('inner_machined_seam') ||
                object.name.includes('cyan_inner_lip');
              this.pendantFinishes.set(material, {
                color: new Color(
                  dial
                    ? '#141a22'
                    : back
                      ? '#3a444d'
                      : seam
                        ? '#a8833f'
                        : object.name.startsWith('Case__')
                          ? '#68757f'
                          : '#8e9aa3'
                ),
                metalness: dial ? 0.55 : 0.95,
                roughness: dial ? 0.46 : seam ? 0.3 : 0.42,
              });
            }
          }
        });
      });
      materials.forEach((material) => {
        if (this.legacyMorphEnabled)
          this.attachLiquidMask(material, true, true);
        this.clockMaterials.push(material);
        this.clockFinishes.set(material, {
          color: material.color.clone(),
          metalness: material.metalness,
          roughness: material.roughness,
        });
        this.clockOpacities.push(material.opacity);
        this.clockTransparency.push(material.transparent);
        this.clockDepthWrite.push(material.depthWrite);
      });
      this.clock.add(asset.scene);
      this.clockReady = true;
      this.render(0);
    });
    this.loadHeroGlb('/models/pendant.glb', (asset) => {
      if (this.destroyed) return;
      const materials = new Set<MeshStandardMaterial>();
      asset.scene.traverse((object) => {
        object.layers.set(2);
        if (!(object instanceof Mesh)) return;
        object.castShadow =
          object.name.includes('pierced_bail') ||
          object.name.includes('welded_top_lug');
        object.receiveShadow = true;
        const meshMaterials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        meshMaterials.forEach((material) => {
          if (!(material instanceof MeshStandardMaterial)) return;
          material.envMap = this.metalReflection?.texture ?? null;
          material.envMapIntensity = 0.42;
          this.tunePrologueMaterial(material);
          material.needsUpdate = true;
          materials.add(material);
        });
      });
      this.pendantMaterials.push(...materials);
      materials.forEach((material) => {
        this.pendantOpacities.set(material, material.opacity);
      });
      this.pendantTrim.add(asset.scene);
      this.render(0);
    });
  }

  /**
   * Mise en scène de la suspension : présence au héros, puis entrée lumineuse
   * jouée une fois. Seule la position du groupe change : matières, lumières et
   * ombres restent celles de la finition optique.
   */
  private stageLamp(time: number, identityPresence: number): void {
    const lampCompact = this.compact || this.heroTablet;
    // La présence appartient au héros : elle revient à la position de repos dans
    // la première demi-page de défilement, sans à-coup ni dépendance au temps.
    const hero =
      identityPresence *
      (1 - smooth(window.scrollY / Math.max(1, innerHeight * 0.55)));
    const scale = 1 + (this.lampPresenceScale - 1) * hero;
    const lift = this.lampLiftUnits * hero;
    let state: IntroState = { scale: 1, light: 1, swing: 0 };
    if (!this.reduced && this.animated) {
      if (this.introArmed && this.introStart < 0 && time > 0)
        this.introStart = time + 250;
      if (time > 0 && this.introStart >= 0)
        this.introElapsed = time - this.introStart;
      // Un défilement achève l'entrée : retour fluide, aucune attente imposée.
      if (this.introCancel < 0 && window.scrollY > 80 && time > 0)
        this.introCancel = time;
      const raw = this.introArmed
        ? introState(this.introElapsed, lampCompact)
        : introRest(lampCompact);
      const keep =
        this.introCancel < 0 ? 1 : 1 - smooth((time - this.introCancel) / 450);
      const done = this.introArmed && this.introElapsed >= INTRO_MS;
      state = done
        ? { scale: 1, light: 1, swing: 0 }
        : {
            scale: 1 + (raw.scale - 1) * keep,
            light: 1 + (raw.light - 1) * keep,
            swing: raw.swing * keep,
          };
    }
    this.lampIntro = state;
    const total = scale * state.scale;
    const placed = stagedPlacement(
      this.lampRest,
      this.camera.position.z,
      total,
      lift
    );
    this.lampSwing.position.set(placed.x, placed.y, placed.z);
    this.lampSwing.rotation.z = state.swing;
  }

  private updateClock(
    scene: VisualScene,
    crossing: Crossing,
    clockAgProgress: number,
    directProgress: number | null,
    medallionOpening: boolean,
    shellPresence: number,
    galaxyPresence: number,
    heroPresence: number,
    contactPresence: number
  ): void {
    const active =
      medallionOpening ||
      directProgress !== null ||
      (scene === 'identity' && crossing === null)
        ? 1
        : 0;
    const morph = medallionOpening
      ? 0
      : directProgress === null
        ? smooth((clockAgProgress - 0.08) / 0.75)
        : smooth((directProgress - 0.08) / 0.75);
    const details = medallionOpening
      ? Number(clockAgProgress >= 0.5)
      : directProgress === null
        ? active * (1 - smooth((clockAgProgress - 0.25) / 0.22))
        : active * (1 - smooth((directProgress - 0.64) / 0.12));
    const strokes =
      (medallionOpening ? 1 : active) *
      (1 -
        smooth(
          medallionOpening
            ? 0
            : directProgress === null
              ? (clockAgProgress - 0.8) / 0.15
              : (directProgress - 0.64) / 0.12
        ));
    this.clock.scale.setScalar(
      medallionOpening ? 0.705 : 0.705 + 0.095 * morph
    );
    this.clockMorph.value = morph;
    this.clockDirect.value = directProgress === null ? 0 : 1;
    this.clockMelt.value = Math.sin(Math.PI * morph) * 0.015;
    this.clock.visible =
      this.clockReady &&
      shellPresence > 0.002 &&
      (medallionOpening || Math.max(details, strokes) > 0.002);
    this.pendantTrim.visible =
      medallionOpening && clockAgProgress < 0.5 && shellPresence > 0.002;
    this.pendantMaterials.forEach((material) => {
      material.opacity =
        (this.pendantOpacities.get(material) ?? 1) * shellPresence;
      const transparent = shellPresence < 0.999;
      if (material.transparent !== transparent) {
        material.transparent = transparent;
        material.needsUpdate = true;
      }
      material.depthWrite = !transparent;
    });
    this.clockHands.forEach((hand) => {
      hand.scale.setScalar(
        medallionOpening
          ? 1
          : 1 -
              0.94 *
                smooth(
                  directProgress === null
                    ? (clockAgProgress - 0.06) / 0.38
                    : (directProgress - 0.08) / 0.3
                )
      );
    });
    this.clockMorphColors.forEach(({ start, end }, material) => {
      material.color.copy(start).lerp(end, directProgress === null ? morph : 0);
    });
    this.lampSwing.visible = this.lampReady;
    // Au Contact, le verre garde sa chaleur et le reflet laisse lire le papier bleu.
    this.bulbLight.color
      .copy(BULB_COLOR)
      .lerp(CONTACT_BULB_COLOR, contactPresence);
    this.reflectorBounce.color
      .copy(BOUNCE_COLOR)
      .lerp(CONTACT_BOUNCE_COLOR, contactPresence);
    this.bulbLight.intensity =
      (this.compact || this.heroTablet ? 19 : 24) *
      this.lampLab.power *
      (1 - 0.49 * contactPresence) *
      (1 - 0.28 * galaxyPresence) *
      (1 - 0.18 * heroPresence) *
      (1 + 0.35 * this.crossingSwell) *
      this.lampIntro.light;
    this.lightShaft.setIntensity(
      0.29 *
        this.lampIntro.light *
        this.lampLab.power *
        (1 - 0.78 * contactPresence) *
        (1 - 0.3 * galaxyPresence) *
        (1 - 0.2 * heroPresence) *
        (1 + 0.3 * this.crossingSwell)
    );
    this.reflectorBounce.intensity =
      (this.compact || this.heroTablet ? 15 : 19) *
      this.lampLab.power *
      (1 - 0.31 * contactPresence) *
      (1 - 0.32 * galaxyPresence) *
      (1 - 0.2 * heroPresence) *
      (1 + 0.3 * this.crossingSwell) *
      this.lampIntro.light;
    this.filamentGlowMaterial.opacity =
      (this.compact || this.heroTablet ? 0.13 : 0.21) *
      Math.min(1.2, this.lampIntro.light) *
      (1 - 0.55 * galaxyPresence) *
      (1 - 0.35 * heroPresence) *
      (1 - 0.18 * contactPresence);
    if (this.filamentMaterial)
      this.filamentMaterial.emissiveIntensity =
        3.1 *
        this.lampIntro.light *
        (1 - 0.38 * galaxyPresence) *
        (1 - 0.22 * heroPresence);
    if (this.lampReflector && this.lampReflectorColor) {
      // Réduite à 0,64, la suspension rapproche la paroi de la source : même
      // éclairement apparent qu'au bureau pour environ 0,2 d'albédo effectif.
      const compactExposure = 0.075;
      this.lampReflector.color
        .copy(this.lampReflectorColor)
        .multiplyScalar(
          (this.compact || this.heroTablet ? compactExposure : 1) *
            (1 - 0.18 * contactPresence) *
            (1 - 0.4 * galaxyPresence) *
            (1 - 0.25 * heroPresence)
        );
    }
    this.clockMaterials.forEach((material, index) => {
      const finish = this.clockFinishes.get(material);
      if (finish) {
        const wet =
          material instanceof MeshPhysicalMaterial
            ? 0
            : Math.sin(Math.PI * morph) * 0.75;
        if (
          !this.clockMorphMaterials.has(material) ||
          directProgress !== null
        ) {
          material.color
            .copy(finish.color)
            .lerp(this.moltenMetalColor, wet * 0.68);
        }
        material.metalness = finish.metalness + (0.34 - finish.metalness) * wet;
        material.roughness = finish.roughness + (0.1 - finish.roughness) * wet;
        if (medallionOpening) {
          const pendant = this.pendantFinishes.get(material);
          if (pendant) {
            const blend = 1 - smooth((clockAgProgress - 0.25) / 0.5);
            material.color.copy(finish.color).lerp(pendant.color, blend);
            material.metalness +=
              (pendant.metalness - material.metalness) * blend;
            material.roughness +=
              (pendant.roughness - material.roughness) * blend;
          }
        }
      }
      const reveal = this.liquidReveals.get(material);
      if (reveal) reveal.value = 1;
      const presence = medallionOpening
        ? this.clockHousingMaterials.has(material)
          ? 1
          : details
        : directProgress !== null || this.clockMorphMaterials.has(material)
          ? strokes
          : details;
      material.opacity = this.clockOpacities[index] * presence * shellPresence;
      material.visible = presence * shellPresence > 0.002;
      const transparent =
        this.clockTransparency[index] || presence * shellPresence < 0.999;
      if (material.transparent !== transparent) {
        material.transparent = transparent;
        material.needsUpdate = true;
      }
      material.depthWrite =
        this.clockDepthWrite[index] && presence * shellPresence >= 0.999;
    });
    if (!this.clock.visible || (medallionOpening && clockAgProgress < 0.99))
      return;
    const angles = clockHandAngles(new Date());
    this.clockHands[0].rotation.z = angles.hour;
    this.clockHands[1].rotation.z = angles.minute;
    this.clockHands[2].rotation.z = angles.second;
  }

  private updateLiquid(
    scene: VisualScene,
    crossing: Crossing,
    crossingProgress: number,
    clockAgProgress: number,
    accent: Color
  ): void {
    const progress =
      crossing !== null
        ? crossingProgress
        : scene === 'identity'
          ? clockAgProgress
          : 0;
    const presence =
      this.reduced || !this.animated
        ? 0
        : Math.pow(
            Math.sin(Math.PI * progress),
            scene === 'identity' && crossing === null ? 2.2 : 1.35
          );
    const identityMelt = scene === 'identity' && crossing === null;
    this.liquid.visible =
      !identityMelt &&
      crossing !== 'identity-stack' &&
      presence > 0.015 &&
      !this.compact;
    if (!this.liquid.visible) return;
    const swell = Math.sin(Math.PI * progress);
    this.liquid.position.set(
      identityMelt ? 0 : (progress - 0.5) * 1.15,
      identityMelt ? -0.04 + 0.1 * swell : 0.22 * swell,
      identityMelt ? 0.18 : -0.28 + 0.12 * swell
    );
    this.liquid.rotation.set(
      0.12 * Math.sin(progress * TAU),
      0.22 * Math.sin(progress * Math.PI),
      (progress - 0.5) * -0.48
    );
    this.liquid.scale.set(
      identityMelt ? 1.18 + 0.14 * swell : 1.5 + 0.25 * swell,
      identityMelt ? 0.84 + 0.08 * swell : 0.44 + 0.2 * swell,
      identityMelt ? 0.42 : 0.58
    );
    this.liquidMaterial.color.copy(accent).lerp(new Color('#b4e2ec'), 0.7);
    this.liquidMaterial.emissive
      .copy(accent)
      .multiplyScalar(identityMelt ? 0.42 : 0.26);
    this.liquidMaterial.opacity = (identityMelt ? 0.62 : 0.56) * presence;
    this.liquidMaterial.emissiveIntensity = identityMelt
      ? (0.4 + 0.2 * swell) * this.lampLab.power
      : 0.4;
    this.liquidUniforms.flow.value = progress * TAU;
    this.liquidUniforms.melt.value = swell;
  }

  private updateFeatures(
    scene: VisualScene,
    mix: number,
    progress: number,
    time: number,
    crossing: Crossing,
    crossingProgress: number,
    clockAgProgress: number,
    directProgress: number | null
  ): void {
    for (const project of [
      'identity',
      'stack',
      'solutions',
      'selection',
      ...PROJECT_SCENES,
      'studies',
      'contact',
    ] as VisualScene[]) {
      const feature = this.features.get(project);
      if (!feature) continue;
      let alpha =
        crossing === 'identity-stack'
          ? project === 'identity'
            ? 1
            : project === 'stack'
              ? smooth((crossingProgress - 0.35) / 0.42)
              : 0
          : crossing === 'stack-solutions'
            ? project === 'identity' || project === 'stack'
              ? 1 - smooth((crossingProgress - 0.24) / 0.54)
              : project === 'solutions'
                ? smooth((crossingProgress - 0.4) / 0.2)
                : 0
            : crossing === 'solutions-selection'
              ? project === 'solutions'
                ? 1 - smooth((crossingProgress - 0.5) / 0.2)
                : project === 'selection'
                  ? smooth((crossingProgress - 0.4) / 0.2)
                  : 0
              : crossing === 'selection-galaxy'
                ? project === 'selection'
                  ? 1 - smooth((crossingProgress - 0.5) / 0.2)
                  : project === 'galaxy'
                    ? smooth((crossingProgress - 0.4) / 0.2)
                    : 0
                : crossing === 'galaxy-ludora'
                  ? project === 'galaxy'
                    ? 1 - smooth((crossingProgress - 0.5) / 0.2)
                    : project === 'ludora'
                      ? smooth((crossingProgress - 0.4) / 0.2)
                      : 0
                  : crossing === 'ludora-magnotes'
                    ? project === 'ludora'
                      ? 1 - smooth((crossingProgress - 0.5) / 0.2)
                      : project === 'magnotes'
                        ? smooth((crossingProgress - 0.4) / 0.2)
                        : 0
                    : crossing === 'magnotes-studies'
                      ? project === 'magnotes'
                        ? 1 - smooth((crossingProgress - 0.5) / 0.2)
                        : project === 'studies'
                          ? // MagNotes modulaire : les études n'apparaissent qu'une fois la file de fiches repliée.
                            smooth(
                              (crossingProgress -
                                (SOLUTIONS_MODULAR ? 0.62 : 0.4)) /
                                0.22
                            )
                          : 0
                      : crossing === 'studies-contact'
                        ? project === 'studies'
                          ? 1 - smooth((crossingProgress - 0.5) / 0.2)
                          : project === 'contact'
                            ? smooth((crossingProgress - 0.4) / 0.2)
                            : 0
                        : project === scene
                          ? project === 'identity'
                            ? mix *
                              smooth(
                                this.state?.openingVariant === 'medallion'
                                  ? (clockAgProgress - 0.5) / 0.16
                                  : (clockAgProgress - 0.68) / 0.2
                              )
                            : mix
                          : project === this.previousScene
                            ? 1 - mix
                            : 0;
      if (
        this.state?.cinematic &&
        !this.reduced &&
        this.animated &&
        (crossing === 'selection-galaxy' || crossing === 'studies-contact')
      ) {
        const from = crossing === 'selection-galaxy' ? 'selection' : 'studies';
        const to = crossing === 'selection-galaxy' ? 'galaxy' : 'contact';
        const progress = handoffProgress(
          crossing,
          crossingProgress,
          this.compact || this.heroTablet
        );
        if (project === from) alpha = handoffVisibility(progress, false);
        else if (project === to) alpha = handoffVisibility(progress, true);
      }
      if (directProgress !== null) {
        if (project === 'identity') alpha = 0;
        else if (project === 'stack')
          alpha = smooth((directProgress - 0.6) / 0.2);
        else alpha = 0;
      }
      if (this.state?.openingVariant === 'medallion') {
        if (crossing === 'identity-stack') {
          alpha =
            project === 'identity'
              ? 0
              : project === 'stack'
                ? smooth((crossingProgress - 0.5) / 0.19)
                : 0;
        } else if (crossing) {
          // Le monogramme ne revient pas après le prologue.
          if (project === 'identity') alpha = 0;
        } else {
          alpha = Number(
            project === scene &&
              (project !== 'identity' || clockAgProgress < 0.5)
          );
        }
      }
      feature.group.visible = alpha > 0.002;
      feature.materials.forEach((material, index) => {
        material.opacity = alpha * feature.opacities[index];
      });
      const crafted = this.craftedScenes.has(project);
      if (!crafted && project === 'ludora' && crossing === 'galaxy-ludora') {
        feature.materials.forEach((material, index) => {
          const row = Math.floor(index / 6);
          material.opacity *= smooth(
            (crossingProgress - 0.16 - row * 0.1) / 0.5
          );
        });
      }
      if (!crafted && project === 'ludora' && crossing === 'ludora-magnotes') {
        feature.materials.forEach((material, index) => {
          const card = Math.floor(index / 4);
          material.opacity *=
            1 - smooth((crossingProgress - 0.08 - card * 0.075) / 0.5);
        });
      }
      if (
        !crafted &&
        project === 'magnotes' &&
        crossing === 'ludora-magnotes'
      ) {
        feature.materials.forEach((material, index) => {
          material.opacity *= smooth(
            (crossingProgress - 0.08 - feature.partIndices[index] * 0.075) / 0.5
          );
        });
      }
      const dissolving =
        crossing !== null &&
        crossing !== 'identity-stack' &&
        this.state?.openingVariant !== 'medallion';
      feature.materials.forEach((material, index) => {
        if (!(material instanceof MeshStandardMaterial)) return;
        const reveal = this.liquidReveals.get(material);
        if (!reveal) return;
        reveal.value = dissolving
          ? clamp01(material.opacity / feature.opacities[index])
          : 1;
        if (dissolving) material.opacity = feature.opacities[index];
      });
    }
    this.updateSolutionsMonolith(
      time * 0.001,
      this.features.get('solutions')?.materials[0]?.opacity ?? 1
    );
    const motion = this.reduced ? 0 : time * 0.001;
    this.updateSelectionSeals(motion, this.featureAppear('selection'));
    this.alignSelectionSeals();
    this.updateGalaxyAstrolabe(motion, this.featureAppear('galaxy'));
    this.alignGalaxyRings();
    this.galaxySignature.update(
      this.featureAppear('galaxy'),
      motion,
      this.reduced,
      this.liteMode
    );
    this.updateLudoraDice(motion, this.featureAppear('ludora'));
    this.alignLudoraProxies();
    this.updateMagnotesGrimoire(motion, this.featureAppear('magnotes'));
    this.updateStudiesArtifacts(motion, this.featureAppear('studies'));
    this.updateContactLetter(motion, this.featureAppear('contact'));
    const ludora = this.craftedScenes.has('ludora')
      ? undefined
      : this.features.get('ludora')?.group;
    if (ludora) {
      ludora.children.forEach((piece, index) => {
        piece.position.copy(this.positions[index]);
        piece.rotation.y = index * 0.52 + (this.reduced ? 0 : time * 0.11);
      });
    }
    const magnotes = this.craftedScenes.has('magnotes')
      ? undefined
      : this.features.get('magnotes')?.group;
    if (magnotes) {
      if (scene === 'magnotes') this.lastMagnotesProgress = progress;
      const cardProgress =
        crossing === 'ludora-magnotes'
          ? scene === 'magnotes'
            ? progress
            : 0
          : scene === 'magnotes'
            ? progress
            : this.lastMagnotesProgress;
      magnotes.children.forEach((card, index) => {
        const center = this.magnotesCenter(index, cardProgress);
        if (crossing === 'ludora-magnotes') {
          const first = index * 4;
          const gridCenter = new Vector3();
          for (let corner = 0; corner < 4; corner += 1) {
            gridCenter.add(this.pointFor('ludora', first + corner, 0.85, 0));
          }
          gridCenter.multiplyScalar(0.25);
          const detach = smooth(
            (crossingProgress - 0.08 - index * 0.075) / 0.5
          );
          center.lerp(gridCenter, 1 - detach);
          center.z += Math.sin(Math.PI * detach) * 0.85;
        }
        card.position.copy(center);
        card.rotation.z = this.magnotesAngle(index, cardProgress);
      });
    }
  }
}
