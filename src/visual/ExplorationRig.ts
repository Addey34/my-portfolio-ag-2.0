import {
  BoxGeometry,
  CanvasTexture,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Vector2,
  Vector3,
} from 'three';
import {
  EXPLORATION_PART_COUNT,
  letterOpening,
  type ExplorationKind,
  type ExplorationState,
} from './explorationState';
import type { VisualScene } from './types';

type Rest = {
  node: Object3D;
  position: Vector3;
  quaternion: Quaternion;
  scale: Vector3;
  visible: boolean;
};
type Product = Exclude<ExplorationKind, 'stack' | 'contact'>;

/** Surcouche locale après la pose narrative : restaurée avant le rendu suivant. */
export class ExplorationRig {
  private readonly rest: Rest[] = [];
  private applied = false;
  private kind: ExplorationKind | null = null;
  private weight = 0;
  private selected = 0;
  private component = -1;
  private amount = 0;
  /** Cube de la Stack du parcours modulaire : il porte lui-même l'exploration (voir JourneyDirector). */
  private journeyStack = false;
  private journeyProducts: InstancedMesh[] = [];
  private readonly sectionPoses = [
    new Object3D(),
    new Object3D(),
    new Object3D(),
  ];
  private turn = 0;
  private opening = letterOpening(0);
  private lastTime = 0;
  private publishedRevision = -1;
  private publishedKind: ExplorationKind | null = null;
  private publishedSettled = false;
  private publishedScene: VisualScene | null = null;
  private cube: Object3D | null = null;
  private parts: Object3D[] = [];
  private letterGroup: Object3D | null = null;
  private letter: Object3D | null = null;
  private hinge: Object3D | null = null;
  private seal: Object3D | null = null;
  private paper: Object3D | null = null;
  private readonly plates: Mesh<PlaneGeometry, MeshStandardMaterial>[] = [];
  private readonly proxies: Mesh[] = [];
  private readonly hitTargets: Record<ExplorationKind, Mesh[]> = {
    stack: [],
    contact: [],
    galaxy: [],
    ludora: [],
    magnotes: [],
  };
  private readonly products = new Map<
    Product,
    { root: Object3D; parts: Object3D[] }
  >();
  private readonly productHits = new Map<Object3D, number>();
  private readonly proxyMaterial = new MeshBasicMaterial({ visible: false });
  private readonly geometries: (BoxGeometry | PlaneGeometry)[] = [];
  private readonly textures: CanvasTexture[] = [];
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly frontLights: {
    material: MeshStandardMaterial;
    intensity: number;
    part: number;
  }[] = [];
  private readonly ray = new Raycaster();
  private readonly pointer = new Vector2();
  private readonly point = new Vector3();
  private readonly targetScale = new Vector3();

  constructor(private readonly world: Group) {
    this.watch(world);
    this.ray.layers.set(2);
    // Les objets du parcours restent sur la couche de rendu normale.
    this.ray.layers.enable(0);
  }

  private watch(node: Object3D): void {
    this.rest.push({
      node,
      // Un GLB peut arriver pendant l'examen d'un autre objet : sa pose initiale
      // doit déjà être restaurable avant sa première image d'exploration.
      position: node.position.clone(),
      quaternion: node.quaternion.clone(),
      scale: node.scale.clone(),
      visible: node.visible,
    });
  }

  installCube(cube: Object3D, parts: Object3D[]): void {
    this.cube = cube;
    this.parts = parts;
    this.watch(cube);
    const geometry = new PlaneGeometry(0.7, 0.7);
    const proxy = new BoxGeometry(1, 1, 1.65);
    this.geometries.push(geometry, proxy);
    const texture = this.engraving();
    const colors = ['#8fc3e8', '#6fe0ea', '#e8a3d6', '#e7b95c'];
    parts.forEach((part, index) => {
      this.watch(part);
      const seen = new Set<MeshStandardMaterial>();
      part.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        for (const material of Array.isArray(node.material)
          ? node.material
          : [node.material]) {
          if (
            material instanceof MeshStandardMaterial &&
            material.name.includes('rune') &&
            !seen.has(material)
          ) {
            seen.add(material);
            this.frontLights.push({
              material,
              intensity: material.emissiveIntensity,
              part: index,
            });
          }
        }
      });
      const material = new MeshStandardMaterial({
        map: texture,
        color: colors[index],
        emissive: colors[index],
        emissiveMap: texture,
        emissiveIntensity: 0.15,
        metalness: 0.72,
        roughness: 0.4,
        side: DoubleSide,
      });
      this.materials.push(material);
      const plate = new Mesh(geometry, material);
      plate.name = 'EXPLORATION / engraved interior ' + index;
      plate.position.z = -0.765;
      plate.rotation.y = Math.PI;
      plate.visible = false;
      plate.layers.set(2);
      part.add(plate);
      this.plates.push(plate);
      this.watch(plate);
      this.addProxy(part, proxy, index, 'stack');
    });
  }

  /**
   * Parcours modulaire : le cube de la Stack est la sculpture explorée. Le
   * directeur applique lui-même déploiement, rotation et signaux ; le rig ne
   * garde que la présence du cabinet, la sélection et les cibles de clic.
   */
  installJourneyStack(hits: Mesh[]): void {
    this.journeyStack = true;
    this.hitTargets.stack = hits;
  }

  installJourneyProducts(meshes: InstancedMesh[]): void {
    this.journeyProducts = meshes;
  }

  /** État de la matière modulaire, ou null hors cabinet. */
  journeyState(): {
    kind: Product | 'stack';
    weight: number;
    selected: number;
    component: number;
    amount: number;
    turn: number;
  } | null {
    if (
      !this.kind ||
      this.kind === 'contact' ||
      !this.weight ||
      (this.kind === 'stack'
        ? !this.journeyStack
        : !this.journeyProducts.length)
    )
      return null;
    return {
      kind: this.kind,
      weight: this.weight,
      selected: this.selected,
      component: this.component,
      amount: this.amount,
      turn: this.turn,
    };
  }

  installLetter(root: Object3D): void {
    const letter = root.getObjectByName('LETTER__letter_pivot');
    const hinge = root.getObjectByName('LETTER__flap_hinge');
    const seal = root.getObjectByName('LETTER__seal_pivot');
    const paper = root.getObjectByName('LETTER__paper_pivot');
    if (!letter || !hinge || !seal || !paper) return;
    this.letterGroup = root;
    this.letter = letter;
    this.hinge = hinge;
    this.seal = seal;
    this.paper = paper;
    this.watch(root);
    this.watch(letter);
    this.watch(hinge);
    this.watch(seal);
    this.watch(paper);
    const proxy = new BoxGeometry(1.94, 1.14, 0.12);
    this.geometries.push(proxy);
    this.addProxy(letter, proxy, 0, 'contact');
  }

  installProduct(
    kind: Product,
    root: Object3D,
    parts: readonly (Object3D | undefined)[]
  ): void {
    const nodes = parts.filter((part): part is Object3D => !!part);
    if (nodes.length !== EXPLORATION_PART_COUNT[kind]) return;
    this.products.set(kind, { root, parts: nodes });
    this.watch(root);
    nodes.forEach((part, index) => {
      this.watch(part);
      // Les mailles existantes évitent un volume plein dans le vide des anneaux.
      part.traverse((node) => {
        if (!(node instanceof Mesh)) return;
        this.hitTargets[kind].push(node);
        this.productHits.set(node, index);
      });
    });
  }

  private addProxy(
    parent: Object3D,
    geometry: BoxGeometry,
    index: number,
    kind: ExplorationKind
  ): void {
    // Le cube du parcours modulaire a ses propres cibles : celles de l'ancien cube restent hors jeu.
    if (kind === 'stack' && this.journeyStack) return;
    const proxy = new Mesh(geometry, this.proxyMaterial);
    proxy.name = 'EXPLORATION / hit proxy';
    proxy.userData.part = index;
    proxy.layers.set(2);
    parent.add(proxy);
    this.proxies.push(proxy);
    this.hitTargets[kind].push(proxy);
  }

  private engraving(): CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const size = canvas.width;
      ctx.fillStyle = '#293a44';
      ctx.fillRect(0, 0, size, size);
      ctx.strokeStyle = '#8caab7';
      ctx.lineWidth = 1;
      for (let i = 24; i < size - 20; i += 20) {
        ctx.beginPath();
        ctx.moveTo(24, i);
        ctx.lineTo(size - 24, i);
        ctx.stroke();
      }
      ctx.strokeStyle = '#dfbf7d';
      ctx.lineWidth = 3;
      ctx.strokeRect(14, 14, size - 28, size - 28);
      ctx.fillStyle = '#e8cf9a';
      ctx.font = '500 ' + Math.round(size * 0.31) + 'px Georgia';
      ctx.textAlign = 'center';
      ctx.fillText('AG', size / 2, size * 0.48);
      ctx.font = Math.round(size * 0.04) + 'px monospace';
      ctx.fillText('01   /   02   /   03', size / 2, size * 0.64);
      ctx.beginPath();
      ctx.moveTo(size * 0.2, size * 0.8);
      ctx.lineTo(size * 0.5, size * 0.72);
      ctx.lineTo(size * 0.8, size * 0.8);
      ctx.stroke();
    }
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    this.textures.push(texture);
    return texture;
  }

  /** Le cabinet de la Stack vit dans la matière du parcours : il ne dépend pas de l'ancienne scène. */
  journeyReady(): boolean {
    return this.journeyStack;
  }

  ready(kind: ExplorationKind): boolean {
    if (kind === 'stack') return this.journeyStack || this.parts.length === 4;
    if (kind === 'contact') return !!this.hinge;
    return this.journeyProducts.length > 0 || this.products.has(kind);
  }

  restore(): void {
    if (!this.applied) return;
    for (const record of this.rest) {
      record.node.position.copy(record.position);
      record.node.quaternion.copy(record.quaternion);
      record.node.scale.copy(record.scale);
      record.node.visible = record.visible;
    }
    this.applied = false;
    for (const light of this.frontLights)
      light.material.emissiveIntensity = light.intensity;
  }

  reset(): void {
    this.restore();
    this.kind = null;
    this.weight = 0;
  }

  apply(
    state: Readonly<ExplorationState> | undefined,
    scene: VisualScene,
    width: number,
    height: number,
    time: number,
    immediate: boolean
  ): void {
    const active = state?.kind ?? null;
    if (active && active === scene && this.ready(active)) {
      this.kind = active;
      this.selected = state!.selected;
      this.component = state!.component;
      this.turn = state!.turn;
      if (this.amount !== state!.amount) {
        this.amount = state!.amount;
        this.opening = letterOpening(this.amount);
      }
    }
    if (!this.kind || this.kind !== scene) {
      this.kind = null;
      this.weight = 0;
      return;
    }
    const target = active ? 1 : 0;
    const delta =
      this.lastTime && time ? Math.min(50, time - this.lastTime) : 16;
    this.lastTime = time;
    this.weight = immediate
      ? target
      : this.weight + (target - this.weight) * (1 - Math.exp(-delta / 85));
    if (Math.abs(target - this.weight) < 0.002) this.weight = target;
    if (!this.weight) {
      this.kind = null;
      return;
    }
    // Le cube du parcours se pose lui-même : aucune pose du monde à restaurer.
    if (this.journeyState()) return;
    for (const record of this.rest) {
      record.position.copy(record.node.position);
      record.quaternion.copy(record.node.quaternion);
      record.scale.copy(record.node.scale);
      record.visible = record.node.visible;
    }
    this.applied = true;
    const mix = this.weight;
    const compact = width <= 980;
    const short = compact && height <= 600;
    const stageHeight = short
      ? Math.max(88, Math.min(132, height * 0.24))
      : compact
        ? Math.max(180, Math.min(260, height * 0.3))
        : Math.min(400, height * 0.44);
    const centerY = short
      ? 64 + stageHeight / 2
      : compact
        ? 132 + stageHeight / 2
        : height * 0.24 + stageHeight / 2;
    this.world.position.x +=
      ((((compact ? 0.5 : 0.72) - 0.5) * 11.516 * width) / height -
        this.world.position.x) *
      mix;
    this.world.position.y +=
      ((0.5 -
        (centerY + stageHeight * (this.kind === 'stack' ? 0.075 : 0.11)) /
          height) *
        11.516 -
        this.world.position.y) *
      mix;
    this.world.scale.lerp(
      this.targetScale.setScalar(
        (stageHeight * 0.88 * 11.516) /
          height /
          (this.kind === 'stack' ? 3.8 : 3.2)
      ),
      mix
    );
    if (this.kind === 'stack' && this.cube) {
      this.cube.scale.lerp(this.targetScale.setScalar(1), mix);
      this.cube.rotation.x += (-0.12 - this.cube.rotation.x) * mix;
      this.cube.rotation.y += (0.28 - this.cube.rotation.y) * mix;
      this.cube.rotation.z *= 1 - mix;
      for (const light of this.frontLights)
        light.material.emissiveIntensity =
          light.part === this.selected ? 1.55 : 0.48;
      for (let i = 0; i < 4; i++) {
        const part = this.parts[i];
        const selected = i === this.selected;
        const spread = 1.05 + this.amount * 1.15;
        part.position.x +=
          ((i % 2 ? 0.5 : -0.5) * spread - part.position.x) * mix;
        part.position.y +=
          ((i < 2 ? 0.5 : -0.5) * spread - part.position.y) * mix;
        part.position.z +=
          ((selected ? this.amount * 1.15 : -this.amount * 0.12) -
            part.position.z) *
          mix;
        part.rotation.y += selected ? this.turn * mix : 0;
        part.rotation.z += selected ? this.turn * 0.06 * mix : 0;
        this.plates[i].visible = true;
        this.plates[i].material.emissiveIntensity = selected ? 0.65 : 0.08;
      }
    } else if (
      this.kind === 'contact' &&
      this.letterGroup &&
      this.letter &&
      this.hinge &&
      this.seal &&
      this.paper
    ) {
      this.letterGroup.scale.lerp(
        this.targetScale.setScalar(short ? 1.68 : 1.34),
        mix
      );
      this.letterGroup.position.x *= 1 - mix;
      this.letterGroup.position.y *= 1 - mix;
      this.letterGroup.rotation.y +=
        (0.1 + this.turn * 0.35 - this.letterGroup.rotation.y) * mix;
      this.letter.rotation.x *= 1 - mix;
      this.letter.rotation.y *= 1 - mix;
      this.letter.rotation.z *= 1 - mix;
      this.letter.position.y *= 1 - mix;
      this.letter.scale.lerp(this.targetScale.setScalar(1), mix);
      // Le rabat bascule vers le visiteur puis se couche derrière le papier.
      this.hinge.rotation.x -= Math.PI * 1.07 * this.opening.flap * mix;
      const release = this.opening.seal * mix;
      this.seal.position.x += release * release * 1.18;
      this.seal.position.y -= release * (2 - release) * 0.26;
      this.seal.position.z += Math.sin(release * Math.PI) * 0.12;
      this.seal.rotation.z -= release * 0.28;
      this.paper.position.y += this.opening.paper * 0.69 * mix;
    } else if (this.kind !== 'stack' && this.kind !== 'contact') {
      this.applyProduct(this.kind, mix);
    }
  }

  private applyProduct(kind: Product, mix: number): void {
    const product = this.products.get(kind);
    if (!product) return;
    const { root, parts } = product;
    root.position.multiplyScalar(1 - mix);
    root.scale.lerp(
      this.targetScale.setScalar(kind === 'ludora' ? 0.78 : 0.94),
      mix
    );
    root.rotation.y += (this.turn * 0.34 - root.rotation.y) * mix;
    const amount = this.amount * mix;
    parts.forEach((node, index) => {
      const selected = index === this.selected;
      if (kind === 'galaxy') {
        // Déplier les plans optiques autour de l'axe, sans grandeur astronomique.
        node.rotation.y *= 1 - mix;
        node.position.y += (index - 1) * amount * 0.63;
        node.position.z += selected ? amount * 0.46 : 0;
        node.rotateX(selected ? (0.18 + this.amount * 0.7) * mix : 0);
      } else if (kind === 'ludora') {
        // L'autorité se soulève, les répliques se dégagent sur leurs rayons.
        node.position.y +=
          index === 0 ? amount * 0.8 : selected ? amount * 0.46 : 0;
        if (index > 0) {
          node.position.x *= 1 + amount * 0.34;
          node.position.z *= 1 + amount * 0.34;
        }
        if (selected) node.rotateY(amount * 0.54);
      } else if (selected) {
        // La fiche extraite vient au premier plan tout en gardant son adresse.
        node.position.y += amount * 0.28;
        node.position.z += amount * 1.15;
        node.scale.multiplyScalar(1 + amount * 0.48);
        node.rotateX(-amount * 0.34);
      }
    });
  }

  pick(
    clientX: number,
    clientY: number,
    width: number,
    height: number,
    camera: PerspectiveCamera
  ): number | null {
    return (
      this.pickDetail(clientX, clientY, width, height, camera)?.part ?? null
    );
  }

  pickDetail(
    clientX: number,
    clientY: number,
    width: number,
    height: number,
    camera: PerspectiveCamera
  ): { part: number; component: number } | null {
    if (!this.kind || this.weight < 0.1) return null;
    this.pointer.set((clientX / width) * 2 - 1, 1 - (clientY / height) * 2);
    this.ray.setFromCamera(this.pointer, camera);
    if (
      this.kind !== 'stack' &&
      this.kind !== 'contact' &&
      this.journeyProducts.length
    ) {
      // La boîte des instances change à chaque pose. La recalculer seulement à l'appui.
      for (const mesh of this.journeyProducts) {
        mesh.updateWorldMatrix(true, false);
        mesh.computeBoundingSphere();
      }
      const hit = this.ray.intersectObjects(this.journeyProducts, false)[0];
      if (hit?.instanceId === undefined) return null;
      const part = (hit.object.userData.sections as Uint8Array)[hit.instanceId];
      return { part, component: -1 };
    }
    this.world.updateMatrixWorld(true);
    // Liste locale préindexée ; aucun parcours de scène, uniquement à l'appui.
    const hit = this.ray.intersectObjects(this.hitTargets[this.kind], false)[0];
    if (!hit) return null;
    const part =
      this.productHits.get(hit.object) ?? Number(hit.object.userData.part);
    const component = Number(hit.object.userData.component);
    return { part, component: Number.isFinite(component) ? component : -1 };
  }

  /** Publier une pièce réelle par zone sans ajouter de proxy à la scène. */
  private productPoses(): Object3D[] {
    const matrix = new Matrix4();
    const sizes = [0, 0, 0];
    for (const mesh of this.journeyProducts) {
      const sections = mesh.userData.sections as Uint8Array;
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix);
        const area = sections[i];
        const size = matrix.determinant();
        if (size <= sizes[area]) continue;
        sizes[area] = size;
        const pose = this.sectionPoses[area];
        pose.name = `${this.kind}-${area}`;
        matrix
          .premultiply(mesh.matrixWorld)
          .decompose(pose.position, pose.quaternion, pose.scale);
      }
    }
    return this.sectionPoses;
  }

  publish(
    canvas: HTMLCanvasElement,
    camera: PerspectiveCamera,
    state: Readonly<ExplorationState> | undefined,
    scene: VisualScene
  ): boolean {
    const revision = state?.revision ?? 0;
    const settled = this.weight === 1 || this.weight === 0;
    if (
      state?.dragging ||
      (revision === this.publishedRevision &&
        this.kind === this.publishedKind &&
        settled === this.publishedSettled &&
        scene === this.publishedScene)
    )
      return false;
    this.publishedRevision = revision;
    this.publishedKind = this.kind;
    this.publishedSettled = settled;
    this.publishedScene = scene;
    const nodes =
      this.journeyProducts.length &&
      this.kind &&
      this.kind !== 'stack' &&
      this.kind !== 'contact'
        ? this.productPoses()
        : scene === 'stack'
          ? this.parts
          : scene === 'contact' && this.letter
            ? [this.letter]
            : this.kind && this.kind !== 'stack' && this.kind !== 'contact'
              ? (this.products.get(this.kind)?.parts ?? [])
              : [];
    canvas.dataset.explorationPose = JSON.stringify({
      kind: this.kind,
      scene,
      weight: this.weight,
      revision: state?.revision,
      selected: this.selected,
      hinge: this.hinge?.rotation.x,
      paperVisible:
        !!this.paper &&
        this.kind === 'contact' &&
        this.opening.paper * this.weight > 0.001,
      paperMatrix: this.paper?.matrixWorld.toArray(),
      flapMatrix: this.hinge?.matrixWorld.toArray(),
      frontEmission: this.frontLights.map(
        (light) => light.material.emissiveIntensity
      ),
      parts: nodes.map((node) => {
        this.point.set(0, 0, 0.5);
        node.localToWorld(this.point);
        this.point.project(camera);
        return {
          name: node.name,
          position: node.position.toArray(),
          rotation: [node.rotation.x, node.rotation.y, node.rotation.z],
          matrix: node.matrixWorld.toArray(),
          screen: [
            ((this.point.x + 1) * canvas.clientWidth) / 2,
            ((1 - this.point.y) * canvas.clientHeight) / 2,
          ],
        };
      }),
    });
    return true;
  }

  dispose(): void {
    this.restore();
    for (const node of this.proxies) node.removeFromParent();
    for (const node of this.plates) node.removeFromParent();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    for (const texture of this.textures) texture.dispose();
    this.proxyMaterial.dispose();
  }
}
