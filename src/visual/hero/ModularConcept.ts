import {
  Color,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  type BufferGeometry,
} from 'three';
import { MODULE_CELLS, MODULE_GRID, type ModuleCell } from './glyphs';
import {
  clamp01,
  easeOutBack,
  easeOutCubic,
  lerp,
  type HeroConcept,
  type HeroConceptContext,
  type HeroConceptFrame,
} from './heroConcept';

/**
 * C — Monogramme modulaire. Le A et le G sont des assemblages de seize
 * pièces indépendantes : chacune est un solide chanfreiné, taillé dans sa
 * propre matière, séparé de ses voisines par un jeu et posé à sa profondeur.
 * Rien n'est collé. L'ouverture est un montage : les pièces arrivent par des
 * rails différents, se verrouillent l'une après l'autre et émettent une brève
 * impulsion au verrouillage. Le même mécanisme, inversé, désassemble le
 * monogramme : c'est le langage prévu pour montrer plus tard les compétences
 * comme des modules qui s'emboîtent.
 */
const UNIT = 0.3;
const JOINT = 0.05;
const GOLDEN_ANGLE = 2.399963;

interface Piece {
  cell: ModuleCell;
  mesh: Mesh;
  material: MeshStandardMaterial;
  home: { x: number; y: number; z: number };
  entry: { x: number; y: number; z: number };
  spin: { x: number; y: number; z: number };
  start: number;
  flashColor: Color;
}

const FINISHES: Record<
  ModuleCell['finish'],
  { color: string; metalness: number; roughness: number }
> = {
  graphite: { color: '#3b4250', metalness: 0.6, roughness: 0.44 },
  alu: { color: '#cdd4e0', metalness: 1, roughness: 0.32 },
  accent: { color: '#d4582a', metalness: 0.5, roughness: 0.36 },
};

function slab(width: number, height: number): Shape {
  const shape = new Shape();
  const x = width / 2;
  const y = height / 2;
  shape.moveTo(-x, -y);
  shape.lineTo(x, -y);
  shape.lineTo(x, y);
  shape.lineTo(-x, y);
  shape.closePath();
  return shape;
}

export class ModularConcept implements HeroConcept {
  readonly group = new Group();
  readonly width = MODULE_GRID.width * UNIT + 0.2;
  readonly height = MODULE_GRID.height * UNIT + 0.1;
  private readonly pieces: Piece[] = [];
  private readonly geometries: BufferGeometry[] = [];

  constructor(context: HeroConceptContext) {
    const totalWidth = MODULE_GRID.width * UNIT;
    const totalHeight = MODULE_GRID.height * UNIT;
    // Ordre de montage : de la gauche vers la droite, A puis G.
    const ranked = [...MODULE_CELLS].sort(
      (a, b) =>
        (a.letter === 'A' ? 0 : 100) +
        a.x * 4 +
        a.y * 0.3 -
        ((b.letter === 'A' ? 0 : 100) + b.x * 4 + b.y * 0.3)
    );
    ranked.forEach((cell, rank) => {
      const finish = FINISHES[cell.finish];
      const material = new MeshStandardMaterial({
        ...finish,
        envMap: context.envMap,
        envMapIntensity: cell.finish === 'graphite' ? 0.8 : 1.2,
        emissive: new Color('#7fb2ff'),
        emissiveIntensity: 0,
      });
      const w = cell.w * UNIT - JOINT;
      const h = cell.h * UNIT - JOINT;
      const depth = 0.5 + cell.layer * 0.08;
      const geometry = new ExtrudeGeometry(slab(w - 0.07, h - 0.07), {
        depth: depth - 0.07,
        bevelEnabled: true,
        bevelThickness: 0.035,
        bevelSize: 0.035,
        bevelSegments: 3,
        curveSegments: 1,
      });
      geometry.translate(0, 0, -(depth - 0.07) / 2);
      this.geometries.push(geometry);
      const mesh = new Mesh(geometry, material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const offset =
        cell.letter === 'G' ? MODULE_GRID.aWidth + MODULE_GRID.gapBetween : 0;
      const home = {
        x: (offset + cell.x + cell.w / 2) * UNIT - totalWidth / 2,
        y: (cell.y + cell.h / 2) * UNIT - totalHeight / 2,
        z: (cell.layer - 1) * 0.07,
      };
      const angle = rank * GOLDEN_ANGLE;
      const entry = {
        x: Math.cos(angle) * 3.4,
        y: Math.sin(angle) * 2.1,
        z: -2.6 - (rank % 3) * 0.5,
      };
      const spin = {
        x: Math.sin(angle * 1.7) * 0.9,
        y: Math.cos(angle * 1.3) * 1.2,
        z: Math.sin(angle * 0.7) * 0.8,
      };
      this.pieces.push({
        cell,
        mesh,
        material,
        home,
        entry,
        spin,
        start: 0.04 + (rank / ranked.length) * 0.56,
        flashColor: new Color('#8dbbff'),
      });
      this.group.add(mesh);
    });
  }

  update(frame: HeroConceptFrame): void {
    const built = frame.open * (1 - frame.disperse);
    const breathing = frame.animated ? frame.time : 0;
    for (const piece of this.pieces) {
      const { mesh, home, entry, spin } = piece;
      const raw = clamp01((built - piece.start) / 0.3);
      // Approche rapide puis verrouillage net : la pièce « claque » en place.
      const travel = 1 - easeOutCubic(raw);
      const snap = easeOutBack(clamp01(raw * 1.06));
      const settle = lerp(1, 0, Math.min(1, snap));
      mesh.position.set(
        home.x + entry.x * travel,
        home.y + entry.y * travel,
        home.z +
          entry.z * travel +
          Math.sin(breathing * 0.6 + piece.cell.x) * 0.018 * (raw >= 1 ? 1 : 0)
      );
      mesh.rotation.set(spin.x * settle, spin.y * settle, spin.z * settle);
      mesh.scale.setScalar(clamp01(raw * 6));
      mesh.visible = raw > 0.002;
      // Impulsion de verrouillage : une lueur brève au moment où la pièce arrive.
      const sinceLock = built - (piece.start + 0.3);
      const flash =
        sinceLock > 0
          ? Math.max(0, 1 - sinceLock / 0.09)
          : raw > 0.7
            ? ((raw - 0.7) / 0.3) * 0.25
            : 0;
      piece.material.emissiveIntensity = flash * (frame.disperse > 0 ? 0 : 0.4);
    }
    this.group.rotation.y =
      (frame.pointerX - 0.5) * 0.36 +
      (frame.animated ? Math.sin(frame.time * 0.4) * 0.045 : 0);
    this.group.rotation.x = (frame.pointerY - 0.5) * -0.12;
    this.group.visible = built > 0.001;
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const piece of this.pieces) piece.material.dispose();
  }
}
