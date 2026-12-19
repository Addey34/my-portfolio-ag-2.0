import {
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three';
import { GLYPH_HEIGHT, MONOGRAM_WIDTH, monogramStrokes } from './glyphs';
import {
  clamp01,
  easeOutBack,
  lerp,
  smooth,
  type HeroConcept,
  type HeroConceptContext,
  type HeroConceptFrame,
} from './heroConcept';
import type { Stroke } from './glyphs';

/**
 * B — Monogramme paramétrique. Le A et le G ne sont pas dessinés : ils sont
 * calculés. Chaque trait est une courbe paramétrée sur laquelle des tiges de
 * métal sont posées à pas régulier, perpendiculaires à la trajectoire puis
 * vrillées autour d'elle (deux familles de torsion opposée, entrelacées). Vu
 * de face, les tiges se recouvrent en traits pleins dont la largeur respire ;
 * en tournant, la surface réglée apparaît. L'ouverture est un tissage : une
 * tête de tracé parcourt chaque courbe et les tiges basculent dans leur pose.
 */
const SPACING = 0.056;
const ROD_RADIUS = 0.034;
const TWIST = 0.5;

interface Rod {
  stroke: number;
  u: number;
  layer: 1 | -1;
  /** Fenêtre de construction dans l'ouverture globale. */
  start: number;
  /** Position de la tige dans l'ordre de tracé, de 0 à 1. */
  order: number;
  base: Color;
}

/** Fenêtres de tracé de chaque trait, dans l'ordre d'apparition. */
const WINDOWS: Record<Stroke['name'], [number, number]> = {
  'a-left': [0.0, 0.32],
  'a-right': [0.1, 0.4],
  'a-bar': [0.34, 0.5],
  'g-arc': [0.3, 0.9],
  'g-bar': [0.86, 0.98],
};

const SILVER = new Color('#c4ccdb');
const BRONZE = new Color('#d6b48c');

export class ParametricConcept implements HeroConcept {
  readonly group = new Group();
  readonly width = MONOGRAM_WIDTH + 0.2;
  readonly height = GLYPH_HEIGHT + 0.1;
  private readonly strokes = monogramStrokes();
  private readonly rods: Rod[] = [];
  private readonly mesh: InstancedMesh;
  private readonly material: MeshStandardMaterial;
  private readonly rodGeometry: CylinderGeometry;
  private readonly headGeometry: SphereGeometry;
  private readonly headMaterial: MeshBasicMaterial;
  private readonly heads: Mesh[] = [];
  private readonly dummy = new Object3D();
  private readonly axis = new Vector3();
  private readonly up = new Vector3(0, 1, 0);
  private readonly quaternion = new Quaternion();
  private lastKey = '';

  constructor(context: HeroConceptContext) {
    this.material = new MeshStandardMaterial({
      color: '#ffffff',
      metalness: 1,
      roughness: 0.24,
      envMap: context.envMap,
      envMapIntensity: 1.35,
    });
    this.rodGeometry = new CylinderGeometry(1, 1, 1, 10, 1, false);
    this.strokes.forEach((stroke, strokeIndex) => {
      const count = Math.max(2, Math.round(stroke.length / SPACING));
      const [from, to] = WINDOWS[stroke.name];
      const tint = stroke.name.startsWith('g') ? BRONZE : SILVER;
      for (const layer of [1, -1] as const) {
        for (let i = 0; i < count; i += 1) {
          const u = (i + (layer < 0 ? 0.5 : 0)) / count;
          const base = tint.clone();
          // Une légère dérive de teinte le long du trait casse l'effet de série.
          base.offsetHSL(0, 0, Math.sin(u * 9 + strokeIndex) * 0.5 * 0.05);
          this.rods.push({
            stroke: strokeIndex,
            u,
            layer,
            start: lerp(from, to, u) + (layer < 0 ? 0.008 : 0),
            order: u,
            base,
          });
        }
      }
    });
    this.mesh = new InstancedMesh(
      this.rodGeometry,
      this.material,
      this.rods.length
    );
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.rods.forEach((rod, index) => this.mesh.setColorAt(index, rod.base));
    this.group.add(this.mesh);

    this.headGeometry = new SphereGeometry(0.075, 16, 12);
    this.headMaterial = new MeshBasicMaterial({
      color: '#d6e6ff',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    for (let i = 0; i < this.strokes.length; i += 1) {
      const head = new Mesh(this.headGeometry, this.headMaterial);
      head.visible = false;
      head.renderOrder = 4;
      this.heads.push(head);
      this.group.add(head);
    }
    this.compose({ open: 0, disperse: 0, time: 0, animated: false });
  }

  private growth(rod: Rod, built: number): number {
    const [from, to] = WINDOWS[this.strokes[rod.stroke].name];
    const slice = (to - from) / 6 + 0.04;
    return clamp01((built - rod.start) / Math.max(0.001, slice));
  }

  private compose(frame: {
    open: number;
    disperse: number;
    time: number;
    animated: boolean;
  }): void {
    const built = frame.open * (1 - frame.disperse);
    const phase = frame.time * 0.07;
    const { dummy } = this;
    this.rods.forEach((rod, index) => {
      const stroke = this.strokes[rod.stroke];
      const sample = stroke.sample(rod.u);
      const g = this.growth(rod, built);
      const swing = (1 - easeOutBack(g)) * 1.5;
      const wave = Math.sin(
        (rod.u * (stroke.name === 'g-arc' ? 2.6 : 1.7) +
          rod.stroke * 0.37 +
          phase) *
          Math.PI *
          2
      );
      const calm = stroke.name.endsWith('bar') ? 0.3 : 1;
      const twist = (TWIST * calm * wave + swing) * rod.layer;
      // Le trait est plus large au milieu qu'aux extrémités : une calligraphie calculée.
      const swell = 0.84 + 0.3 * Math.sin(Math.PI * rod.u) ** 0.8;
      const length = stroke.width * swell * smooth(g * 1.4);
      const nx = -sample.ty;
      const ny = sample.tx;
      const c = Math.cos(twist);
      const s = Math.sin(twist);
      this.axis.set(nx * c, ny * c, s).normalize();
      this.quaternion.setFromUnitVectors(this.up, this.axis);
      dummy.position.set(
        sample.x,
        sample.y,
        rod.layer * 0.042 + Math.sin(twist) * 0.02
      );
      dummy.quaternion.copy(this.quaternion);
      const radius = ROD_RADIUS * (0.4 + 0.6 * smooth(g * 2));
      dummy.scale.set(radius, Math.max(0.0001, length), radius);
      dummy.updateMatrix();
      this.mesh.setMatrixAt(index, dummy.matrix);
    });
    this.mesh.instanceMatrix.needsUpdate = true;

    // Têtes de tracé : un point d'énergie court au front de chaque courbe.
    this.strokes.forEach((stroke, index) => {
      const [from, to] = WINDOWS[stroke.name];
      const t = (built - from) / (to - from);
      const head = this.heads[index];
      const active = t > 0.002 && t < 1.04;
      head.visible = active;
      if (!active) return;
      const sample = stroke.sample(clamp01(t));
      head.position.set(sample.x, sample.y, 0.12);
      const fade = 1 - smooth((t - 0.9) / 0.14);
      head.scale.setScalar(0.7 + 0.7 * fade);
    });
    this.headMaterial.opacity = 0.95;
  }

  update(frame: HeroConceptFrame): void {
    const built = frame.open * (1 - frame.disperse);
    const key = built.toFixed(4);
    // Au repos et sans animation, rien ne change : pas de recomposition inutile.
    if (frame.animated || key !== this.lastKey) {
      this.compose(frame);
      this.lastKey = key;
    }
    const sway = frame.animated ? Math.sin(frame.time * 0.45) * 0.06 : 0;
    this.group.rotation.y = (frame.pointerX - 0.5) * 0.4 + sway;
    this.group.rotation.x = (frame.pointerY - 0.5) * -0.14;
    this.group.visible = built > 0.001;
  }

  dispose(): void {
    this.rodGeometry.dispose();
    this.headGeometry.dispose();
    this.headMaterial.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}
