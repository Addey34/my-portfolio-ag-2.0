import {
  BoxGeometry,
  Color,
  type BufferGeometry,
  Euler,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector3 as Vec3,
  type IUniform,
  type Texture,
} from 'three';
import {
  CELL_SPAN,
  CLOCK_COLS,
  CLOCK_ROWS,
  CLOCK_CUBES,
  CLOCK_GRID_ROWS,
  COLON_COLUMN,
  CURSOR_SPAN,
  DIGIT_ROW_OFFSET,
  RAIL_ROW,
  cellIndex,
  cellTransit,
  colonLevel,
  cursorProgress,
  digitPattern,
  flipProgress,
  isColonCell,
  railLevel,
  type ClockReading,
} from './clockLayout';
import {
  CLOCK_WALL,
  CELL,
  JOURNEY_MODULES,
  MODULE_JOINT,
  STACK_ORIGIN,
} from './journeyFormations';
import { assignRig } from './stackLayout';
import { ACTIVE_CONCEPT, type ConceptState, type RigStyle } from './concepts';
import { clamp01, easeOutBack, lerp, smooth } from '../hero/heroConcept';
import { patchScan } from './scanPatch';
import { CORE_FIRST } from './concepts/modulaire';
import { buildWeight, solvePiece, type SolState } from './solutions/blend';
import { newXf } from './solutions/layouts';

/**
 * L'horloge R1 puis l'ossature de la Stack : cent trois cubes rendus en un
 * seul appel (InstancedMesh). Quatre-vingt-cinq cubes forment la grille des
 * chiffres et du séparateur, dix-sept le rail des secondes, un le curseur.
 * Les cubes naissent des blocs du monogramme, se synchronisent, puis
 * s'éteignent et se réorganisent en poteaux, cadre au sol et noyaux du cube
 * technologique (cent cubes ; les trois en surplus se replient dans le
 * puits). Même règle que les modules : l'état est une fonction pure de
 * l'avancement, de l'heure et de l'exploration, donc réversible.
 */
const OFF = new Color('#2c3340');
const ON = new Color('#d3dbea');
const ACCENT = new Color('#e0602c');
const FLASH = new Color('#8fc4ff');
/** Teintes au repos des cubes de la Stack : ossature sombre, clair, chaud, froid. */
const TONES = [
  new Color('#38404e'),
  new Color('#7d889c'),
  new Color('#7a4a38'),
  new Color('#3d5878'),
] as const;
/** État du concept sans exploration ni lecture : positions de repos des cubes. */
const REST_STATE: ConceptState = {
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
/** Avancée d'un cube allumé vers la caméra, en cellules. */
const PUSH = 0.8;
/** Avancée du curseur des secondes : il roule devant le rail. */
const CURSOR_PUSH = 0.9;
const GOLDEN = 2.399963;

const hash = (value: number): number => {
  const x = Math.sin(value * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

type CellRole = 'digit' | 'rail' | 'cursor';

interface Cell {
  role: CellRole;
  col: number;
  /** Rangée de la grille de l'horloge (0 = rail), pas celle des chiffres. */
  gridRow: number;
  /** Cases de l'afficheur (en cellules, repère de l'Approche). */
  rest: Vec3;
  /** Origine dans le Hero et destination dans la Stack (poses des blocs hôtes). */
  from: Vec3;
  to: Vec3;
  jitter: number;
  lift: number;
  /** Cube du concept de Stack qu'il devient (−1 : se replie dans le puits). */
  dest: number;
  spinAxis: Vec3;
  spinAngle: number;
}

export interface WallFrame {
  segment: 0 | 1;
  t: number;
  /** Repli vers Solutions, de 0 à 1. */
  exit: number;
  /** Temps en secondes, 0 en mouvement réduit (aucune impulsion). */
  time: number;
  /** État lissé de l'exploration de la Stack (présence, signaux, sélection, produit). */
  state: ConceptState;
  /** Décalage vertical du pivot de la formation, en cellules. */
  pivotY: number;
  clock: ClockReading;
  animated: boolean;
  /** Reconfiguration de Solutions : les cubes du noyau rejoignent leur place dans la configuration. */
  solutions?: SolState | null;
  /** Hauteur (cellules) du centre de la sculpture par rapport au pivot. */
  centreY?: number;
}

export class ClockWall {
  readonly mesh: InstancedMesh;
  private readonly cells: Cell[] = [];
  private readonly material: MeshStandardMaterial;
  private readonly geometry: BufferGeometry;
  private readonly dummy = new Object3D();
  private readonly colour = new Color();
  private readonly target = new Color();
  private readonly spin = new Quaternion();
  private readonly flip = new Quaternion();
  private readonly turnQuat = new Quaternion();
  private readonly turnTarget = new Quaternion();
  private readonly euler = new Euler();
  private readonly poseFrom = newXf();
  private readonly poseTo = newXf();
  private current: boolean[] = [];
  private before: boolean[] = [];
  private cacheKey = -1;

  constructor(envMap: Texture | null, scan: Record<string, IUniform>) {
    const size = CELL - MODULE_JOINT;
    // Chanfrein discret : un BoxGeometry suffit à cette taille (0,25 unité).
    this.geometry = new BoxGeometry(size, size, size);
    this.material = new MeshStandardMaterial({
      color: '#ffffff',
      metalness: 0.55,
      roughness: 0.38,
      envMap,
      envMapIntensity: 0.95,
    });
    patchScan(this.material, scan);
    this.mesh = new InstancedMesh(this.geometry, this.material, CLOCK_CUBES);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    // Crée la couleur d'instance d'emblée : le programme n'est compilé qu'une fois.
    this.mesh.setColorAt(0, OFF);
    this.mesh.count = 0;
    this.build();
  }

  private addCell(role: CellRole, col: number, gridRow: number): void {
    const blocks = JOURNEY_MODULES.filter((m) => m.kind === 'block');
    const seed = this.cells.length + 2;
    const colFrac = col / (CLOCK_COLS - 1);
    const rowFrac = gridRow / (CLOCK_GRID_ROWS - 1);
    // Hôte : le bloc du monogramme le plus proche de la case, à l'échelle du Hero.
    let host = blocks[0];
    let best = Infinity;
    for (const block of blocks) {
      const pose = block.poses[0];
      const dx = pose.x - (colFrac - 0.5) * 16;
      const dy = pose.y - rowFrac * 9 - 0.5;
      const d = dx * dx + dy * dy;
      if (d < best) {
        best = d;
        host = block;
      }
    }
    const angle = seed * GOLDEN;
    this.cells.push({
      role,
      col,
      gridRow,
      rest: new Vec3(
        col - (CLOCK_COLS - 1) / 2 + CLOCK_WALL.x,
        CLOCK_WALL.baseY + gridRow + 0.5,
        CLOCK_WALL.z
      ),
      from: new Vec3(host.poses[0].x, host.poses[0].y, host.poses[0].z),
      to: new Vec3(host.poses[2].x, host.poses[2].y, host.poses[2].z),
      jitter: hash(seed),
      dest: -1,
      lift: 0.6 + hash(seed * 3) * 1.1,
      spinAxis: new Vec3(
        Math.sin(angle * 1.7),
        Math.cos(angle * 1.3),
        Math.sin(angle * 0.7)
      ).normalize(),
      spinAngle: 1.4 + hash(seed * 5) * 1.6,
    });
  }

  private build(): void {
    for (let row = 0; row < CLOCK_ROWS; row += 1)
      for (let col = 0; col < CLOCK_COLS; col += 1)
        this.addCell('digit', col, row + DIGIT_ROW_OFFSET);
    for (let col = 0; col < CLOCK_COLS; col += 1)
      this.addCell('rail', col, RAIL_ROW);
    this.addCell('cursor', 0, RAIL_ROW);
    this.assignStack();
  }

  /** Destination de chaque cube dans la Stack : de gauche à droite, du bas vers le haut. */
  private assignStack(): void {
    const rest = Array.from({ length: ACTIVE_CONCEPT.rigCount }, (_, i) =>
      ACTIVE_CONCEPT.rig(i, REST_STATE)
    );
    const map = assignRig(
      this.cells.map((cell) => ({ x: cell.col, y: cell.gridRow })),
      rest
    );
    this.cells.forEach((cell, i) => {
      const index = map[i];
      cell.dest = index;
      if (index < 0) {
        // Cube en surplus : il se replie au centre de la sculpture.
        cell.to.set(STACK_ORIGIN.x, STACK_ORIGIN.y + 7, STACK_ORIGIN.z);
        return;
      }
      const style = rest[index];
      cell.to.set(
        style.x + STACK_ORIGIN.x,
        style.y + STACK_ORIGIN.y,
        style.z + STACK_ORIGIN.z
      );
    });
  }

  /** Couleur d'un cube de la Stack : teinte au repos, puis allumage blanc et accent décidés par le concept. */
  private rigColour(style: RigStyle, out: Color): void {
    out.copy(TONES[style.tone] ?? TONES[0]);
    if (style.light > 0) out.lerp(ON, Math.min(1, style.light));
    if (style.accent > 0) out.lerp(ACCENT, Math.min(1, style.accent));
  }

  /** Motifs HH:MM de la minute courante et de la précédente (recalculés au changement de minute). */
  private patterns(clock: ClockReading): void {
    const key = clock.hours * 60 + clock.minutes;
    if (key === this.cacheKey) return;
    this.cacheKey = key;
    const prev = clock.previous;
    this.current = digitPattern(clock.hours, clock.minutes);
    this.before = digitPattern(prev.hours, prev.minutes);
  }

  update(frame: WallFrame): void {
    this.patterns(frame.clock);
    const { segment, t, pivotY } = frame;
    // Curseur des secondes : position (en colonnes) d'un tic net par seconde.
    const cursorColumn = cursorProgress(frame.clock.seconds) * CURSOR_SPAN;
    let count = 0;
    for (let i = 0; i < this.cells.length; i += 1) {
      const cell = this.cells[i];
      const colFrac = cell.col / (CLOCK_COLS - 1);
      const rowFrac = cell.gridRow / (CLOCK_GRID_ROWS - 1);
      const transit = cellTransit(
        segment,
        t,
        cell.role === 'cursor' ? cursorColumn / CURSOR_SPAN : colFrac,
        rowFrac,
        cell.jitter
      );
      const q = smooth(transit.raw);
      const arc = Math.sin(Math.PI * q);
      const origin = segment === 0 ? cell.from : cell.rest;
      const target = segment === 0 ? cell.rest : cell.to;
      // Cube de la Stack qu'il devient, dans l'état courant du concept (repos, déplié, produit lu).
      const style: RigStyle | null =
        segment === 1 && cell.dest >= 0
          ? ACTIVE_CONCEPT.rig(cell.dest, frame.state)
          : null;
      let scale: number;
      if (segment === 0)
        scale = transit.raw > 0 ? easeOutBack(clamp01(transit.raw * 1.15)) : 0;
      else scale = lerp(1, style ? style.scale : 0, smooth(transit.raw));
      if (scale < 0.002) continue;
      // Allumage : heure réelle (bascule en vague à chaque minute) × allumage de défilement.
      let lit: number;
      let angle = 0;
      let push = PUSH;
      const colour = this.colour;
      let accent = false;
      if (cell.role === 'digit') {
        const row = cell.gridRow - DIGIT_ROW_OFFSET;
        const index = cellIndex(cell.col, row);
        if (isColonCell(cell.col, row)) {
          lit = frame.animated ? colonLevel(frame.clock.seconds) : 1;
          accent = cell.col === COLON_COLUMN;
        } else {
          const bitNow = this.current[index];
          const bitBefore = this.before[index];
          const k = frame.animated
            ? flipProgress(frame.clock.seconds, cell.col)
            : 1;
          lit = lerp(bitBefore ? 1 : 0, bitNow ? 1 : 0, k);
          if (bitNow !== bitBefore && k > 0 && k < 1) angle += Math.PI * k;
          if (bitNow) angle += Math.PI * transit.scrollLit;
        }
        lit *= transit.scrollLit;
      } else if (cell.role === 'rail') {
        // Le rail se remplit au passage du curseur : chaque cube se retourne.
        lit = railLevel(cursorColumn, cell.col) * transit.scrollLit;
        angle += Math.PI * lit;
        push = PUSH * 0.5;
      } else {
        lit = transit.scrollLit;
        accent = true;
        push = CURSOR_PUSH;
      }
      colour.copy(OFF).lerp(accent ? ACCENT : ON, lit);
      // Dans la Stack, le cube prend sa couleur d'ossature (signal par famille).
      if (style && q > 0) {
        this.rigColour(style, this.target);
        colour.lerp(this.target, q);
      }
      // Impulsion de verrouillage à l'arrivée de chaque cube.
      const sinceLock = (t - transit.delay - CELL_SPAN) / 0.08;
      if (frame.animated && segment === 0 && sinceLock > 0 && sinceLock < 1)
        colour.lerp(FLASH, (1 - sinceLock) * 0.55);
      // Le curseur roule sur son rail : sa case de repos suit les secondes.
      const restX =
        cell.role === 'cursor' ? cell.rest.x + cursorColumn : cell.rest.x;
      // Dans la Stack, la destination suit le concept (déploiement, produit lu) ; sinon la cible fixe.
      const tx = style ? style.x + STACK_ORIGIN.x : target.x;
      const ty = style ? style.y + STACK_ORIGIN.y : target.y;
      const tz = style ? style.z + STACK_ORIGIN.z : target.z;
      let x = segment === 0 ? lerp(origin.x, restX, q) : lerp(restX, tx, q);
      // L'horloge se déploie en éventail puis entraîne ses colonnes en rotation.
      if (frame.animated)
        x += arc * (segment === 0 ? restX * 0.13 : -origin.y * 0.38);
      let y =
        lerp(origin.y, ty, q) +
        arc * (frame.animated && segment === 1 ? 0.8 + restX * 0.24 : 0.35);
      let z = lerp(origin.z, tz, q) + arc * cell.lift + lit * push;
      let exitScale = 1;
      if (segment === 1 && frame.exit > 0) {
        // Repli vers Solutions : les cubes reviennent vers le centre, comme les modules.
        const c = smooth((frame.exit - cell.jitter * 0.35) / 0.65);
        x = lerp(x, 0, c * 0.85);
        y = lerp(y, frame.pivotY, c * 0.85);
        z = lerp(z, 0, c * 0.85);
        exitScale = 1 - c;
      }
      // Les cubes arrivent désordonnés et s'alignent (Hero → Approche), puis se désalignent en partant.
      const disorder = segment === 0 ? 1 - q : Math.sin(Math.PI * q);
      this.spin.setFromAxisAngle(cell.spinAxis, disorder * cell.spinAngle);
      this.euler.set(angle, 0, 0);
      this.flip.setFromEuler(this.euler);
      this.spin.multiply(this.flip);
      // Orientation décidée par le concept (cube porté par une pièce qui tourne) : née de l'identité avec le cube.
      if (style?.turn && q > 0) {
        this.turnTarget.set(...style.turn);
        this.turnQuat.identity().slerp(this.turnTarget, q);
        this.spin.premultiply(this.turnQuat);
      }
      let drawScale = scale * exitScale;
      let drawX = x * CELL;
      let drawY = (y - pivotY) * CELL;
      let drawZ = z * CELL;
      const sol = frame.solutions;
      if (sol && segment === 1 && cell.dest >= 0 && sol.build > 0.0001) {
        if (cell.dest < CORE_FIRST) {
          // Voyants et articulations : la forme de Solutions n'en a plus l'usage, ils se résorbent.
          drawScale *= 1 - smooth(sol.build * 2.2);
        } else {
          // Cube du noyau : il rejoint sa place dans la configuration (même pose au départ).
          const n = cell.dest - CORE_FIRST;
          const from = this.poseFrom;
          from.x = drawX;
          from.y = drawY;
          from.z = drawZ;
          from.sx = drawScale;
          from.sy = drawScale;
          from.sz = drawScale;
          from.qx = this.spin.x;
          from.qy = this.spin.y;
          from.qz = this.spin.z;
          from.qw = this.spin.w;
          from.tone = 0;
          from.glow = 0;
          const to = this.poseTo;
          solvePiece(
            'core',
            n,
            n,
            from,
            sol,
            frame.time,
            frame.centreY ?? 0,
            to
          );
          drawX = to.x;
          drawY = to.y;
          drawZ = to.z;
          drawScale = to.sx;
          this.spin.set(to.qx, to.qy, to.qz, to.qw);
          // Teinte de la configuration, fondue avec celle de la Stack à mesure que le cube arrive.
          this.target
            .copy(TONES[to.tone] ?? TONES[0])
            .lerp(ON, Math.min(1, to.glow));
          colour.lerp(this.target, buildWeight('core', n, sol));
        }
      }
      this.dummy.position.set(drawX, drawY, drawZ);
      this.dummy.quaternion.copy(this.spin);
      this.dummy.scale.setScalar(Math.max(0.0001, drawScale));
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(count, this.dummy.matrix);
      this.mesh.setColorAt(count, colour);
      count += 1;
    }
    this.mesh.count = count;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
    this.mesh.dispose();
  }
}
