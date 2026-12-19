import {
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshDepthMaterial,
  MeshPhysicalMaterial,
  type BufferGeometry,
} from 'three';
import {
  A_CENTER_X,
  G_CENTER_X,
  GLYPH_HEIGHT,
  MONOGRAM_WIDTH,
  shapeA,
  shapeG,
} from './glyphs';
import {
  clamp01,
  easeOutCubic,
  lerp,
  smooth,
  type HeroConcept,
  type HeroConceptContext,
  type HeroConceptFrame,
} from './heroConcept';
import {
  applyScan,
  createScanDepthMaterial,
  createScanUniforms,
} from './scanReveal';

/**
 * A — Monogramme sculptural. Deux volumes extrudés au chanfrein net : le A en
 * graphite satiné, le G en bronze sombre, chaque face plane mate encadrée d'une
 * arête polie qui accroche la lumière. Les lettres sont décalées en profondeur
 * et légèrement pivotées : la silhouette reste lisible de face, le volume se
 * lit dès que la lumière ou la caméra bouge. L'ouverture est une coupe : le
 * plan de fabrication monte et laisse la matière derrière lui.
 */
const DEPTH = 0.86;
const SCAN_RANGE = { low: -2.5, high: 2.7 };

export class SculptureConcept implements HeroConcept {
  readonly group = new Group();
  readonly width = MONOGRAM_WIDTH + 0.3;
  readonly height = GLYPH_HEIGHT + 0.2;
  private readonly scan = createScanUniforms('#bcd4ff');
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: MeshPhysicalMaterial[] = [];
  private readonly depth: MeshDepthMaterial;
  private readonly letterA = new Group();
  private readonly letterG = new Group();

  constructor(context: HeroConceptContext) {
    this.depth = createScanDepthMaterial(this.scan);
    const envMap = context.envMap;
    const make = (
      color: string,
      metalness: number,
      roughness: number,
      coat: number
    ): MeshPhysicalMaterial => {
      const material = new MeshPhysicalMaterial({
        color,
        metalness,
        roughness,
        clearcoat: coat,
        clearcoatRoughness: 0.28,
        envMap,
        envMapIntensity: 1.15,
      });
      applyScan(material, this.scan);
      this.materials.push(material);
      return material;
    };
    const extrusion = {
      depth: DEPTH,
      bevelEnabled: true,
      bevelThickness: 0.1,
      bevelSize: 0.075,
      bevelSegments: 4,
      curveSegments: 48,
    };
    const build = (
      shape: ReturnType<typeof shapeA>,
      face: MeshPhysicalMaterial,
      edge: MeshPhysicalMaterial
    ): Mesh => {
      const geometry = new ExtrudeGeometry(shape, extrusion);
      geometry.translate(0, 0, -DEPTH / 2);
      this.geometries.push(geometry);
      const mesh = new Mesh(geometry, [face, edge]);
      mesh.castShadow = true;
      // Pas d'auto-ombrage : les grandes faces planes y gagnent une trame parasite.
      mesh.receiveShadow = false;
      mesh.customDepthMaterial = this.depth;
      return mesh;
    };
    const faceA = make('#7b869c', 0.6, 0.4, 0.6);
    const edgeA = make('#d4dae6', 1, 0.17, 0);
    const faceG = make('#8a5a3a', 0.6, 0.4, 0.5);
    const edgeG = make('#e2c39a', 1, 0.2, 0);
    const a = build(shapeA(), faceA, edgeA);
    const g = build(shapeG(), faceG, edgeG);
    this.letterA.add(a);
    this.letterG.add(g);
    this.letterA.position.set(A_CENTER_X, 0, -0.16);
    this.letterG.position.set(G_CENTER_X, 0, 0.16);
    this.letterA.rotation.y = 0.2;
    this.letterG.rotation.y = -0.17;
    this.group.add(this.letterA, this.letterG);
  }

  update(frame: HeroConceptFrame): void {
    const built = frame.open * (1 - frame.disperse);
    const eased = smooth(built);
    // Le plan monte en 100 % de l'ouverture ; à la défaite il redescend.
    this.scan.uScanCut.value =
      eased >= 0.999
        ? 99
        : lerp(SCAN_RANGE.low, SCAN_RANGE.high, easeOutCubic(built));
    // L'énergie de la section retombe dès que la coupe a quitté le volume.
    this.scan.uScanGlow.value = 1 - smooth((built - 0.86) / 0.14);
    const sway = frame.animated ? Math.sin(frame.time * 0.5) * 0.05 : 0;
    const yaw = (frame.pointerX - 0.5) * 0.34 + sway;
    const pitch = (frame.pointerY - 0.5) * -0.12;
    this.group.rotation.y = yaw;
    this.group.rotation.x = pitch;
    // Les deux lettres respirent en sens contraire : la lumière glisse sur les chanfreins.
    const drift = frame.animated ? Math.sin(frame.time * 0.35) * 0.04 : 0;
    this.letterA.rotation.y = 0.2 + drift;
    this.letterG.rotation.y = -0.17 - drift;
    // À la défaite, le monogramme s'enfonce un peu avant de disparaître.
    this.group.position.y = -clamp01(frame.disperse) * 0.35;
    this.group.visible = built > 0.001;
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.depth.dispose();
  }
}
