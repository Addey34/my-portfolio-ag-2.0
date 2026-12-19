import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  MeshStandardMaterial,
  Quaternion,
  Vector3,
  type IUniform,
  type Mesh,
  type Texture,
} from 'three';
import { MODULAIRE_CONCEPT } from '../concepts/modulaire';
import { ringCubes, type RingCube } from '../ringCubes';
import { patchScan } from '../scanPatch';
import { FINISHES } from './finishes';
import { LAYOUTS, newXf, warmLayouts, type Xf } from './layouts';
import {
  solvePiece,
  setSelectionPieceCount,
  warmGround,
  type SolState,
} from './blend';
import { selectionScene } from '../selection';
import { galaxyScene } from '../galaxy';
import { ludoraScene } from '../ludora/scene';
import { magnotesScene } from '../magnotes/scene';
import { aigenScene } from '../aigen/scene';
import { siteguardianScene } from '../siteguardian/scene';
import { contactScene } from '../contact/scene';
import { review007Demand } from '../review007';
import { PROJECTS } from '@/content/projects';

/**
 * Les cubes libres de Solutions : ceux des couronnes du gyroscope, que la
 * Stack montre fusionnés en quatre chaînes rigides. Dès que Solutions se
 * construit, chaque cube se détache de sa couronne (même position, même taille,
 * même orientation, donc aucun saut) et rejoint sa place dans la configuration.
 * Des cubes jumeaux naissent de leurs voisins pour compléter les formes qui en
 * demandent davantage. Trois `InstancedMesh`, un par finition.
 */
type Finish = 'g' | 'a' | 'o';
const FINISH_OF: Record<Finish, 'graphite' | 'alu' | 'accent'> = {
  g: 'graphite',
  a: 'alu',
  o: 'accent',
};
const FINISHES_LIST: readonly Finish[] = ['g', 'a', 'o'];
const LAYER_FINISH: Record<RingCube['kind'], Finish> = {
  body: 'g',
  pin: 'g',
  tooth: 'a',
  knuckle: 'o',
};

interface Piece {
  finish: Finish;
  /** Couronne qui porte le cube, ou −1 pour un jumeau. */
  mesh: Mesh | null;
  cube: RingCube | null;
  /** Pour un jumeau : indice de la pièce de la même finition dont il naît. */
  parent: number;
}

/** Cubes nécessaires à chaque finition : le maximum demandé par les quatre configurations. */
function demand(finish: Finish): number {
  return Math.max(
    ...LAYOUTS.map((layout) => layout[finish].length),
    // Sélection (PORT-3D-SELECTION-001) : la composition peut demander plus de cubes que les réalisations.
    selectionScene(false)[finish].length,
    selectionScene(true)[finish].length,
    // Galaxy (PORT-3D-GALAXY-001) : la composition suivante peut aussi demander plus de cubes.
    galaxyScene(false)[finish].length,
    galaxyScene(true)[finish].length,
    // Ludora : la salle des règles, quel que soit le jeu de la visite.
    ...([0, 1, 2] as const).flatMap((v) => [
      ludoraScene(false, v)[finish].length,
      ludoraScene(true, v)[finish].length,
    ]),
    // MagNotes : le moteur de projections (statuts de notes teintés après les projets).
    magnotesScene(false)[finish].length,
    magnotesScene(true)[finish].length,
    // AIGen : l'atelier de calcul (PORT-3D-AIGEN-001).
    aigenScene(false)[finish].length,
    aigenScene(true)[finish].length,
    siteguardianScene(false)[finish].length,
    siteguardianScene(true)[finish].length,
    // Contact : la lettre (PORT-3D-CONTACT-003).
    contactScene(false)[finish].length,
    contactScene(true)[finish].length,
    review007Demand(finish)
  );
}

/**
 * Teinte d'un projet de Sélection sur un cube : la couleur de la finition glisse vers l'accent du projet, à
 * luminance conservée pour le graphite et l'alu (la matière reste matière), en plein pour l'accent, dont la
 * matière est blanche et la couleur portée par le cube (`tone` 0 = orange de Solutions). Espace linéaire.
 */
const TINT_AMOUNT: Record<Finish, number> = { g: 0.06, a: 0.32, o: 1 };
/** Teintes supplémentaires, après celles des projets : statuts fictifs de MagNotes (à explorer, en cours, clarifié), papier, acier, violet d'AIGen. */
const EXTRA_TONES: readonly string[] = [
  '#7db4ff',
  '#ffc857',
  '#6fe3b0',
  '#ece8dc',
  '#8996ae',
  // AIGen : l'accent violet du projet (teinte 9), ajouté à la fin pour ne pas décaler les précédentes.
  '#a78bfa',
];
const TONE_COUNT = PROJECTS.length + EXTRA_TONES.length;
const luminance = (c: Color): number =>
  0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
function tintFactors(finish: Finish): Float32Array {
  const spec = new Color(FINISHES[FINISH_OF[finish]].color);
  const base = finish === 'o' ? new Color('#ffffff') : spec;
  const out = new Float32Array((TONE_COUNT + 1) * 3).fill(1);
  const put = (slot: number, target: Color): void => {
    out[slot * 3] = target.r / base.r;
    out[slot * 3 + 1] = target.g / base.g;
    out[slot * 3 + 2] = target.b / base.b;
  };
  if (finish === 'o') put(0, spec);
  [...PROJECTS.map((project) => project.accent), ...EXTRA_TONES].forEach(
    (hex, i) => {
      const accent = new Color(hex);
      const amount = TINT_AMOUNT[finish];
      const k =
        finish === 'o'
          ? 1
          : luminance(base) / Math.max(1e-4, luminance(accent));
      const target = new Color(
        base.r + (accent.r * k - base.r) * amount,
        base.g + (accent.g * k - base.g) * amount,
        base.b + (accent.b * k - base.b) * amount
      );
      put(i + 1, target);
    }
  );
  return out;
}

const BASE = new Color('#ffffff');
const tmpV = new Vector3();
const tmpQ = new Quaternion();
const tmpQz = new Quaternion();
const tmpS = new Vector3();
const AXIS_Z = new Vector3(0, 0, 1);

export class SolutionsMatter {
  readonly group = new Group();
  private readonly meshes = {} as Record<Finish, InstancedMesh>;
  private readonly pieces = {} as Record<Finish, Piece[]>;
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly geometry = new BoxGeometry(1, 1, 1);
  private readonly stackXf = newXf();
  private readonly outXf = newXf();
  private readonly matrix = new Matrix4();
  private readonly colour = new Color();
  private readonly tints = {} as Record<Finish, Float32Array>;

  constructor(
    envMap: Texture | null,
    scan: Record<string, IUniform>,
    /** Maillages des couches des couronnes, par identifiant de module (`modu-chaine-0`…). */
    crowns: ReadonlyMap<string, Mesh>
  ) {
    for (const finish of FINISHES_LIST) this.pieces[finish] = [];
    // Planification des réalisations en temps mort : pas de blocage à l'arrivée sur Solutions.
    warmLayouts(window.innerWidth / Math.max(1, window.innerHeight) < 0.8);
    warmGround(window.innerWidth / Math.max(1, window.innerHeight) < 0.8);
    for (const extra of MODULAIRE_CONCEPT.extras) {
      if (extra.shape.k !== 'ring') continue;
      const mesh = crowns.get(extra.id);
      if (!mesh) continue;
      for (const cube of ringCubes(extra.shape))
        this.pieces[LAYER_FINISH[cube.kind]].push({
          finish: LAYER_FINISH[cube.kind],
          mesh,
          cube,
          parent: -1,
        });
    }
    for (const finish of FINISHES_LIST) {
      const ring = this.pieces[finish].length;
      const total = Math.max(ring, demand(finish));
      for (let i = ring; i < total; i += 1)
        this.pieces[finish].push({
          finish,
          mesh: null,
          cube: null,
          // Un jumeau naît d'un cube déjà présent, choisi pour répartir les naissances.
          parent: ring > 0 ? (i * 7) % ring : -1,
        });
    }
    for (const finish of FINISHES_LIST) {
      this.tints[finish] = tintFactors(finish);
      setSelectionPieceCount(finish, this.pieces[finish].length);
    }
    for (const finish of FINISHES_LIST) {
      const spec = FINISHES[FINISH_OF[finish]];
      const material = new MeshStandardMaterial({
        // L'accent est blanc : sa couleur (orange de Solutions ou accent d'un projet) vient du cube.
        color: finish === 'o' ? '#ffffff' : spec.color,
        metalness: spec.metalness,
        roughness: spec.roughness,
        envMap,
        envMapIntensity: spec.env,
      });
      patchScan(material, scan);
      this.materials.push(material);
      const mesh = new InstancedMesh(
        this.geometry,
        material,
        Math.max(1, this.pieces[finish].length)
      );
      mesh.castShadow = true;
      mesh.userData.sections = new Uint8Array(this.pieces[finish].length);
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.setColorAt(0, BASE);
      mesh.count = 0;
      this.meshes[finish] = mesh;
      this.group.add(mesh);
    }
    this.group.visible = false;
  }

  /** Vrai dès que Solutions commence à se construire : les chaînes rigides cèdent la place aux cubes libres. */
  static active(sol: SolState): boolean {
    return sol.build > 0.0001;
  }

  /** Pose d'un cube dans la Stack, en unités monde du groupe, d'après sa couronne. */
  private stackPose(piece: Piece, out: Xf): void {
    const { mesh, cube } = piece;
    if (!mesh || !cube) return;
    const k = mesh.scale.x;
    tmpV
      .set(
        Math.cos(cube.angle) * cube.at * k,
        Math.sin(cube.angle) * cube.at * k,
        0
      )
      .applyQuaternion(mesh.quaternion)
      .add(mesh.position);
    tmpQz.setFromAxisAngle(AXIS_Z, cube.angle);
    tmpQ.copy(mesh.quaternion).multiply(tmpQz);
    out.x = tmpV.x;
    out.y = tmpV.y;
    out.z = tmpV.z;
    out.sx = cube.sx * k;
    out.sy = cube.sy * k;
    out.sz = cube.sz * k;
    out.qx = tmpQ.x;
    out.qy = tmpQ.y;
    out.qz = tmpQ.z;
    out.qw = tmpQ.w;
    out.tone = 0;
    out.glow = 0;
  }

  inspectionMeshes(): InstancedMesh[] {
    return FINISHES_LIST.map((finish) => this.meshes[finish]);
  }

  update(sol: SolState, time: number, centreY: number): void {
    const on = SolutionsMatter.active(sol);
    this.group.visible = on;
    if (!on) {
      // Hors construction, aucun cube libre : la Stack garde ses chaînes rigides.
      for (const finish of FINISHES_LIST) this.meshes[finish].count = 0;
      return;
    }
    let offset = 0;
    for (const finish of FINISHES_LIST) {
      const list = this.pieces[finish];
      const mesh = this.meshes[finish];
      // Les cubes réservés à Sélection restent à l'échelle zéro tant qu'on n'y est pas : on ne dessine pas ce vide.
      let used = 0;
      for (let i = 0; i < list.length; i += 1) {
        const piece = list[i];
        const stack = this.stackXf;
        if (piece.mesh) this.stackPose(piece, stack);
        else {
          // Jumeau : né, à l'échelle zéro, de la pose de son parent.
          const parent = list[piece.parent];
          if (parent?.mesh) this.stackPose(parent, stack);
          stack.sx = 0;
          stack.sy = 0;
          stack.sz = 0;
        }
        solvePiece(
          finish,
          offset + i,
          i,
          stack,
          sol,
          time,
          centreY,
          this.outXf
        );
        const o = this.outXf;
        const inspection = sol.inspection;
        if (inspection) {
          // Coupe verticale de la table astronomique, travées latérales des deux autres ouvrages.
          const vertical = inspection.kind === 'galaxy';
          const coordinate = vertical
            ? -o.y / inspection.height
            : o.x / inspection.width;
          const section = coordinate < -0.14 ? 0 : coordinate > 0.14 ? 2 : 1;
          (mesh.userData.sections as Uint8Array)[i] = section;
          const spread = inspection.amount * inspection.weight;
          if (vertical)
            o.y += (1 - section) * spread * inspection.height * 0.12;
          else o.x += (section - 1) * spread * inspection.width * 0.11;
          if (section === inspection.selected) {
            o.z += spread * inspection.width * 0.14;
            o.glow += inspection.weight * 0.22;
          } else o.glow -= inspection.weight * 0.13;
        }
        if (o.sx > 0.0002 || o.sy > 0.0002 || o.sz > 0.0002) used = i + 1;
        tmpV.set(o.x, o.y, o.z);
        tmpQ.set(o.qx, o.qy, o.qz, o.qw);
        tmpS.set(
          Math.max(0.00001, o.sx),
          Math.max(0.00001, o.sy),
          Math.max(0.00001, o.sz)
        );
        this.matrix.compose(tmpV, tmpQ, tmpS);
        mesh.setMatrixAt(i, this.matrix);
        const bright = 1 + o.glow * 1.4;
        // Teinte portée par la pièce (`tone` = indice + 1 d'un projet, puis les statuts de MagNotes ; 0 = finition nue).
        const tone = Math.min(TONE_COUNT, Math.max(0, Math.round(o.tone)));
        const tint = this.tints[finish];
        this.colour.setRGB(
          bright * tint[tone * 3],
          bright * tint[tone * 3 + 1],
          bright * tint[tone * 3 + 2]
        );
        mesh.setColorAt(i, this.colour);
      }
      mesh.count = used;
      offset += list.length;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    for (const material of this.materials) material.dispose();
    for (const finish of FINISHES_LIST) this.meshes[finish].dispose();
  }
}
