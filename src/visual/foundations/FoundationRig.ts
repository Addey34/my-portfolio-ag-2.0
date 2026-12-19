import {
  AmbientLight,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Light,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Scene,
  SpotLight,
  Vector3,
  type Texture,
  type WebGLRenderer,
} from 'three';
import type { VisualScene } from '@/visual/types';
import {
  CAMERA_RAIL,
  MAX_WIDTH_DESKTOP,
  OBJECTS,
  SIGNAL_PROFILES,
  TARGET_SIZE_DESKTOP,
  TARGET_SIZE_MOBILE,
  type CameraPose,
  type SignalProfile,
} from './foundationData';
import {
  FieldSheet,
  LinkWeb,
  createSharedUniforms,
  type SheetOptions,
} from './fieldSheet';
import type { FoundationMode } from './foundationBoot';

/**
 * Environnements de l'exploration PORT-3D-FOUNDATIONS-001.
 *
 * Le rig se branche sur le monde existant sans le reconstruire : il masque la
 * suspension, pose un lieu (sol, fond, lumières), normalise la taille et la
 * hauteur de chaque création sur une même ligne de sol, et déplace la caméra
 * quand la proposition le demande. Il reste dans le même renderer, le même
 * canvas et le même ticker ; sans paramètre d'URL il n'est jamais créé.
 *
 * A — studio contemporain : cyclorama graphite, ombres de réception.
 * B — espace computationnel : nappes de signal 3D, sans sol matériel.
 * C — studio hybride : le studio de A dont le sol porte le champ de B,
 *     avec un rail de caméra réversible.
 */

export type Environment = Exclude<FoundationMode, 'final'>;

export interface FoundationHost {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  world: Group;
  lamp: Object3D;
  heroStage: Object3D | null;
  baseLights: {
    ambient: AmbientLight;
    key: PointLight;
    rim: PointLight;
  };
  envMap: Texture | null;
}

/** Ce que le moteur sait de l'image courante, rempli sans allocation. */
export interface FoundationFrame {
  time: number;
  scene: VisualScene;
  previous: VisualScene;
  crossing: string | null;
  crossingProgress: number;
  mix: number;
  sceneProgress: number;
  accent: Color;
  pointerX: number;
  pointerY: number;
  compact: boolean;
  width: number;
  height: number;
  inspecting: boolean;
  sculpture: boolean;
  animated: boolean;
  lite: boolean;
  swell: number;
  /** Présence de la création d'identité (1 au Hero, 0 une fois le raccord terminé). */
  identity: number;
}

const BASE_Z = 15;
const FOV_HALF = Math.tan((42 * Math.PI) / 360);
const VISIBLE_HEIGHT = 2 * BASE_Z * FOV_HALF;
const DEG = Math.PI / 180;
/** Ligne de sol commune à tous les chapitres, en unités du monde (bureau) : le directeur de parcours s'y réfère aussi. */
export const FLOOR_Y_DESKTOP = -3.15;
const COVE_BACK = -15;

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));
const smooth = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Profil du cyclorama : sol plat, raccord courbe, puis mur vertical. */
function createCove(width: number): BufferGeometry {
  const front = 30;
  const radius = 9;
  const wallTop = 46;
  const profile: Array<[number, number]> = [
    [front, 0],
    [COVE_BACK + radius, 0],
  ];
  const steps = 28;
  for (let i = 1; i <= steps; i += 1) {
    const angle = (i / steps) * (Math.PI / 2);
    profile.push([
      COVE_BACK + radius - Math.sin(angle) * radius,
      radius - Math.cos(angle) * radius,
    ]);
  }
  profile.push([COVE_BACK, wallTop]);
  const positions: number[] = [];
  const indices: number[] = [];
  profile.forEach(([z, y], index) => {
    positions.push(-width / 2, y, z, width / 2, y, z);
    if (index > 0) {
      const a = (index - 1) * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** Ombre de contact douce : un disque dégradé posé sur le sol sous la création. */
function createContactTexture(): CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    gradient.addColorStop(0, 'rgba(0,0,0,1)');
    gradient.addColorStop(0.45, 'rgba(0,0,0,0.55)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  return new CanvasTexture(canvas);
}

/** Emprise du monogramme du Hero contemporain, qui remplace la création d'identité. */
export interface HeroMeasure {
  width: number;
  height: number;
  maxWidthDesktop: number;
  mobileTarget: number;
  gap: number;
}

interface Composition {
  scale: number;
  /** Position du pied de la création par rapport à l'origine du monde. */
  bottom: number;
  diameter: number;
  gap: number;
}

export class FoundationRig {
  private readonly stage = new Group();
  private readonly shared = createSharedUniforms();
  private readonly sheets: FieldSheet[] = [];
  private readonly links: LinkWeb | null;
  private readonly disposables: Array<{ dispose(): void }> = [];
  private readonly cove: Mesh | null;
  private readonly contact: Mesh | null;
  private readonly key: SpotLight | null;
  private readonly wash: SpotLight | null;
  private readonly rim: SpotLight | null;
  private readonly under: PointLight | null;
  private readonly baseIntensity = new Map<object, number>();
  private readonly processed = new WeakSet<Object3D>();
  private readonly muted: Light[] = [];
  private hero: HeroMeasure | null = null;
  private readonly accent = new Color('#6ea8ff');
  private readonly profile: SignalProfile = { ...SIGNAL_PROFILES.identity };
  private readonly previousBackground: Scene['background'];
  private readonly ownBackground: Color;
  /** Studio visible (sol, cyclorama, lumières) ; faux : composition d'origine du moteur. */
  private studio = true;
  /** Maillages dont le rig a activé l'ombre : rendus au moteur quand le studio s'efface. */
  private readonly shadowed: Mesh[] = [];
  private frameCount = 0;
  private bandPx = 340;
  private viewHeight = 900;
  private viewWidth = 390;
  private lensShift = 0;
  private lensOn = false;
  private full = false;
  private readonly nearPoint = new Vector3();
  private readonly farPoint = new Vector3();
  private readonly composed: Composition = {
    scale: 1,
    bottom: 0,
    diameter: 3,
    gap: 0.5,
  };
  private readonly from: Composition = {
    scale: 1,
    bottom: 0,
    diameter: 3,
    gap: 0.5,
  };
  private readonly to: Composition = {
    scale: 1,
    bottom: 0,
    diameter: 3,
    gap: 0.5,
  };

  constructor(
    private readonly mode: Environment,
    private readonly host: FoundationHost,
    showStudio = true
  ) {
    const { scene } = host;
    this.previousBackground = scene.background;
    this.ownBackground = new Color(mode === 'b' ? '#03050b' : '#0a0c11');
    scene.background = this.ownBackground;
    scene.add(this.stage);

    for (const light of Object.values(host.baseLights)) {
      this.baseIntensity.set(light, light.intensity);
    }

    const studio = mode === 'a' || mode === 'c';
    this.cove = studio ? this.buildCove() : null;
    this.contact = studio ? this.buildContact() : null;

    // Lumières de studio : une clé qui porte l'ombre, un lavis de mur, un
    // contre-jour froid pour détacher les arêtes.
    this.key = studio ? this.addSpot('#fff0dc', 1250, 0.5, true) : null;
    this.wash = studio ? this.addSpot('#a9bbd9', 300, 1, false, 1.0) : null;
    this.rim = this.addSpot(
      mode === 'b' ? '#7aa7ff' : '#6f8fe0',
      mode === 'b' ? 240 : 360,
      0.85,
      false,
      0.3
    );
    this.under = mode === 'b' ? this.addPoint('#6ea8ff', 26, 12) : null;
    if (studio) {
      const hemisphere = new HemisphereLight('#7f93b3', '#0b0d12', 0.5);
      this.stage.add(hemisphere);
    } else {
      const ambient = new AmbientLight('#3c4d78', 0.7);
      this.stage.add(ambient);
    }

    // Matière numérique : B la pose seule dans le vide, C la grave dans le sol.
    this.links = mode === 'a' ? null : new LinkWeb(this.shared);
    if (this.links) this.stage.add(this.links.lines);
    if (mode === 'b') {
      this.addSheet(
        {
          ...this.floorSheet(1),
          line: 1.25,
          point: 1.4,
          nearGain: 0.3,
          falloff: 0.04,
          well: 1.1,
          pointSize: 3.6,
        },
        'floor'
      );
      this.addSheet(
        {
          ...this.floorSheet(1.35),
          line: 0.5,
          point: 0.6,
          nearGain: 0.15,
          pointSize: 3,
          falloff: 0.03,
          well: 0.6,
          amp: 1.7,
        },
        'under'
      );
      this.addSheet(
        {
          ...this.wallSheet(),
          line: 0.8,
          point: 0.8,
          nearGain: 0.2,
          falloff: 0.02,
          well: 0.5,
        },
        'wall'
      );
    } else if (mode === 'c') {
      this.addSheet(
        {
          ...this.floorSheet(1.1),
          line: 3.4,
          point: 2.0,
          nearGain: 0.22,
          falloff: 0.025,
          fog: 0.02,
          pointSize: 3.2,
          well: 0.35,
          amp: 0.7,
        },
        'floor'
      );
      this.addSheet(
        {
          ...this.wallSheet(),
          line: 0.55,
          point: 0.35,
          nearGain: 0.03,
          falloff: 0.01,
          well: 0.2,
          amp: 0.8,
        },
        'wall'
      );
    }
    // Profil décidé avant le premier rendu : le nombre de lumières ne change pas ensuite.
    if (!showStudio) this.setStudio(false);
  }

  /**
   * Affiche ou efface le studio. Effacé, le rig ne touche plus ni au monde, ni
   * à la caméra, ni aux lumières : le moteur retrouve sa composition d'origine
   * et le canvas redevient transparent (aucun plan de décor visible).
   */
  /** Hauteur monde du plan du sol (cyclorama) ; null quand le studio est effacé (profil éditorial) ou sans cyclorama. */
  groundLevel(): number | null {
    return this.studio && this.cove ? this.cove.position.y : null;
  }

  setStudio(on: boolean): void {
    if (this.studio === on) return;
    this.studio = on;
    const { scene, lamp, heroStage, baseLights } = this.host;
    this.stage.visible = on;
    scene.background = on ? this.ownBackground : this.previousBackground;
    document.documentElement.toggleAttribute('data-editorial', !on);
    if (on) {
      this.frameCount = 0;
      return;
    }
    for (const light of Object.values(baseLights)) {
      const original = this.baseIntensity.get(light);
      if (original !== undefined) light.intensity = original;
    }
    for (const light of this.muted) light.visible = true;
    this.muted.length = 0;
    for (const mesh of this.shadowed) {
      mesh.castShadow = false;
      this.processed.delete(mesh);
    }
    this.shadowed.length = 0;
    lamp.visible = true;
    if (heroStage) heroStage.visible = true;
    this.setLens(false, 0);
    this.setFull(false);
  }

  /** Substitue l'emprise du monogramme à celle du médaillon pour la scène d'identité. */
  setHeroMeasure(measure: HeroMeasure | null): void {
    this.hero = measure;
  }

  /** Remet le monde dans l'état exact du candidat FINAL. */
  dispose(): void {
    const { scene } = this.host;
    scene.background = this.previousBackground;
    document.documentElement.removeAttribute('data-editorial');
    scene.remove(this.stage);
    for (const light of Object.values(this.host.baseLights)) {
      const original = this.baseIntensity.get(light);
      if (original !== undefined) light.intensity = original;
    }
    for (const light of this.muted) light.visible = true;
    this.host.lamp.visible = true;
    if (this.host.heroStage) this.host.heroStage.visible = true;
    this.cove?.geometry.dispose();
    (this.cove?.material as MeshStandardMaterial | undefined)?.dispose();
    this.contact?.geometry.dispose();
    for (const sheet of this.sheets) sheet.dispose();
    this.links?.dispose();
    for (const item of this.disposables) item.dispose();
    this.key?.shadow.map?.dispose();
  }

  // ---------------------------------------------------------------- décor

  private buildCove(): Mesh {
    const material = new MeshStandardMaterial({
      color: '#20242d',
      roughness: 0.78,
      metalness: 0,
      side: DoubleSide,
    });
    const cove = new Mesh(createCove(160), material);
    cove.receiveShadow = true;
    cove.frustumCulled = false;
    this.stage.add(cove);
    return cove;
  }

  private buildContact(): Mesh {
    const texture = createContactTexture();
    this.disposables.push(texture);
    const material = new MeshBasicMaterial({
      map: texture,
      color: '#000000',
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    this.disposables.push(material);
    const plane = new Mesh(new PlaneGeometry(1, 1), material);
    plane.rotation.x = -Math.PI / 2;
    plane.renderOrder = -3;
    this.stage.add(plane);
    return plane;
  }

  private addSpot(
    color: string,
    intensity: number,
    penumbra: number,
    shadow: boolean,
    angle = 0.55
  ): SpotLight {
    const spot = new SpotLight(color, intensity, 70, angle, penumbra, 2);
    if (shadow) {
      spot.castShadow = true;
      spot.shadow.mapSize.set(1024, 1024);
      spot.shadow.camera.near = 4;
      spot.shadow.camera.far = 40;
      spot.shadow.bias = -0.0004;
      spot.shadow.normalBias = 0.035;
      spot.shadow.radius = 5;
    }
    this.stage.add(spot, spot.target);
    return spot;
  }

  private addPoint(
    color: string,
    intensity: number,
    distance: number
  ): PointLight {
    const light = new PointLight(color, intensity, distance, 2);
    this.stage.add(light);
    return light;
  }

  private floorSheet(cellScale: number): SheetOptions {
    return {
      width: 96,
      depth: 78,
      centerY: 18,
      cell: 1.25 * cellScale,
      segments: window.innerWidth <= 860 ? 110 : 200,
      line: 1,
      point: 1,
      fog: 0.032,
      nearGain: 0.1,
      falloff: 0.05,
      amp: 1,
      well: 1,
      contour: 7,
      pointSize: 2.4,
    };
  }

  private wallSheet(): SheetOptions {
    return {
      width: 110,
      depth: 44,
      centerY: 0,
      cell: 2.2,
      segments: window.innerWidth <= 860 ? 90 : 150,
      line: 0.5,
      point: 0.5,
      fog: 0.012,
      nearGain: 0.1,
      falloff: 0.03,
      amp: 1.4,
      well: 0.5,
      contour: 4,
      pointSize: 2.8,
    };
  }

  private readonly sheetKinds: Array<'floor' | 'under' | 'wall'> = [];

  private addSheet(
    options: SheetOptions,
    kind: 'floor' | 'under' | 'wall'
  ): void {
    const sheet = new FieldSheet(this.shared, options);
    if (kind !== 'wall') sheet.group.rotation.x = -Math.PI / 2;
    this.sheets.push(sheet);
    this.sheetKinds.push(kind);
    this.stage.add(sheet.group);
  }

  // ------------------------------------------------------------- mise en page

  resize(height: number, compact: boolean): void {
    this.shared.uPixelRatio.value = this.host.renderer.getPixelRatio();
    if (compact) {
      const css = getComputedStyle(document.documentElement)
        .getPropertyValue('--fond-band')
        .trim();
      // La variable vaut un clamp() : la mesure réelle passe par un élément témoin.
      const probe = document.createElement('div');
      probe.style.cssText = `position:fixed;visibility:hidden;height:${css || '42svh'}`;
      document.body.append(probe);
      this.bandPx = probe.getBoundingClientRect().height || height * 0.42;
      probe.remove();
    } else {
      this.bandPx = height;
    }
    this.viewHeight = height;
    this.viewWidth =
      this.host.renderer.domElement.clientWidth || this.viewWidth;
    this.lensOn = false;
  }

  /**
   * Portrait : la caméra garde son axe, mais l'image est décalée pour que
   * l'origine du monde tombe au centre de la bande réservée à la scène. Les
   * coordonnées restent celles du bureau (sol sous la caméra, objet au centre).
   */
  private setLens(on: boolean, width: number): void {
    if (this.lensOn === on) return;
    this.lensOn = on;
    const { camera } = this.host;
    if (on) {
      const shift = this.viewHeight / 2 - this.bandPx / 2;
      camera.setViewOffset(
        width,
        this.viewHeight,
        0,
        shift,
        width,
        this.viewHeight
      );
      this.lensShift = (2 * shift) / this.viewHeight;
    } else {
      camera.clearViewOffset();
      this.lensShift = 0;
    }
    camera.updateProjectionMatrix();
  }

  /** Libère le clip de la bande quand le cabinet d'inspection prend tout l'écran. */
  private setFull(on: boolean): void {
    if (this.full === on) return;
    this.full = on;
    document.documentElement.toggleAttribute('data-fondation-full', on);
  }

  private measure(
    scene: VisualScene,
    compact: boolean,
    target: Composition,
    height: number
  ): void {
    const hero = scene === 'identity' ? this.hero : null;
    const object = hero
      ? {
          top: hero.height / 2,
          bottom: -hero.height / 2,
          diameter: hero.width,
        }
      : OBJECTS[scene];
    const extent = Math.max(object.top - object.bottom, object.diameter * 0.9);
    let size: number;
    if (compact) {
      const bandUnits = (this.bandPx / height) * VISIBLE_HEIGHT;
      size = (hero ? hero.mobileTarget : TARGET_SIZE_MOBILE[scene]) * bandUnits;
    } else {
      size = TARGET_SIZE_DESKTOP[scene];
    }
    target.scale = size / extent;
    if (compact && hero)
      // Le monogramme est plus large que haut : la largeur de la bande borne aussi.
      target.scale = Math.min(
        target.scale,
        (0.74 * VISIBLE_HEIGHT * (this.viewWidth / Math.max(1, height))) /
          object.diameter
      );
    if (!compact)
      target.scale = Math.min(
        target.scale,
        (hero ? hero.maxWidthDesktop : MAX_WIDTH_DESKTOP[scene]) /
          object.diameter
      );
    target.bottom = object.bottom * target.scale;
    target.diameter = object.diameter * target.scale;
    target.gap = hero
      ? hero.gap
      : scene === 'contact'
        ? 0.22
        : compact
          ? 0.32
          : 0.55;
  }

  /** Pose de la création : taille normalisée et pied sur la ligne de sol commune. */
  private compose(frame: FoundationFrame): void {
    const { world } = this.host;
    const floorY = this.floorLevel(frame);
    const crossing = frame.crossing ? frame.crossing.split('-') : null;
    let fromScene = frame.scene;
    let toScene = frame.scene;
    let t = 0;
    if (crossing && crossing.length === 2) {
      fromScene = crossing[0] as VisualScene;
      toScene = crossing[1] as VisualScene;
      t = smooth(frame.crossingProgress);
    } else if (frame.previous !== frame.scene && frame.mix < 1) {
      fromScene = frame.previous;
      t = smooth(frame.mix);
    }
    this.measure(fromScene, frame.compact, this.from, frame.height);
    this.measure(toScene, frame.compact, this.to, frame.height);
    const c = this.composed;
    c.scale =
      lerp(this.from.scale, this.to.scale, t) * (1 - 0.08 * frame.swell);
    c.bottom = lerp(this.from.bottom, this.to.bottom, t);
    c.diameter = lerp(this.from.diameter, this.to.diameter, t);
    c.gap = lerp(this.from.gap, this.to.gap, t);
    world.scale.setScalar(c.scale);
    world.position.y = floorY + c.gap - c.bottom;
  }

  private floorLevel(frame: FoundationFrame): number {
    if (!frame.compact) return FLOOR_Y_DESKTOP;
    // Portrait : le sol tombe à 80 % de la hauteur de la bande, sous l'objet.
    return -0.3 * (this.bandPx / frame.height) * VISIBLE_HEIGHT;
  }

  // ------------------------------------------------------------------ caméra

  private pose(frame: FoundationFrame): {
    azimuth: number;
    elevation: number;
    dolly: number;
  } {
    const amplitude = frame.compact ? 0.6 : 1;
    const pointerX = frame.pointerX - 0.5;
    const pointerY = frame.pointerY - 0.5;
    if (this.mode === 'a') {
      return {
        azimuth: pointerX * 3 * DEG,
        elevation: (4.2 - pointerY * 1.6) * DEG,
        dolly: 0,
      };
    }
    if (this.mode === 'b') {
      return {
        azimuth: pointerX * 8 * DEG,
        elevation: (13 - pointerY * 3) * DEG,
        dolly: 0,
      };
    }
    // C : rail de caméra, interpolé au rythme des raccords, réversible.
    const at = (scene: VisualScene, progress: number): CameraPose => {
      const base = CAMERA_RAIL[scene];
      return {
        azimuth: base.azimuth + base.sweep * (progress - 0.5) * 2,
        elevation: base.elevation,
        dolly: base.dolly,
        sweep: 0,
      };
    };
    let from = frame.scene;
    let to = frame.scene;
    let t = 0;
    if (frame.crossing) {
      const parts = frame.crossing.split('-');
      if (parts.length === 2) {
        from = parts[0] as VisualScene;
        to = parts[1] as VisualScene;
        t = smooth(frame.crossingProgress);
      }
    } else if (frame.previous !== frame.scene && frame.mix < 1) {
      from = frame.previous;
      t = smooth(frame.mix);
    }
    const a = at(from, from === frame.scene ? frame.sceneProgress : 1);
    const b = at(to, to === frame.scene ? frame.sceneProgress : 0);
    return {
      azimuth: (lerp(a.azimuth, b.azimuth, t) * amplitude + pointerX * 3) * DEG,
      elevation:
        (lerp(a.elevation, b.elevation, t) * amplitude - pointerY * 1.4) * DEG,
      dolly: lerp(a.dolly, b.dolly, t) * amplitude,
    };
  }

  /**
   * Déplace la caméra puis rattrape la position de la création pour qu'elle
   * garde sa place à l'écran : seuls le sol, le fond et la perspective bougent,
   * ce qui produit un vrai parallaxe sans décaler la mise en page du texte.
   */
  private placeCamera(frame: FoundationFrame, fixed = false): void {
    const { camera, world } = this.host;
    const aspect = frame.width / Math.max(1, frame.height);
    const depth = BASE_Z - world.position.z;
    const ndcX = world.position.x / (depth * FOV_HALF * aspect);
    const ndcY = world.position.y / (depth * FOV_HALF) + this.lensShift;
    const pose =
      fixed || frame.inspecting
        ? { azimuth: 0, elevation: 0, dolly: 0 }
        : this.pose(frame);
    const radius = BASE_Z + pose.dolly;
    camera.position.set(
      radius * Math.sin(pose.azimuth) * Math.cos(pose.elevation),
      radius * Math.sin(pose.elevation),
      radius * Math.cos(pose.azimuth) * Math.cos(pose.elevation)
    );
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld(true);
    if (frame.inspecting) return;
    this.nearPoint.set(ndcX, ndcY, -1).unproject(camera);
    this.farPoint.set(ndcX, ndcY, 1).unproject(camera);
    const dz = this.farPoint.z - this.nearPoint.z;
    if (Math.abs(dz) < 1e-6) return;
    const k = (world.position.z - this.nearPoint.z) / dz;
    world.position.x =
      this.nearPoint.x + (this.farPoint.x - this.nearPoint.x) * k;
    world.position.y =
      this.nearPoint.y + (this.farPoint.y - this.nearPoint.y) * k;
  }

  // ---------------------------------------------------------------- par image

  apply(frame: FoundationFrame, pose?: { x: number; strength: number }): void {
    if (!this.studio) return;
    const { world, lamp, heroStage, baseLights } = this.host;
    this.frameCount += 1;
    lamp.visible = false;
    if (heroStage) heroStage.visible = false;
    const own = this.mode === 'b' ? 0.45 : 0.5;
    baseLights.ambient.intensity =
      (this.baseIntensity.get(baseLights.ambient) ?? 0) * own;
    baseLights.key.intensity =
      (this.baseIntensity.get(baseLights.key) ?? 0) * 0.3;
    baseLights.rim.intensity =
      (this.baseIntensity.get(baseLights.rim) ?? 0) * 0.4;

    // L'inspection (cabinet) et les projections mobiles gardent la pose du moteur.
    const live = !frame.inspecting && !frame.sculpture;
    const lens = frame.compact && live;
    this.setLens(lens, frame.width);
    this.setFull(frame.compact && !live);
    if (live) this.compose(frame);
    this.placeCamera(frame, Boolean(pose));
    const c = this.composed;
    // Le sol reste lié à la création : la caméra bouge, pas leur contact.
    const floorY = world.position.y + c.bottom - c.gap;
    if (live && frame.animated) {
      world.position.y += Math.sin(frame.time * 0.0009) * 0.05;
    }
    this.updateEnvironment(frame, pose ? FLOOR_Y_DESKTOP : floorY, pose);
    if (this.frameCount % 40 === 1) this.sweep();
  }

  private updateEnvironment(
    frame: FoundationFrame,
    floorY: number,
    pose?: { x: number; strength: number }
  ): void {
    const { world } = this.host;
    const time = frame.animated ? frame.time * 0.001 : 0;
    this.shared.uTime.value = time;
    this.accent.lerp(frame.accent, 0.06);
    const tint = this.shared.uAccent.value.copy(this.accent);
    if (this.mode === 'c') tint.multiplyScalar(0.85);

    // Profil de signal du chapitre, fondu avec le suivant pendant le raccord.
    let from = frame.scene;
    let to = frame.scene;
    let t = 0;
    if (frame.crossing) {
      const parts = frame.crossing.split('-');
      if (parts.length === 2) {
        from = parts[0] as VisualScene;
        to = parts[1] as VisualScene;
        t = smooth(frame.crossingProgress);
      }
    } else if (frame.previous !== frame.scene && frame.mix < 1) {
      from = frame.previous;
      t = smooth(frame.mix);
    }
    const a = SIGNAL_PROFILES[from];
    const b = SIGNAL_PROFILES[to];
    const p = this.profile;
    p.curve = lerp(a.curve, b.curve, t);
    p.grid = lerp(a.grid, b.grid, t);
    p.orbit = lerp(a.orbit, b.orbit, t);
    p.links = lerp(a.links, b.links, t);
    p.convergence = lerp(a.convergence, b.convergence, t);
    p.flow = lerp(a.flow, b.flow, t);
    this.shared.uProf.value.set(p.curve, p.grid, p.orbit, p.links);
    this.shared.uProf2.value.set(p.convergence, p.flow);

    const c = this.composed;
    const radius = Math.max(0.8, c.diameter * 0.5);
    const objectX = pose?.x ?? world.position.x;
    const objectY = pose ? 0 : world.position.y;

    // Nappes : sol (rotation -90° : y local = -z monde) et mur.
    this.sheets.forEach((sheet, index) => {
      const kind = this.sheetKinds[index];
      if (kind === 'wall') {
        const wallY = floorY + 9;
        sheet.group.position.set(0, wallY, COVE_BACK - 0.6);
        sheet.setObject(objectX, objectY - wallY, radius * 1.4);
      } else {
        const drop = kind === 'under' ? -2.6 : this.mode === 'c' ? 0.02 : -0.45;
        sheet.group.position.set(0, floorY + drop, 0);
        sheet.setObject(objectX, -world.position.z, radius);
      }
    });
    if (this.links) {
      this.links.lines.position.set(objectX, floorY + 0.05, world.position.z);
      this.links.lines.scale.setScalar(radius * 1.9);
      this.links.setGain(p.links * (this.mode === 'b' ? 0.9 : 0.5));
    }

    if (this.cove) this.cove.position.set(0, floorY, 0);
    if (this.contact) {
      const hover = Math.max(0, objectY + c.bottom - floorY);
      this.contact.position.set(
        objectX,
        floorY + 0.02,
        pose ? 0 : world.position.z
      );
      const spread = pose
        ? 7.6 * (0.32 + 0.68 * pose.strength)
        : Math.max(2.2, c.diameter * 1.25 + hover * 0.35);
      this.contact.scale.set(spread, spread * 0.7, 1);
      (this.contact.material as MeshBasicMaterial).opacity = pose
        ? 0.46 * pose.strength
        : 0.7 / (1 + hover * 0.35);
    }

    // Lumières : suivre la création, rester constantes d'un chapitre à l'autre.
    if (this.key) {
      this.key.position.set(objectX - 3.2, floorY + 14, 6.5);
      this.key.target.position.set(objectX, floorY + 1.5, 0);
      this.key.shadow.mapSize.setScalar(
        frame.lite || frame.compact ? 512 : 1024
      );
    }
    if (this.wash) {
      // Halo de cyclorama : posé derrière la création, il éclaire le mur sans balayer le sol.
      this.wash.position.set(objectX + 2, floorY + 11, -3);
      this.wash.target.position.set(objectX + 1, floorY + 6.5, COVE_BACK);
    }
    if (this.rim) {
      this.rim.position.set(objectX + 7, objectY + 3.5, -8);
      this.rim.target.position.set(objectX, objectY, 0);
      this.rim.color.copy(this.accent).lerp(new Color('#9db8ff'), 0.55);
    }
    if (this.under) {
      this.under.position.set(objectX, floorY + 0.9, world.position.z + 0.6);
      this.under.color.copy(this.accent);
      this.under.intensity = 18 + p.convergence * 10;
    }
  }

  /** Active l'ombre portée sur les maillages opaques apparus depuis le dernier balayage. */
  private sweep(): void {
    this.host.scene.traverse((object) => {
      // La clé directionnelle du héros porte une ombre à fenêtre fixe : elle
      // découpe le cyclorama en bandes. Les lumières du studio la remplacent.
      if (
        object instanceof DirectionalLight &&
        object.visible &&
        !this.muted.includes(object)
      ) {
        object.visible = false;
        this.muted.push(object);
      }
    });
    if (this.mode === 'b') return;
    this.host.world.traverse((object) => {
      if (this.processed.has(object)) return;
      if (!(object instanceof Mesh)) return;
      this.processed.add(object);
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      const solid = materials.every(
        (material) => !material.transparent && material.opacity >= 0.95
      );
      const flat = object.geometry.type === 'PlaneGeometry';
      if (solid && !flat && !object.castShadow) {
        object.castShadow = true;
        this.shadowed.push(object);
      }
    });
  }
}
