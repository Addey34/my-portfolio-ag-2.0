import {
  BoxGeometry,
  Color,
  MeshBasicMaterial,
  Group,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Euler,
  Matrix4,
  Vector3,
  type BufferGeometry,
  type Texture,
} from 'three';
import {
  FORMATION_BOUNDS,
  JOURNEY_MODULES,
  CELL,
  ORIENT_QUAT,
  type JourneyModule,
} from './journeyFormations';
import { TECH_SLOTS, type TechSlot } from './stackLayout';
import { ACTIVE_CONCEPT, type ConceptState, type PartStyle } from './concepts';
import { buildPartGeometry, geometryKey } from './partGeometry';
import {
  clamp01,
  easeOutBack,
  easeOutCubic,
  lerp,
  smooth,
} from '../hero/heroConcept';
import { createScanUniforms, patchScan } from './scanPatch';
import { FINISHES } from './solutions/finishes';
import { SolutionsMatter } from './solutions/SolutionsMatter';
import { SOLUTIONS_MODULAR } from './solutions/mode';
import { newXf, type Xf } from './solutions/layouts';
import { solvePiece, type SolState } from './solutions/blend';
import { ClockWall } from './ClockWall';
import {
  readClock,
  type ClockOverride,
  type ClockReading,
} from './clockLayout';

/**
 * Matière modulaire programmable : quarante modules persistants dont la
 * formation est une fonction pure de l'avancement du parcours. Rien n'est
 * animé « dans le temps » : le même avancement donne toujours la même image,
 * ce qui rend chaque transformation réversible au défilement.
 */
export interface JourneyFrame {
  /** Ouverture du Hero : 0 (rien) à 1 (monogramme monté). */
  open: number;
  /** Avancement du récit : 0 = Hero, 1 = Approche, 2 = Stack (continu) ; au-delà, Solutions se construit (via `solutions`). */
  journey: number;
  /** Repli vers Solutions : 0 (intact) à 1 (replié). */
  exit: number;
  /** Temps en secondes, figé à 0 en mouvement réduit. */
  time: number;
  animated: boolean;
  /** Exploration du cube de la Stack (déplier, choisir, lire par produit) ; absente hors cabinet. */
  explore?: ExploreFrame;
  /** Reconfiguration de Solutions (construction, configuration, repli) ; absente hors du parcours Solutions. */
  solutions?: SolState;
}

/** Valeurs déjà lissées par le directeur : la matière ne fait que les appliquer. */
export interface ExploreFrame {
  /** Présence du cabinet : 0 (parcours normal) à 1 (cube en exploration). */
  weight: number;
  /** Présence des signaux : le cabinet ou une lecture « par produit » (0 à 1). */
  signal: number;
  /** Déploiement de 0 à 1. */
  amount: number;
  selected: number;
  component: number;
  /** Familles allumées par « Lire par produit » ; `null` = tout le système. */
  lens: readonly boolean[] | null;
  /** Produit lu (indice dans PRODUCT_IDS, −1 = tout le système) et technologies que sa fiche déclare. */
  product: number;
  techOn: readonly boolean[] | null;
  /** Valeurs lissées propres au concept actif (voir `StackConcept.auxTargets`). */
  aux: readonly number[];
}

export interface JourneyContext {
  envMap: Texture | null;
  compact: boolean;
  /** Heure imposée (`?heure=HH:MM`) ; null = heure locale. */
  clock?: ClockOverride | null;
}

interface Part {
  module: JourneyModule;
  mesh: Mesh;
  material: MeshStandardMaterial;
  /** Retard de départ dans chaque transition (0..1 − durée), du bas vers le haut. */
  delay: [number, number];
  lift: number;
  tumble: number;
  /** Ouverture du Hero (blocs seulement). */
  start: number;
  entry: { x: number; y: number; z: number };
  spin: { x: number; y: number; z: number };
  /** Case technologique du module dans le cube de la Stack, s'il en est une. */
  tech: TechSlot | null;
  baseColor: Color;
}

const GOLDEN_ANGLE = 2.399963;
const DIM = new Color('#141821');
const SELECT = new Color('#e0602c');
const LENS_ON = new Color('#d3dbea');
const BLUE = new Color('#7fb2ff');
/** Part de chaque transition occupée par le déplacement d'un module. */
const SPAN = 0.56;

const hash = (value: number): number => {
  const x = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

export class ModularJourney {
  readonly group = new Group();
  private readonly scan = createScanUniforms();
  private readonly parts: Part[] = [];
  private readonly wall: ClockWall;
  private readonly hits: Mesh[] = [];
  private readonly hitGeometries = new Map<string, BoxGeometry>();
  private readonly state: ConceptState = {
    on: 0,
    signal: 0,
    amount: 0,
    selected: 0,
    component: -1,
    product: -1,
    family: null,
    techOn: null,
    aux: [],
    compact: false,
    time: 0,
  };
  private readonly compact: boolean;
  private readonly yawAxis = new Vector3(0, 1, 0);
  private readonly hitMaterial = new MeshBasicMaterial({ visible: false });
  private readonly fixedClock: ClockOverride | null;
  private readonly date = new Date();
  private readonly geometries = new Map<string, BufferGeometry>();
  private readonly tmpQuat = new Quaternion();
  private readonly tmpQuatB = new Quaternion();
  private readonly tmpEuler = new Euler();
  private readonly fromQuat = new Quaternion();
  private readonly toQuat = new Quaternion();
  private readonly turnQuat = new Quaternion();
  private readonly turnTarget = new Quaternion();
  private readonly solutions: SolutionsMatter | null;
  /** Hauteur (cellules) du centre de la sculpture dans le repère de la Stack, avant le pivot. */
  private readonly centreY: number;
  private readonly podFrom: Xf = newXf();
  private readonly podTo: Xf = newXf();
  private readonly podQ = new Quaternion();

  constructor(context: JourneyContext) {
    const ranked = JOURNEY_MODULES.filter((m) => m.poses[0].present)
      .slice()
      .sort(
        (a, b) =>
          (a.id.startsWith('a-') ? 0 : 100) +
          a.poses[0].x * 4 +
          a.poses[0].y * 0.3 -
          ((b.id.startsWith('a-') ? 0 : 100) +
            b.poses[0].x * 4 +
            b.poses[0].y * 0.3)
      );
    this.fixedClock = context.clock ?? null;
    const crowns = new Map<string, Mesh>();
    this.compact = context.compact;
    this.wall = new ClockWall(context.envMap, this.scan);
    this.group.add(this.wall.mesh);
    JOURNEY_MODULES.forEach((module, index) => {
      const spec = FINISHES[module.finish];
      const material = new MeshStandardMaterial({
        color: spec.color,
        metalness: spec.metalness,
        roughness: spec.roughness,
        envMap: context.envMap,
        envMapIntensity: spec.env,
        emissive: new Color('#7fb2ff'),
        emissiveIntensity: 0,
        transparent: spec.opacity !== undefined,
        opacity: spec.opacity ?? 1,
        depthWrite: spec.opacity === undefined,
      });
      if (module.finish !== 'glass') patchScan(material, this.scan);
      const key = geometryKey(module);
      let geometry = this.geometries.get(key);
      if (!geometry) {
        geometry = buildPartGeometry(module);
        this.geometries.set(key, geometry);
      }
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = module.finish !== 'glass';
      mesh.receiveShadow = true;
      const rank = Math.max(0, ranked.indexOf(module));
      const angle = rank * GOLDEN_ANGLE;
      const seed = index + 1;
      // Les modules du bas se posent d'abord : la construction monte avec l'ouvrage.
      const delay = (segment: 0 | 1): number => {
        const bounds = FORMATION_BOUNDS[segment + 1];
        const pose = module.poses[segment + 1];
        const rise = pose.y / (bounds.height || 1);
        // Balayage de la gauche vers la droite et du bas vers le haut : un chantier, pas un nuage.
        const sweep = (pose.x / (bounds.width || 1) + 0.5) * 0.45;
        return (
          clamp01(rise * 0.5 + sweep + hash(seed + segment * 7) * 0.05) *
          (1 - SPAN - 0.14)
        );
      };
      this.parts.push({
        module,
        mesh,
        material,
        delay: [delay(0), delay(1)],
        lift: 0.9 + hash(seed * 3) * 1.1,
        tumble: (hash(seed * 5) - 0.5) * 0.3,
        start: 0.04 + (rank / ranked.length) * 0.56,
        entry: {
          x: Math.cos(angle) * 3.4,
          y: Math.sin(angle) * 2.1,
          z: -2.6 - (rank % 3) * 0.5,
        },
        spin: {
          x: Math.sin(angle * 1.7) * 0.9,
          y: Math.cos(angle * 1.3) * 1.2,
          z: Math.sin(angle * 0.7) * 0.8,
        },
        tech: module.tech >= 0 ? TECH_SLOTS[module.tech] : null,
        baseColor: new Color(spec.color),
      });
      const tech = module.tech >= 0 ? TECH_SLOTS[module.tech] : null;
      if (tech) {
        // Boîte de clic invisible, sur la couche 2 du cabinet, portée par le module qui se déplie.
        const [hw, hh, hd] = module.hit?.size ?? module.size;
        const hitKey = `${hw}x${hh}x${hd}`;
        let hitGeometry = this.hitGeometries.get(hitKey);
        if (!hitGeometry) {
          hitGeometry = new BoxGeometry(hw * CELL, hh * CELL, hd * CELL);
          this.hitGeometries.set(hitKey, hitGeometry);
        }
        const hit = new Mesh(hitGeometry, this.hitMaterial);
        const centre = module.hit?.center ?? [0, 0, 0];
        hit.position.set(centre[0] * CELL, centre[1] * CELL, centre[2] * CELL);
        hit.name = 'JOURNEY / hit ' + tech.id;
        hit.userData.part = tech.family;
        hit.userData.component = tech.index;
        hit.layers.set(2);
        mesh.add(hit);
        this.hits.push(hit);
      }
      this.group.add(mesh);
      if (module.id.startsWith('modu-')) crowns.set(module.id, mesh);
    });
    const ring = JOURNEY_MODULES.find((m) => m.id === 'modu-chaine-0');
    this.centreY = ring ? ring.poses[2].y : 0;
    this.solutions = SOLUTIONS_MODULAR
      ? new SolutionsMatter(context.envMap, this.scan, crowns)
      : null;
    if (this.solutions) this.group.add(this.solutions.group);
  }

  /** Emprise de la formation courante, en unités monde (interpolée comme les modules). */
  extent(journey: number): { width: number; height: number } {
    const segment = Math.min(1, Math.floor(clamp01(journey / 2) * 2));
    const t = clamp01(journey - segment);
    const a = FORMATION_BOUNDS[segment];
    const b = FORMATION_BOUNDS[segment + 1];
    // La Stack se montre en trois-quarts : sa largeur apparente dépasse celle de son emprise.
    const widen = segment === 1 ? ACTIVE_CONCEPT.view.widen : 1;
    return {
      width: lerp(a.width, b.width * widen, t) * CELL,
      height: lerp(a.height, b.height, t) * CELL,
    };
  }

  productMeshes() {
    return this.solutions?.inspectionMeshes() ?? [];
  }

  update(frame: JourneyFrame): void {
    const journey = Math.max(0, Math.min(2, frame.journey));
    const sol = this.solutions && frame.solutions ? frame.solutions : null;
    const solving = sol !== null && SolutionsMatter.active(sol);
    const segment = Math.min(1, Math.floor(journey)) as 0 | 1;
    const t = journey - segment;
    const centreY = FORMATION_BOUNDS[2].height / 2;
    // Balayage : actif seulement pendant une transformation, du bas vers le haut de l'ouvrage.
    const sweeping = frame.animated && t > 0.02 && t < 0.98;
    (this.scan.uGroupInverse.value as Matrix4)
      .copy(this.group.matrixWorld)
      .invert();
    const heightNow =
      lerp(
        FORMATION_BOUNDS[segment].height,
        FORMATION_BOUNDS[segment + 1].height,
        t
      ) * CELL;
    this.scan.uScanY.value = (smooth(t) - 0.5) * (heightNow + 1.2);
    this.scan.uScanAmount.value = sweeping ? Math.sin(Math.PI * t) * 0.3 : 0;
    // Pivot au centre de la formation : la rotation de caméra ne fait pas glisser l'ouvrage.
    const pivotY =
      lerp(
        FORMATION_BOUNDS[segment].height,
        FORMATION_BOUNDS[segment + 1].height,
        t
      ) / 2;
    // Heure : réelle, ou figée à mi-minute en mouvement réduit (aucune bascule).
    this.date.setTime(Date.now());
    const clock: ClockReading = frame.animated
      ? readClock(this.date, this.fixedClock)
      : { ...readClock(this.date, this.fixedClock), seconds: 30 };
    const explore = frame.explore;
    const stackness = clamp01((journey - 1.9) / 0.1);
    const exploreOn = explore ? explore.weight * stackness : 0;
    const signalOn = explore ? explore.signal * stackness : 0;
    // État commun du concept de Stack : le même pour les modules et pour les cubes de l'horloge.
    const state = this.state;
    state.on = exploreOn;
    state.signal = signalOn;
    state.amount = explore ? explore.amount * exploreOn : 0;
    state.selected = explore ? explore.selected : 0;
    state.component = explore ? explore.component : -1;
    state.product = explore ? explore.product : -1;
    state.family = explore ? explore.lens : null;
    state.techOn = explore ? explore.techOn : null;
    state.aux = explore ? explore.aux : [];
    state.compact = this.compact;
    state.time = frame.animated ? frame.time : 0;
    this.wall.update({
      segment,
      t,
      exit: sol ? 0 : frame.exit,
      time: state.time,
      solutions: sol,
      centreY: this.centreY - pivotY,
      state,
      pivotY,
      clock,
      animated: frame.animated,
    });
    for (const part of this.parts) {
      const { module, mesh } = part;
      const from = module.poses[segment];
      const to = module.poses[segment + 1];
      const delay = part.delay[segment];
      const raw = clamp01((t - delay) / SPAN);
      const q = smooth(raw);
      const arc = Math.sin(Math.PI * q);
      // Un bloc qui naît ou se replie reste sur la pose où il est présent : il
      // ne traverse pas la scène (les blocs se replient à leur place du Hero
      // pour libérer les cubes de l'horloge, puis renaissent dans la Stack).
      const travel =
        from.present === to.present || part.tech ? q : to.present ? 1 : 0;
      let x = lerp(from.x, to.x, travel);
      let y = lerp(from.y, to.y, travel) + arc * 0.35;
      let z = lerp(from.z, to.z, travel) + arc * part.lift;
      this.fromQuat.set(...ORIENT_QUAT[from.orient]);
      this.toQuat.set(...ORIENT_QUAT[to.orient]);
      this.tmpQuat.copy(this.fromQuat).slerp(this.toQuat, q);
      // Lacet propre à la pièce (secteurs d'anneau) : de 0 à la pose de la Stack, puis celui du concept.
      let yaw = lerp(from.yaw, to.yaw, q);
      if (frame.animated && arc > 0.001) {
        // Un léger culbutage en vol : la pièce se réaligne avant de se verrouiller.
        this.tmpEuler.set(0, arc * part.tumble, arc * part.tumble * 0.4);
        this.tmpQuatB.setFromEuler(this.tmpEuler);
        this.tmpQuat.multiply(this.tmpQuatB);
      }
      let scale =
        from.present === to.present
          ? from.present
            ? 1
            : 0
          : to.present
            ? easeOutBack(clamp01(raw * 1.15))
            : 1 - smooth(raw * 1.2);
      // Cabinet de la Stack : le concept déplie ses pièces, la famille et la technologie choisies avancent.
      // Décor animé du concept (roues qui tournent, couches qui s'écartent) : à chaque image, même hors cabinet.
      const style = part.tech
        ? ACTIVE_CONCEPT.live ||
          state.on > 0.001 ||
          state.signal > 0.001 ||
          state.amount > 0
          ? ACTIVE_CONCEPT.part(module.tech, state)
          : null
        : module.kind === 'part' && ACTIVE_CONCEPT.extra
          ? ACTIVE_CONCEPT.extra(module.id, state)
          : null;
      if (style) {
        x += style.dx * q;
        y += style.dy * q;
        z += style.dz * q;
        yaw += style.yaw;
      }
      // Repli vers Solutions : les modules reviennent vers le centre, du haut vers le bas.
      if (!sol && frame.exit > 0) {
        const c = smooth(
          (frame.exit - (1 - part.delay[1] / (1 - SPAN - 0.14)) * 0.35) / 0.65
        );
        x = lerp(x, 0, c * 0.85);
        y = lerp(y, centreY, c * 0.85);
        z = lerp(z, 0, c * 0.85);
        scale *= 1 - c;
      }
      // Ouverture du Hero : les blocs arrivent par des rails différents et se verrouillent.
      let flash = 0;
      if (frame.open < 1 && module.poses[0].present && journey < 0.001) {
        const built = frame.open;
        const rawOpen = clamp01((built - part.start) / 0.3);
        const travel = 1 - easeOutCubic(rawOpen);
        const snap = easeOutBack(clamp01(rawOpen * 1.06));
        const settle = lerp(1, 0, Math.min(1, snap));
        x += (part.entry.x * travel) / CELL;
        y += (part.entry.y * travel) / CELL;
        z += (part.entry.z * travel) / CELL;
        this.tmpEuler.set(
          part.spin.x * settle,
          part.spin.y * settle,
          part.spin.z * settle
        );
        this.tmpQuatB.setFromEuler(this.tmpEuler);
        this.tmpQuat.multiply(this.tmpQuatB);
        scale *= clamp01(rawOpen * 6);
        const sinceLock = built - (part.start + 0.3);
        flash =
          sinceLock > 0
            ? Math.max(0, 1 - sinceLock / 0.09)
            : rawOpen > 0.7
              ? ((rawOpen - 0.7) / 0.3) * 0.25
              : 0;
      } else if (frame.animated && raw > 0 && raw < 1.18) {
        // Impulsion de verrouillage à l'arrivée d'une transition, puis extinction.
        const since = (t - delay - SPAN) / 0.08;
        flash =
          since > 0
            ? Math.max(0, 1 - since)
            : raw > 0.78
              ? ((raw - 0.78) / 0.22) * 0.35
              : 0;
      }
      if (yaw !== 0) {
        this.tmpQuatB.setFromAxisAngle(this.yawAxis, yaw);
        this.tmpQuat.multiply(this.tmpQuatB);
      }
      // Orientation complète décidée par le concept : elle naît de l'identité avec l'arrivée de la pièce.
      if (style?.turn) {
        this.turnTarget.set(...style.turn);
        this.turnQuat.identity().slerp(this.turnTarget, q);
        this.tmpQuat.premultiply(this.turnQuat);
      }
      mesh.position.set(x * CELL, (y - pivotY) * CELL, z * CELL);
      mesh.quaternion.copy(this.tmpQuat);
      mesh.scale.setScalar(Math.max(0.0001, scale));
      mesh.visible = scale > 0.002;
      if (solving && sol) {
        if (module.id.startsWith('modu-')) mesh.visible = false;
        else if (part.tech)
          this.blendPod(mesh, module.tech, sol, state.time, pivotY);
      }
      part.material.emissiveIntensity =
        module.finish === 'glass' ? flash * 0.12 : flash * 0.4;
      if (part.tech || style) this.paintTech(part, style);
    }
    if (this.solutions && sol)
      this.solutions.update(sol, state.time, this.centreY - pivotY);
  }

  /** Module technologique repris par Solutions : il rejoint sa place dans la configuration. */
  private blendPod(
    mesh: Mesh,
    tech: number,
    sol: SolState,
    time: number,
    pivotY: number
  ): void {
    const from = this.podFrom;
    from.x = mesh.position.x;
    from.y = mesh.position.y;
    from.z = mesh.position.z;
    from.sx = mesh.scale.x;
    from.sy = mesh.scale.x;
    from.sz = mesh.scale.x;
    from.qx = mesh.quaternion.x;
    from.qy = mesh.quaternion.y;
    from.qz = mesh.quaternion.z;
    from.qw = mesh.quaternion.w;
    from.tone = 0;
    from.glow = 0;
    const to = this.podTo;
    solvePiece('pod', tech, tech, from, sol, time, this.centreY - pivotY, to);
    mesh.position.set(to.x, to.y, to.z);
    mesh.quaternion.copy(this.podQ.set(to.qx, to.qy, to.qz, to.qw));
    mesh.scale.setScalar(Math.max(0.0001, to.sx));
    mesh.visible = to.sx > 0.002;
  }

  /**
   * Signal d'une technologie, décidé par le concept : accent sur la famille
   * ou la technologie choisie, atténuation de ce que le produit lu ne
   * déclare pas. Tout revient à la matière au repos quand les signaux s'éteignent.
   */
  private paintTech(part: Part, style: PartStyle | null): void {
    const { material } = part;
    const color = material.color.copy(part.baseColor);
    material.emissive.copy(BLUE);
    if (!style) return;
    if (style.dim > 0) color.lerp(DIM, style.dim);
    if (style.glow > 0) {
      material.emissive.copy(style.accent > 0 ? SELECT : LENS_ON);
      material.emissiveIntensity = style.glow;
    }
  }

  /** Cibles de clic du cube : une boîte par technologie (couche 2), famille et rang dans `userData`. */
  hitMeshes(): Mesh[] {
    return this.hits;
  }

  dispose(): void {
    for (const geometry of this.geometries.values()) geometry.dispose();
    for (const part of this.parts) part.material.dispose();
    this.wall.dispose();
    this.solutions?.dispose();
    for (const geometry of this.hitGeometries.values()) geometry.dispose();
    this.hitMaterial.dispose();
  }
}
