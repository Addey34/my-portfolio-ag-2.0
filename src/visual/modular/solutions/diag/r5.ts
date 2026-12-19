/**
 * PORT-3D-SOLUTIONS-001-R11 — héritage R5, HORS chemin de production.
 *
 * Scénarios, réglages et plans de l'ancien constructeur (planification par programmation dynamique).
 * Depuis R8 (puis R9/R10), la production ne s'appuie plus que sur les gestes indépendants
 * (`gestes/`) : ce module n'est importé que par les tests et les outils de diagnostic, si bien que ces
 * scénarios, les réglages `tunes.generated.ts` et les plans `plans.generated.ts` ne sont plus embarqués.
 */
import { TUNES } from '../tunes.generated';
import {
  fitScript,
  type ActionTune,
  type Chunk,
  type Kind,
  type Member,
  type Script,
  type V3,
} from '../constructeur';
import { Euler, Matrix4, Vector3 } from 'three';
export * from '../xf';

/**
 * PORT-3D-SOLUTIONS-001-R2 — les quatre comportements du constructeur.
 *
 * Le constructeur (couronne, deux bras, magasin de matière) est le même pour les
 * quatre prestations ; chaque scénario ci-dessous décide de ce qu'il construit,
 * dans quel ordre, avec quelle main, et comment il manipule le résultat. Tout est
 * symbolique : aucune architecture réelle n'est figurée, seulement le geste.
 * Coordonnées en cellules ; la réalisation se tient à Z devant la couronne.
 */
const Z = 3.4;
/** Cadrage et décalage communs : la couronne reste au même endroit d'une prestation à l'autre. */
const EXTENT = { w: 16, h: 14 } as const;
const SHIFT_Y = -1.3;
/** Repos des mains : levées de part et d'autre de la réalisation terminée, comme on présente un ouvrage. */
export const restAt = (x: number, y = 3.6, z = 3.4): readonly [V3, V3] => [
  [-x, y, z],
  [x, y, z],
];

const m = (
  kind: Kind,
  size: V3,
  at: V3,
  extra: Partial<
    Pick<Member, 'tone' | 'tone2' | 'glow' | 'tilt' | 'flow' | 'rot' | 'pulse'>
  > = {}
): Member => ({ kind, size, at, ...extra });

// ------------------------------------------------------------------ 1. interfaces
/** Fenêtre de site : cadre, barre de titre, menu, texte, image, cartes, appel à l'action. */
function web(): Script {
  const tones = [
    [3, 3, 3, 2],
    [3, 1, 3, 3],
    [0, 0, 1, 0],
  ];
  const mosaic: Member[] = [];
  for (let j = 0; j < 3; j += 1)
    for (let i = 0; i < 4; i += 1)
      mosaic.push(
        m('core', [0.88, 0.88, 0.88], [(i - 1.5) * 0.95, (1 - j) * 0.95, 0], {
          tone: tones[j][i],
        })
      );
  // Assemblage de bas en haut : le cadre (fond et montants), puis le contenu qui descend dans
  // son ouverture, enfin la barre de titre qui le ferme. Chaque paquet attend le précédent.
  const chunks: Chunk[] = [
    {
      side: 1,
      anchor: [0, 0.8, Z],
      members: [
        m('g', [0.8, 6.8, 0.9], [-6.0, 0, 0]),
        m('g', [0.8, 6.8, 0.9], [6.0, 0, 0]),
        m('g', [12.8, 0.8, 0.9], [0, -3.4, 0]),
      ],
    },
    {
      side: 0,
      anchor: [0.2, -1.4, Z],
      after: [0],
      insert: [0, 0, 1],
      insertLen: 2.2,
      members: [
        m('pod', [1.55, 1.55, 1.55], [-3.4, 0, 0]),
        m('pod', [1.55, 1.55, 1.55], [0, 0, 0]),
        m('pod', [1.55, 1.55, 1.55], [3.4, 0, 0]),
      ],
    },
    {
      side: 1,
      anchor: [-1.5, 0.0, Z],
      after: [1],
      insert: [0, 0, 1],
      insertLen: 2.2,
      members: [m('o', [2.4, 0.9, 0.6], [0, 0, 0], { flow: 0 })],
    },
    {
      side: 0,
      anchor: [-0.9, 2.6, Z],
      after: [2],
      insert: [0, 0, 1],
      insertLen: 2.2,
      members: [
        m('a', [4.2, 0.9, 0.6], [0, 0.9, 0]),
        m('a', [2.8, 0.9, 0.6], [-0.8, -0.2, 0]),
        m('g', [4.2, 0.3, 0.5], [0, -1.2, 0]),
        m('g', [3.8, 0.3, 0.5], [-0.3, -1.8, 0]),
      ],
    },
    {
      side: 0,
      anchor: [-4.5, 1.2, Z],
      after: [3],
      insert: [0, 0, 1],
      insertLen: 2.2,
      members: [
        m('o', [2.0, 0.55, 0.6], [0, 2.0, 0]),
        m('g', [2.0, 0.55, 0.6], [0, 1.0, 0]),
        m('g', [2.0, 0.55, 0.6], [0, 0, 0]),
        m('g', [2.0, 0.55, 0.6], [0, -1.0, 0]),
      ],
    },
    {
      side: 1,
      anchor: [3.5, 2.6, Z],
      after: [4],
      insert: [0, 0, 1],
      insertLen: 2.2,
      members: mosaic,
    },
    {
      side: 0,
      anchor: [0, 4.7, Z],
      after: [5],
      insert: [0, 0, 1],
      insertLen: 2.2,
      members: [
        m('a', [12.8, 0.95, 0.9], [0, 0, 0]),
        m('o', [0.55, 0.55, 0.55], [-5.7, 0, 0.7]),
        m('g', [0.55, 0.55, 0.55], [-4.9, 0, 0.7]),
        m('g', [0.55, 0.55, 0.55], [-4.1, 0, 0.7]),
      ],
    },
  ];
  return {
    id: 'web',
    duration: 7600,
    lift: 0.7,
    view: { yaw: 0.22, pitch: 0.16 },
    extent: EXTENT,
    shiftY: SHIFT_Y,
    chunks,
    rest: restAt(5.4, 5.4, 1.4),
  };
}

// ------------------------------------------------------------------ 2. full-stack
/** Trois couches (données, API, interface) construites puis reliées. */
function fullstack(): Script {
  const data: Member[] = [m('g', [9.0, 0.5, 4.4], [0, -0.5, 0])];
  for (let i = 0; i < 3; i += 1)
    for (let k = 0; k < 3; k += 1)
      data.push(
        m('core', [0.95, 0.95, 0.95], [(i - 1) * 1.1, 0.35, (k - 1) * 1.1], {
          tone: i === 1 && k === 1 ? 2 : (i + k) % 2 === 0 ? 3 : 1,
        })
      );
  const api: Member[] = [m('g', [9.0, 0.4, 4.4], [0, -0.6, 0])];
  for (const x of [-3.4, -1.1, 1.1, 3.4]) {
    api.push(m('g', [0.6, 1.7, 0.6], [x - 0.85, 0.35, 0]));
    api.push(m('g', [0.6, 1.7, 0.6], [x + 0.85, 0.35, 0]));
    api.push(m('o', [2.1, 0.5, 0.7], [x, 1.45, 0]));
  }
  const ui: Member[] = [
    m('g', [9.0, 0.4, 4.4], [0, -0.6, 0]),
    m('a', [7.5, 0.55, 0.6], [0, 0.4, -1.5]),
    m('pod', [1.5, 1.5, 1.5], [-2.0, 0.95, 0.4]),
    m('pod', [1.5, 1.5, 1.5], [2.0, 0.95, 0.4]),
    m('o', [1.8, 0.5, 0.6], [0, 0.35, 1.3]),
  ];
  // Quatre colonnes de connecteurs, posées entre les plateaux (jamais à travers) : une impulsion
  // y remonte une fois la pile terminée. Colonnes basses entre données et API, hautes entre API et interface.
  const column = (rows: [number, number, number][], base: number): Member[] => {
    const list: Member[] = [];
    for (const x of [-4.2, 4.2])
      for (const z of [-1.8, 1.8])
        for (const [r, c, h] of rows)
          list.push(
            m('o', [0.5, h, 0.5], [x, c - base, z], {
              flow: r * 0.16 + (z > 0 ? 0.05 : 0),
            })
          );
    return list;
  };
  const lowLinks = column(
    [
      [0, -1.7, 1.0],
      [1, -0.58, 1.05],
    ],
    -1.1
  );
  const highLinks = column(
    [
      [2, 0.93, 1.05],
      [3, 2.05, 1.1],
    ],
    1.5
  );
  return {
    id: 'fullstack',
    duration: 8200,
    lift: 1.7,
    view: { yaw: 0.45, pitch: 0.24 },
    extent: EXTENT,
    shiftY: SHIFT_Y,
    chunks: [
      { side: 0, anchor: [0, -2.8, Z], members: data },
      { side: 1, anchor: [0, -1.9, Z], members: lowLinks },
      { side: 0, anchor: [0, 0.0, Z], members: api },
      { side: 1, anchor: [0, 0.7, Z], members: highLinks },
      { side: 0, anchor: [0, 2.6, Z], members: ui },
    ],
    rest: restAt(5.4, 5.4, 1.4),
  };
}

// ------------------------------------------------------------------ 3. expériences 3D
/** Réseau de cubes 4×4×4 posé couche par couche, puis tordu à la main. */
function experience(): Script {
  const pitch = 1.28;
  const cy = 1.6;
  const layers: Chunk[] = [];
  for (let j = 0; j < 4; j += 1) {
    const members: Member[] = [];
    for (let i = 0; i < 4; i += 1)
      for (let k = 0; k < 4; k += 1)
        members.push(
          m(
            'core',
            [1.05, 1.05, 1.05],
            [(i - 1.5) * pitch, 0, (k - 1.5) * pitch],
            { tone: [0, 3, 1, 2][(i + j * 2 + k) & 3] }
          )
        );
    layers.push({
      side: j % 2 === 0 ? 0 : 1,
      anchor: [0, cy + (j - 1.5) * pitch, Z],
      // Chaque couche pivote d'un quart de tour pendant le transport avant de se poser.
      spin: j % 2 === 0 ? Math.PI / 2 : -Math.PI / 2,
      members,
    });
  }
  // Repère d'axes posé à côté du réseau (hors de ses rotations) : trois barres et une origine.
  const gizmo: Chunk = {
    side: 0,
    anchor: [-5.0, cy - 2.6, Z],
    members: [
      m('o', [0.45, 0.45, 0.45], [0, 0, 0]),
      m('o', [1.8, 0.22, 0.22], [1.0, 0, 0]),
      m('a', [0.22, 1.8, 0.22], [0, 1.0, 0]),
      m('o', [0.22, 0.22, 1.8], [0, 0, 1.0]),
    ],
  };
  const pivot: V3 = [0, cy, Z];
  const half = pitch;
  const octA: V3 = [half, cy + half, Z + half];
  const octB: V3 = [-half, cy - half, Z - half];
  return {
    id: 'experience',
    duration: 10000,
    lift: 0.8,
    view: { yaw: 0.5, pitch: 0.22 },
    extent: EXTENT,
    shiftY: SHIFT_Y,
    placeEnd: 0.6,
    chunks: [...layers, gizmo],
    twists: [
      // Subdivision : deux blocs opposés se dégagent, tournent sur eux-mêmes et se réemboîtent, chacun dans une main.
      {
        axis: 1,
        pivot: octA,
        layer: (x, y, z) => x > 0 && y > cy && z > Z,
        w0: 0.62,
        w1: 0.71,
        side: 1,
        grip: [3, 15],
        out: [0.9, 0.9, 0.9],
      },
      {
        axis: 1,
        pivot: octB,
        layer: (x, y, z) => x < 0 && y < cy && z < Z,
        w0: 0.62,
        w1: 0.71,
        side: 0,
        grip: [0, 0],
        dir: -1,
        out: [-0.9, -0.9, -0.9],
      },
      // Rotations de couches entières, une par axe.
      {
        axis: 1,
        pivot,
        layer: (_x, y) => y > cy + 1.3,
        w0: 0.74,
        w1: 0.8,
        side: 1,
        grip: [3, 15],
      },
      {
        axis: 0,
        pivot,
        layer: (x) => x < -1.3 && x > -3.2,
        w0: 0.81,
        w1: 0.87,
        side: 0,
        grip: [0, 3],
        dir: -1,
      },
      {
        axis: 2,
        pivot,
        layer: (_x, _y, z) => z > Z + 1.3,
        w0: 0.88,
        w1: 0.94,
        side: 1,
        grip: [1, 15],
      },
    ],
    rest: restAt(5.4, 5.4, 1.4),
  };
}

// ------------------------------------------------------------------ 4. backend
/** Une porte de traitement et un râtelier de sortie : les modules y passent de main en main. */
function backend(): Script {
  // Porte de traitement : huit cubes et huit barres, l'axe tourné vers la caméra pour qu'on voie à travers.
  // Le passage de main se fait dans l'espace libre entre la porte et l'étagère, jamais à travers la porte :
  // aucun bras ne doit entrer dans son ouverture.
  const gate: V3 = [-3.4, 1.9, Z];
  const rack: V3 = [3.9, 1.7, Z];
  const turn = 0.95;
  const axisN = new Vector3(Math.cos(turn), 0, -Math.sin(turn));
  const uHoop = new Vector3(Math.sin(turn), 0, Math.cos(turn));
  const vHoop = new Vector3(0, 1, 0);
  const hoop: Member[] = [];
  const r = 2.35;
  const sides = 8;
  const onHoop = (ang: number, radius: number): V3 => [
    (Math.cos(ang) * vHoop.x + Math.sin(ang) * uHoop.x) * radius,
    (Math.cos(ang) * vHoop.y + Math.sin(ang) * uHoop.y) * radius,
    (Math.cos(ang) * vHoop.z + Math.sin(ang) * uHoop.z) * radius,
  ];
  for (let k = 0; k < sides; k += 1) {
    const ang = (k * Math.PI * 2) / sides;
    hoop.push(
      m('core', [1.05, 1.05, 1.05], onHoop(ang, r), {
        tone: k === 0 ? 2 : k % 2 ? 3 : 1,
        pulse: true,
      })
    );
    // Cadre de la porte : une barre d'alu entre deux cubes voisins, tangente au cercle.
    const mid = ang + Math.PI / sides;
    const rm = r * Math.cos(Math.PI / sides);
    const tangent = new Vector3()
      .addScaledVector(uHoop, Math.cos(mid))
      .addScaledVector(vHoop, -Math.sin(mid))
      .normalize();
    const side = new Vector3().crossVectors(axisN, tangent).normalize();
    const euler = new Euler().setFromRotationMatrix(
      new Matrix4().makeBasis(tangent, side, axisN)
    );
    hoop.push(
      m(
        'a',
        [2 * r * Math.sin(Math.PI / sides) - 1.0, 0.26, 0.26],
        onHoop(mid, rm),
        {
          rot: [euler.x, euler.y, euler.z],
          pulse: true,
        }
      )
    );
  }
  const rackMembers: Member[] = [
    m('a', [0.4, 5.6, 0.5], [-1.6, 0, 0]),
    m('a', [0.4, 5.6, 0.5], [1.6, 0, 0]),
    m('g', [3.6, 0.3, 0.55], [0, -1.85, 0]),
    m('g', [3.6, 0.3, 0.55], [0, 0, 0]),
    m('g', [3.6, 0.3, 0.55], [0, 1.85, 0]),
  ];
  const chunks: Chunk[] = [
    { side: 0, anchor: gate, members: hoop },
    { side: 1, anchor: rack, members: rackMembers },
  ];
  const tilts: V3[] = [
    [0.6, 0.8, 0.2],
    [-0.5, 0.4, 0.9],
    [0.3, -0.9, 0.5],
    [0.9, 0.2, -0.6],
    [-0.7, 0.6, 0.3],
    [0.4, -0.3, 0.8],
  ];
  // Le passage de main a lieu devant la porte, dans son axe, une fois le module ressorti.
  const handOver: V3 = [0.4, 2.3, Z + 1.4];
  for (let j = 0; j < 6; j += 1) {
    const col = j % 2;
    const row = Math.floor(j / 2);
    chunks.push({
      side: 0,
      insert: [0, 0, 1],
      insertLen: 2.2,
      via: { at: handOver, side: 1, through: [1] },
      anchor: [
        rack[0] + (col === 0 ? -0.75 : 0.75),
        rack[1] - 1.85 + row * 1.85 + 0.85,
        Z,
      ],
      members: [
        m('pod', [1.35, 1.35, 1.35], [0, 0, 0], {
          tilt: tilts[j],
          tone: 1,
          tone2: 2,
        }),
      ],
    });
  }
  return {
    id: 'backend',
    duration: 8600,
    lift: 1.3,
    view: { yaw: 0.4, pitch: 0.2 },
    extent: EXTENT,
    shiftY: SHIFT_Y,
    chunks,
    rest: restAt(5.4, 5.4, 1.4),
  };
}

export const RAW_SCRIPTS: readonly Script[] = [
  web(),
  fullstack(),
  experience(),
  backend(),
];

/** Applique les réglages de gestes (prise, pré-saisie, dégagement) d'une variante à un scénario. */
export function applyTunes(
  script: Script,
  tunes: Readonly<Record<string, ActionTune>> | undefined
): Script {
  if (!tunes) return script;
  return {
    ...script,
    chunks: script.chunks.map((chunk, i) => {
      const left = tunes[`${i}:0`];
      const right = tunes[`${i}:1`];
      return left || right ? { ...chunk, tune: [left, right] } : chunk;
    }),
  };
}

export const SCRIPTS: readonly Script[] = RAW_SCRIPTS.map((script) =>
  applyTunes(script, TUNES[script.id])
);
/** Facteur de la réalisation dans le cadre étroit (portrait). */
export const COMPACT_FIT = 0.9;
/** Cadrage resserré du portrait : le constructeur garde sa taille, la réalisation rétrécit. */
const EXTENT_COMPACT = { w: 13.6, h: 13.2 } as const;
/** Scénario brut de la variante pour cadres étroits : même scénario, réalisation resserrée autour de l'axe. */
export const compactScript = (script: Script): Script => ({
  ...fitScript(script, COMPACT_FIT, Z),
  extent: EXTENT_COMPACT,
  // Réalisation resserrée : les mains attendent plus à l'extérieur que pour la grande variante.
  rest: restAt(7.4, 4.4, 1.4),
});
/** Variante pour les cadres étroits, avec les réglages de gestes de sa variante. */
export const COMPACT_SCRIPTS: readonly Script[] = RAW_SCRIPTS.map((script) =>
  applyTunes(compactScript(script), TUNES[`${script.id}-compact`])
);
