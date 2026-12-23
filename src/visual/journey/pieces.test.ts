import {
  InstancedMesh,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Vector3,
  type Object3D,
} from 'three';
import { describe, expect, it } from 'vitest';
import { EXPLORATION_PART_COUNT } from '../explorationState';
import {
  BAND_GAP,
  BAND_HEADER,
  CAMERA_DISTANCE,
  CAMERA_FOV,
  READING_EDGE,
  bandHeight,
  pixelsPerUnit,
  restSpot,
  stageFrame,
  toWorld,
  type StageFrame,
} from './layout';
import {
  SIZES,
  buildPiece,
  viewRadius,
  type Piece,
  type PieceFrame,
} from './pieces';
import { poseOf } from './poses';
import { PIECE_IDS, type PieceId } from './story';

/** La baie dessine ses étiquettes sur une toile du navigateur ; la galaxie n'est qu'un nuage de points. */
const SOLID = PIECE_IDS.filter((id) => id !== 'stack' && id !== 'galaxy');
/** Pièces que le visiteur tourne sur elles-mêmes dans la vue 3D. */
const TURNED = SOLID.filter((id) => !(id in EXPLORATION_PART_COUNT));
/** Un tour complet de la plus longue animation, en secondes. */
const CYCLE = 16;

/** Débord admis derrière l'en-tête et la barre, qui sont opaques (px). */
const TUCKED = 8;
/** Surface de la vue 3D (`exploration.css`) : téléphone, paysage, ordinateur. */
const SURFACES: {
  screen: [number, number];
  x: number;
  y: number;
  width: number;
  height: number;
}[] = [
  { screen: [412, 839], x: 206, y: 167, width: 395, height: 226 },
  { screen: [844, 390], x: 667, y: 162, width: 346, height: 213 },
  { screen: [1440, 900], x: 1080, y: 414, width: 619, height: 612 },
];

/** Échelle sous laquelle une pièce répétée a disparu. */
const FADED = 0.05;

const point = new Vector3();
const local = new Matrix4();

/** Points du modèle, à leur place dans le monde. */
function visit(root: Object3D, see: (point: Vector3) => void): void {
  root.traverseVisible((node) => {
    if (!(node instanceof Mesh)) return;
    if (node instanceof InstancedMesh) {
      node.geometry.computeBoundingBox();
      for (let i = 0; i < node.count; i++) {
        node.getMatrixAt(i, local);
        // Un cube rétracté n'est plus visible, où qu'il soit.
        if (local.getMaxScaleOnAxis() < FADED) continue;
        node.geometry.boundingBox!.getCenter(point);
        see(point.applyMatrix4(local).applyMatrix4(node.matrixWorld));
      }
      return;
    }
    const position = node.geometry.getAttribute('position');
    const stride = Math.max(1, Math.floor(position.count / 200));
    for (let i = 0; i < position.count; i += stride)
      see(
        point.fromBufferAttribute(position, i).applyMatrix4(node.matrixWorld)
      );
  });
}

interface Spot {
  x: number;
  y: number;
  radius: number;
}

/** Place occupée à l'écran pendant tout un cycle, en pixels. */
function footprint(
  piece: Piece,
  id: PieceId,
  stage: StageFrame,
  { x, y, radius }: Spot,
  yaw = 0,
  held?: number
) {
  const { width, height } = stage;
  const column = stage.arrangement === 'column';
  const { span, rise } = SIZES[id];
  const scale = radius / (pixelsPerUnit(stage) * span);
  const at = toWorld(stage, x, y);
  const camera = new PerspectiveCamera(CAMERA_FOV, width / height, 0.1, 100);
  camera.position.z = CAMERA_DISTANCE;
  camera.updateMatrixWorld();
  const { root } = piece;
  root.position.set(at.x, at.y + rise * scale, 0);
  root.scale.setScalar(scale);
  const seen = { left: Infinity, right: 0, top: Infinity, bottom: 0 };
  for (let time = 0; time <= CYCLE; time++) {
    const pose = { time, yaw: 0, pitch: 0, weight: 0, turn: 0, column };
    root.rotation.set(...poseOf(id, pose));
    root.rotation.y += yaw;
    root.updateMatrixWorld(true);
    piece.step({
      time,
      animated: true,
      signals: {
        focus: [0, 0, 0],
        mask: null,
        draft: false,
        notes: time / 4,
        build: { state: { a: time % 4, wa: 1 } },
      },
      weight: 0,
      selected: 0,
      component: -1,
      amount: 0,
      turn: 0,
      radius,
      density: 1,
      column,
      snug: width < height || (!column && held !== undefined) ? 1 : 0,
      arrival: 1,
      spin: 0,
      held,
      eye: camera.position,
    } as unknown as PieceFrame);
    root.updateMatrixWorld(true);
    visit(root, (spot) => {
      spot.project(camera);
      const across = ((spot.x + 1) / 2) * width;
      const down = ((1 - spot.y) / 2) * height;
      seen.left = Math.min(seen.left, across);
      seen.right = Math.max(seen.right, across);
      seen.top = Math.min(seen.top, down);
      seen.bottom = Math.max(seen.bottom, down);
    });
  }
  return seen;
}

/** La même place, au repos dans la page. */
function atRest(piece: Piece, id: PieceId, width: number, height: number) {
  const stage = stageFrame(width, height);
  const slot = {
    top: BAND_HEADER,
    bottom: BAND_HEADER + bandHeight(height),
  };
  return footprint(piece, id, stage, restSpot(id, stage, slot));
}

describe('étendue réelle des sculptures', () => {
  it.each(TURNED)('%s tient dans la vue 3D sous tous les angles', (id) => {
    const piece = buildPiece(id);
    // Le portique se fabrique et la lettre s'ouvre sous la main du visiteur.
    const held = id === 'freelance' || id === 'contact';
    for (const { screen, x, y, width, height } of SURFACES)
      for (const step of held ? [0, 0.5, 1] : [undefined])
        for (let turn = 0; turn < 8; turn++) {
          const radius = viewRadius(id, width, height);
          const { left, right, top, bottom } = footprint(
            piece,
            id,
            stageFrame(...screen),
            { x, y, radius },
            (turn * Math.PI) / 4,
            step
          );
          const view = `${id} ${screen.join('×')}`;
          expect(left, `${view}, à gauche`).toBeGreaterThan(x - width / 2);
          expect(right, `${view}, à droite`).toBeLessThan(x + width / 2);
          expect(top, `${view}, en haut`).toBeGreaterThan(
            y - height / 2 - TUCKED
          );
          expect(bottom, `${view}, en bas`).toBeLessThan(
            y + height / 2 + TUCKED
          );
        }
  });

  it.each(SOLID)('%s reste entière et loin du texte, à tout instant', (id) => {
    const piece = buildPiece(id);
    for (const [w, h] of [
      [1920, 1080],
      [1440, 900],
      [1366, 768],
      [1024, 768],
      [981, 1300],
      [932, 430],
      [844, 390],
      [667, 375],
    ]) {
      const { left, right, top, bottom } = atRest(piece, id, w, h);
      const size = `${id} ${w}×${h}`;
      expect(left, `${size}, côté texte`).toBeGreaterThan(READING_EDGE * w - 2);
      expect(right, `${size}, bord de l'écran`).toBeLessThan(w);
      expect(top, `${size}, haut`).toBeGreaterThan(0);
      expect(bottom, `${size}, bas`).toBeLessThan(h);
    }
    for (const [w, h] of [
      [320, 568],
      [390, 664],
      [412, 839],
      [768, 1024],
    ]) {
      const { left, right, bottom } = atRest(piece, id, w, h);
      const size = `${id} ${w}×${h}`;
      expect(left, `${size}, à gauche`).toBeGreaterThan(0);
      expect(right, `${size}, à droite`).toBeLessThan(w);
      expect(bottom, `${size}, au-dessus du texte`).toBeLessThan(
        BAND_HEADER + bandHeight(h) + BAND_GAP
      );
    }
  });
});
