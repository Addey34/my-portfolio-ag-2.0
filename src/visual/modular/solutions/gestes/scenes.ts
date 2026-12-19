import type { V3 } from '../constructeur';
import type { SceneSpec } from './compose';
import { Euler, Matrix4 } from 'three';
import type { PartSpec, PieceSpec } from './geste';
import type { MagazineSpec } from './ring';

/**
 * PORT-3D-SOLUTIONS-001-R7 — déclaration des prestations par gestes.
 */
export const MAGAZINE: MagazineSpec = { pitch: 1.4, nx: 3, ny: 3, nz: 2 };

export const piece = (
  slot: number,
  side: 0 | 1,
  kind: PieceSpec['kind'],
  size: V3,
  seat: V3,
  extra: Partial<PieceSpec> = {}
): PieceSpec => ({ slot, side, kind, size, seat, ...extra });

/** Dimension visible (cellules) d'un volume de nominal `s` : les modules et cubes gardent leur côté, les barres perdent le joint. */
const vis = (kind: PieceSpec['kind'], s: number): number =>
  kind === 'pod' || kind === 'core' ? s : Math.max(0.002, s - 1 / 6);

/** Volume d'une pièce composite, position relative à un point d'ancrage commun. */
export type PartIn = Omit<PartSpec, 'at'> & { at: V3 };

/**
 * Pièce composite : plusieurs volumes rigides portés par un même geste. L'enveloppe (boîte alignée
 * contenant les volumes visibles) devient la taille de la pièce ; son centre, l'emplacement ; la
 * prise se fait sur la face supérieure de l'enveloppe.
 */
export function composite(
  slot: number,
  side: 0 | 1,
  anchor: V3,
  parts: PartIn[],
  extra: Partial<PieceSpec> = {}
): PieceSpec {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const m = new Matrix4();
  for (const p of parts) {
    const half: V3 = [
      vis(p.kind, p.size[0]) / 2,
      vis(p.kind, p.size[1]) / 2,
      vis(p.kind, p.size[2]) / 2,
    ];
    if (p.rot) m.makeRotationFromEuler(new Euler(p.rot[0], p.rot[1], p.rot[2]));
    else m.identity();
    const e = m.elements;
    for (let a = 0; a < 3; a += 1) {
      // Demi-étendue le long de l'axe `a` : somme des |composantes| de la base tournée.
      const reach =
        Math.abs(e[a]) * half[0] +
        Math.abs(e[4 + a]) * half[1] +
        Math.abs(e[8 + a]) * half[2];
      lo[a] = Math.min(lo[a], p.at[a] - reach);
      hi[a] = Math.max(hi[a], p.at[a] + reach);
    }
  }
  const c: V3 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const wide = Math.min(hi[0] - lo[0], hi[2] - lo[2]) > 2;
  return {
    slot,
    side,
    kind: parts[0].kind,
    // Sur une grande face, les doigts s'ouvrent au-dessus de la matière : la pince la survole plus haut.
    ...(wide ? { clearance: 0.5 } : {}),
    size: [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]],
    seat: [anchor[0] + c[0], anchor[1] + c[1], anchor[2] + c[2]],
    parts: parts.map((p) => ({
      ...p,
      at: [p.at[0] - c[0], p.at[1] - c[1], p.at[2] - c[2]],
    })),
    ...extra,
  };
}

/** Scène d'essai : un seul cycle élémentaire. */
export const TEST_SCENE: SceneSpec = {
  id: 'web',
  view: { yaw: 0.22, pitch: 0.16 },
  extent: { w: 16, h: 14 },
  shiftY: -1.3,
  home: [
    [-5.4, 6.1, 1.4],
    [5.4, 6.1, 1.4],
  ],
  magazine: MAGAZINE,
  duration: 9000,
  pieces: [piece(13, 1, 'g', [9.0, 0.8, 0.9], [0, -2.0, 3.4])],
};

/** Poste des poignets pour la grande variante : mains levées de part et d'autre de la réalisation. */
export const HOME_WIDE: readonly [V3, V3] = [
  [-5.4, 6.1, 1.4],
  [5.4, 6.1, 1.4],
];

/** Fenêtre de site (R7) : socle, trois cartes, deux montants, barre de titre. */
export const WEB: SceneSpec = {
  id: 'web',
  view: { yaw: 0.22, pitch: 0.16 },
  extent: { w: 16, h: 14 },
  shiftY: -1.3,
  home: HOME_WIDE,
  magazine: MAGAZINE,
  duration: 12000,
  pieces: [
    piece(15, 1, 'g', [9.6, 0.7, 0.9], [0, -2.8, 3.4]),
    piece(13, 0, 'pod', [1.55, 1.55, 1.55], [-3.0, -1.675, 3.4], { tone: 1 }),
    piece(16, 1, 'pod', [1.55, 1.55, 1.55], [0, -1.675, 3.4], { tone: 1 }),
    piece(12, 1, 'pod', [1.55, 1.55, 1.55], [3.0, -1.675, 3.4], { tone: 1 }),
    piece(14, 0, 'g', [0.8, 5.6, 0.9], [-4.6, 0.35, 3.4]),
    piece(3, 1, 'g', [0.8, 5.6, 0.9], [4.6, 0.35, 3.4]),
    piece(17, 0, 'a', [9.6, 0.8, 0.9], [0, 3.55, 3.4]),
  ],
};

/** Facteur de la réalisation dans le cadre étroit (portrait), comme la variante R5. */
export const COMPACT_K = 0.9;
export const Z = 3.4;

/** Variante portrait : la réalisation rétrécit autour de son axe, le constructeur garde sa taille. */
export function shrink(
  scene: SceneSpec,
  k: number,
  home: readonly [V3, V3],
  extent: { w: number; h: number }
): SceneSpec {
  const sc = (p: V3): V3 => [p[0] * k, p[1] * k, Z + (p[2] - Z) * k];
  return {
    ...scene,
    extent,
    home,
    pieces: scene.pieces.map((p) => ({
      ...p,
      seat: sc(p.seat),
      size: [p.size[0] * k, p.size[1] * k, p.size[2] * k] as V3,
      parts: p.parts?.map((q) => ({
        ...q,
        at: [q.at[0] * k, q.at[1] * k, q.at[2] * k] as V3,
        size: [q.size[0] * k, q.size[1] * k, q.size[2] * k] as V3,
      })),
    })),
  };
}

/** Portrait : mains au poste plus à l'extérieur et plus basses, cadrage resserré. */
export const WEB_COMPACT: SceneSpec = shrink(
  WEB,
  COMPACT_K,
  [
    [-7.4, 4.4, 1.4],
    [7.4, 4.4, 1.4],
  ],
  { w: 13.6, h: 14 }
);
