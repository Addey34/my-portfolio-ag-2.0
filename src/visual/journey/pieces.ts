import type { Group, Object3D, Raycaster, Vector3 } from 'three';
import { bonsai } from '../sculptures/bonsai';
import { chronometer } from '../sculptures/chronometer';
import { drum } from '../sculptures/drum';
import { galaxy } from '../sculptures/galaxy';
import { gantry } from '../sculptures/gantry';
import { letter } from '../sculptures/letter';
import { loom } from '../sculptures/loom';
import { optic } from '../sculptures/optic';
import { relief } from '../sculptures/relief';
import { servers } from '../sculptures/servers';
import { signature } from '../sculptures/signature';
import type { PageSignals } from './signals';
import type { PieceId } from './story';

export interface PieceFrame {
  /** Secondes ; 0 en mouvement réduit. */
  time: number;
  animated: boolean;
  signals: PageSignals;
  /** Part de l'exploration, de 0 à 1, et réglages lissés du visiteur. */
  weight: number;
  selected: number;
  component: number;
  amount: number;
  turn: number;
  /** Rayon affiché (px CSS) et pixels physiques par pixel CSS. */
  radius: number;
  density: number;
  /** Colonne à droite du texte, par opposition aux cadres étroits. */
  column: boolean;
  /** Cadre bas, de 0 à 1 : une pièce qui se déploie s'y réduit pour tenir. */
  snug: number;
  /** Avancement de l'arrivée dans le chapitre courant. */
  arrival: number;
  /** Élan du passage : rotation sur son propre axe (radians). */
  spin: number;
  /** Réglage tenu dans la vue 3D : fabrication ou ouverture de la lettre. */
  held?: number;
  eye: Vector3;
}

export interface PartHit {
  part: number;
  /** Technologie touchée sur la baie ; −1 ailleurs. */
  component: number;
}

/** Une sculpture et ce que la mise en scène doit en savoir. */
export interface Piece {
  readonly root: Group;
  step(frame: PieceFrame): void;
  /** Partie touchée ; `null` à côté de la sculpture. */
  pick?(ray: Raycaster): PartHit | null;
  /** Heure affichée, pour la description textuelle. */
  readonly reading?: string;
}

interface Size {
  /** Rayon du modèle, dans ses propres unités. */
  span: number;
  /** Remontée du modèle, dont le centre n'est pas le milieu visuel. */
  rise: number;
  /** Place prise dans la vue 3D quel que soit l'angle, en rayons : de côté, puis en hauteur. */
  turned: readonly [side: number, height: number];
}

export const SIZES: Record<PieceId, Size> = {
  top: { span: 1, rise: 0, turned: [1.12, 0.72] },
  intro: { span: 1, rise: 0, turned: [1, 1.05] },
  stack: { span: 1, rise: 0, turned: [0.99, 0.94] },
  freelance: { span: 1, rise: 0, turned: [1.21, 1.2] },
  'projects-intro': { span: 2.08, rise: 0, turned: [1, 1.21] },
  galaxy: { span: 1, rise: 0, turned: [0.99, 0.94] },
  ludora: { span: 2.36, rise: 0, turned: [0.99, 0.94] },
  magnotes: { span: 2.08, rise: 0, turned: [0.99, 0.94] },
  imagegeneratorlocal: { span: 1.9, rise: 0, turned: [1.12, 1.07] },
  opensource: { span: 2.02, rise: 0.11, turned: [1.26, 0.82] },
  contact: { span: 1.985, rise: 0, turned: [0.96, 0.76] },
};

/** Rayon dans la vue 3D : la pièce y reste entière, quel que soit l'angle choisi. */
export function viewRadius(id: PieceId, width: number, height: number): number {
  const [side, tall] = SIZES[id].turned;
  return Math.min((width * 0.405) / side, (height * 0.47) / tall);
}

const BUILDERS: Record<PieceId, () => Piece> = {
  top() {
    const art = signature();
    return { root: art.root, step: (f) => art.step(f.time) };
  },
  intro() {
    const art = chronometer();
    let reading = '';
    return {
      root: art.root,
      get reading() {
        return reading;
      },
      step(f) {
        const digits = art.step(new Date(), f.animated);
        reading = digits.match(/../g)?.join(':') ?? '';
      },
    };
  },
  stack() {
    const art = servers();
    return {
      root: art.root,
      step: (f) =>
        art.step(
          f.time,
          f.signals.mask,
          !f.column,
          f.weight,
          f.weight > 0.05 ? f.selected : -1,
          f.component,
          f.amount
        ),
      pick(ray) {
        const hit = ray.intersectObjects(art.targets, false)[0];
        if (!hit) return null;
        const { part, component } = hit.object.userData;
        return { part: Number(part), component: Number(component) };
      },
    };
  },
  freelance() {
    const art = gantry();
    return {
      root: art.root,
      step: (f) =>
        art.step(f.signals.build.state.a, f.held ?? f.signals.build.state.wa),
    };
  },
  'projects-intro'() {
    const art = loom();
    return {
      root: art.root,
      step: (f) => art.step(f.time, f.signals.focus),
    };
  },
  galaxy() {
    const art = galaxy();
    return {
      root: art.root,
      step(f) {
        const chosen = f.weight > 0.5 ? f.selected : -1;
        art.step(
          f.time,
          chosen === 2,
          f.radius,
          f.density,
          f.weight * f.amount,
          f.turn * f.weight + f.spin,
          chosen === 0
        );
      },
      pick(ray) {
        const part = art.pick(ray);
        return part === null ? null : { part, component: -1 };
      },
    };
  },
  ludora() {
    const art = drum();
    return {
      root: art.root,
      step(f) {
        art.step(f.time, f.weight > 0.1 ? f.selected : -1, f.animated);
        art.orient(f.eye);
      },
    };
  },
  magnotes() {
    const art = bonsai();
    return {
      root: art.root,
      step: (f) => art.step(f.time, f.signals.notes, f.amount),
    };
  },
  imagegeneratorlocal() {
    const art = relief();
    return { root: art.root, step: (f) => art.step(f.time, f.animated) };
  },
  opensource() {
    const art = optic();
    return { root: art.root, step: (f) => art.step(f.time, f.animated) };
  },
  contact() {
    const art = letter();
    return {
      root: art.root,
      step: (f) =>
        art.step(
          f.time,
          f.animated,
          f.arrival,
          f.signals.draft,
          f.snug,
          f.held
        ),
    };
  },
};

export function buildPiece(id: PieceId): Piece {
  const piece = BUILDERS[id]();
  piece.root.name = id;
  return piece;
}

/** Zoom propre à l'échelle galactique choisie : le noyau se rapproche, le disque respire à peine. */
export const galaxyZoom = (weight: number, selected: number, amount: number) =>
  weight > 0.5 && selected === 1
    ? 1.26 + amount * 0.55
    : 1 + weight * amount * 0.11;

/** Rend visible toute la descendance, le temps d'un transfert ; renvoie de quoi rétablir. */
export function revealAll(root: Object3D): () => void {
  const hidden: Object3D[] = [];
  root.traverse((node) => {
    if (node.visible) return;
    hidden.push(node);
    node.visible = true;
  });
  return () => {
    for (const node of hidden) node.visible = false;
  };
}
