import {
  SceneBuilder,
  Module,
  hash,
  quatId,
  quatY,
  quatZ,
  ramp,
  rotate,
  setBox,
  turn,
  type CubeStyle,
  type Fin,
  type Pose,
  type SelFrame,
  type SelPlace,
  type SelectionScene,
} from '../selection/kit';
import { newXf } from '../solutions/xf';

/**
 * Contact — « Le courrier » (PORT-3D-CONTACT-003, finition PORT-3D-CONTACT-004).
 *
 * Une lettre posée sur son enveloppe par avion, dressée contre le fond du studio. L'enveloppe est de graphite : un
 * cadre, une plaque encastrée, les plis du rabat en alu et une bordure alternant accent et bleu ; une seconde
 * enveloppe, de papier, se tient en retrait, en éventail. La feuille, de papier, est pliée en deux : son tiers haut
 * se redresse et casse le reflet d'une surface plane ; des lignes de texte (blocs de graphite) la couvrent ; un
 * cachet d'accent en étoile, avec son empreinte, la scelle à l'angle de l'enveloppe. Rien ne se rapporte à une
 * machine ou à un monument : c'est l'objet même de la correspondance, lu d'un coup d'œil.
 *
 * Mécanique visible : à l'arrivée, la feuille descend vers l'enveloppe en se dépliant, se pose, puis le cachet tombe
 * à plat. Tout est une fonction pure de `seat` (le vol vers Contact) : au repos la lettre est complète et posée, rien
 * ne tourne en permanence, aucune lumière d'état.
 *
 * Matière : les trois finitions du parcours seulement ; la teinte (`tone`) et un éclat négatif (`glow` < 0 atténue
 * l'albédo de l'instance) règlent le papier, le bleu de la bordure et les contrastes, sans toucher à l'éclairage.
 *
 * Repère (cellules) : x à droite, y vers le haut, z vers la caméra, origine au centre de l'emprise mesurée, sol en
 * `y = −h / 2`. La composition est écrite dans le repère de l'enveloppe (z = sa normale), puis dressée et tournée
 * par un module ; l'emprise est mesurée sur les pièces mêmes (aucune dimension recopiée à la main).
 */

/**
 * Cadrage : la composition, tournée et vue en perspective, occupe moins de largeur à l'écran que son boîtier mesuré ;
 * on annonce une largeur de cadrage resserrée pour qu'elle remplisse sa zone. La hauteur reste exacte (appui au sol).
 */
export const FRAMING_W = 0.9;

/**
 * Taille de la composition en cellules : l'échelle du studio est plafonnée (`MAX_SCALE_STUDIO`), la présence à l'écran
 * ne dépend donc que du nombre de cellules que couvre la lettre. Valeur choisie pour la remplir sans chevaucher le texte.
 */
export const GROWTH = 1.22;

/** Échelle du cadre étroit. */
export const COMPACT_SCALE = 0.8;

/** Enveloppe : largeur, hauteur, épaisseur. */
export const ENV_W = 13.6;
export const ENV_H = 9.6;
export const ENV_T = 0.8;
/** Feuille dépliée : largeur, hauteur, épaisseur ; elle est pliée en deux panneaux : le haut se redresse. */
export const CARD_W = 9.6;
export const CARD_H = 9.2;
export const CARD_T = 0.2;
/** Hauteur des deux panneaux, du bas vers le haut. */
const PANEL_H = [6.2, 3] as const;
/** Centre de la feuille (repère de l'enveloppe) et lacet au repos. */
const CARD_X = -1;
const CARD_Y = 1.4;
const CARD_ROT = -0.06;
/** Angle cumulé des panneaux au repos, et surcroît à l'arrivée (la feuille se déplie en se posant). */
export const FOLD_REST = [0, 0.13] as const;
export const FOLD_OPEN = [0, 0.42] as const;
/** Mise en place du lecteur : inclinaison vers l'arrière (rad) et lacet de l'ensemble. */
export const LEAN = 0.27;
const YAW = -0.38;
/** Lignes de texte de la feuille. */
export const TEXT_ROWS = 6;
/** Fenêtres de `seat` : descente de la feuille, puis chute du cachet. */
export const SLIDE_FROM = 0.2;
export const SLIDE_TO = 0.8;
export const SEAL_FROM = 0.58;
/** Course de la feuille (x, y dans le plan de l'enveloppe ; z de survol), lacet à l'arrivée, chute du cachet (z). */
export const SLIDE_DX = 3.2;
export const SLIDE_DY = 2.4;
export const SLIDE_DZ = 1;
const SLIDE_TWIST = 0.12;
export const SEAL_DROP = 2.2;
const SEAL_TILT = 0.3;

/** Teintes du parcours (indices de `SolutionsMatter`) : bleu de statut, papier. */
const TONE_BLUE = 4;
const TONE_PAPER = 7;

/** Glissement de la feuille : 0 (en retrait) à 1 (en place). Lissé ; absent = en place. */
export const slideOf = (seat: number | undefined): number =>
  ramp(seat ?? 1, SLIDE_FROM, SLIDE_TO);
/** Descente du cachet : 0 (en l'air) à 1 (posé). */
export const sealOf = (seat: number | undefined): number =>
  ramp(seat ?? 1, SEAL_FROM, 1);
/** Écart restant de la feuille à sa place : freine en approchant (sortie de courbe quadratique). */
const awayOf = (seat: number | undefined): number => (1 - slideOf(seat)) ** 2;
/** Hauteur restante du cachet : il accélère en tombant (gravité), puis se pose. */
const dropOf = (seat: number | undefined): number => 1 - sealOf(seat) ** 2;

interface Bounds {
  w: number;
  h: number;
  dx: number;
  dy: number;
}

/** Boîte englobante des places de la scène à `seat` = 1 (cellules) : dimensions et décalage de recentrage. */
function measure(scene: SelectionScene): Bounds {
  const xf = newXf();
  const frame: SelFrame = {
    time: 0,
    focus: [0, 0, 0],
    compact: false,
    leave: 0,
    seat: 1,
  };
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  const v = { x: 0, y: 0, z: 0 };
  const q = { x: 0, y: 0, z: 0, w: 1 };
  for (const fin of ['g', 'a', 'o'] as const)
    for (const place of scene[fin]) {
      place(frame, xf);
      q.x = xf.qx;
      q.y = xf.qy;
      q.z = xf.qz;
      q.w = xf.qw;
      for (const sx of [-1, 1])
        for (const sy of [-1, 1])
          for (const sz of [-1, 1]) {
            rotate(q, (sx * xf.sx) / 2, (sy * xf.sy) / 2, (sz * xf.sz) / 2, v);
            x0 = Math.min(x0, xf.x + v.x);
            x1 = Math.max(x1, xf.x + v.x);
            y0 = Math.min(y0, xf.y + v.y);
            y1 = Math.max(y1, xf.y + v.y);
          }
    }
  return { w: x1 - x0, h: y1 - y0, dx: (x0 + x1) / 2, dy: (y0 + y1) / 2 };
}

function build(compact: boolean): SelectionScene {
  const k = (compact ? COMPACT_SCALE : 1) * GROWTH;
  const plateZ = ENV_T / 2 + 0.06;
  /** Cote de la face de la feuille posée (centre de l'épaisseur). */
  const cardZ = ENV_T / 2 + 0.12 + 0.12 + CARD_T / 2;
  /** Ordonnée plate (repère de la feuille) du bas de chaque panneau. */
  const flatBase = [-CARD_H / 2, -CARD_H / 2 + PANEL_H[0]];
  /** Ordonnée plate de la charnière entre deux panneaux (rangées de texte placées hors des plis). */
  const panelOf = (ly: number): 0 | 1 => (ly >= flatBase[1] ? 1 : 0);

  /** Dresse l'objet (inclinaison vers l'arrière) puis le tourne autour de la verticale. */
  const stand = new Module(0, (_f, out) => {
    quatId(out);
    quatY(out, YAW);
    turn(out, 'x', -LEAN);
  });
  /** Seconde enveloppe : décalée en retrait et en éventail dans le repère de la première. */
  const behind = new Module(
    0,
    (_f, out) => {
      out.px = 1.5;
      out.py = 1.3;
      out.pz = -1.6;
      quatZ(out, 0.075);
    },
    stand
  );

  const b = new SceneBuilder();
  const box = (
    fin: Fin,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    style?: CubeStyle
  ): void => {
    b.cube(
      fin,
      stand,
      (p) => {
        setBox(p, x, y, z, w, h, d);
      },
      style
    );
  };
  /** Barre plane de longueur `|ab|`, de section `thick` × `d`, posée à la cote `z`. */
  const bar = (
    fin: Fin,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    z: number,
    thick: number,
    d: number,
    style?: CubeStyle
  ): void => {
    b.cube(
      fin,
      stand,
      (p) => {
        setBox(
          p,
          (ax + bx) / 2,
          (ay + by) / 2,
          z,
          Math.hypot(bx - ax, by - ay),
          thick,
          d
        );
        quatZ(p, Math.atan2(by - ay, bx - ax));
      },
      style
    );
  };
  /**
   * Pose d'un élément de la feuille. Chaque panneau repart du haut du précédent, tourné de son angle cumulé ; l'élément
   * est repéré par son ordonnée plate `ly` et sa cote `lz` au-dessus du papier. L'ensemble est ensuite tourné autour du
   * centre de la feuille et déplacé (descente de `seat`).
   */
  const onCard = (
    p: Pose,
    f: SelFrame,
    panel: 0 | 1,
    lx: number,
    ly: number,
    lz: number,
    w: number,
    h: number,
    d: number
  ): number => {
    const away = awayOf(f.seat);
    const rot = CARD_ROT + SLIDE_TWIST * away;
    // Base du panneau : on remonte les panneaux précédents le long de leur direction.
    let by = -CARD_H / 2;
    let bz = 0;
    for (let i = 0; i < panel; i += 1) {
      const a = FOLD_REST[i] + FOLD_OPEN[i] * away;
      by += Math.cos(a) * PANEL_H[i];
      bz += Math.sin(a) * PANEL_H[i];
    }
    const ang = FOLD_REST[panel] + FOLD_OPEN[panel] * away;
    const t = ly - flatBase[panel];
    const y = by + t * Math.cos(ang) - lz * Math.sin(ang);
    const z = bz + t * Math.sin(ang) + lz * Math.cos(ang);
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    setBox(
      p,
      CARD_X + SLIDE_DX * away + lx * cos - y * sin,
      CARD_Y + SLIDE_DY * away + lx * sin + y * cos,
      cardZ + SLIDE_DZ * away + z,
      w,
      h,
      d
    );
    quatZ(p, rot);
    if (ang !== 0) turn(p, 'x', ang);
    return ang;
  };

  // Enveloppe de graphite : le corps (cadre) et la plaque encastrée, un ton plus sombre.
  box('g', 0, 0, 0, ENV_W, ENV_H, ENV_T, { glow: 0.06 });
  box('g', 0, 0, plateZ, ENV_W - 1.3, ENV_H - 1.3, 0.12, { glow: -0.2 });
  // Rabat : deux plis en V, du haut des côtés vers le centre ; plis du bas, de chaque coin vers le centre.
  const foldZ = plateZ + 0.1;
  const pw = ENV_W / 2 - 0.65;
  const ph = ENV_H / 2 - 0.65;
  const apexY = ENV_H * 0.1;
  const crease: CubeStyle = { tone: TONE_PAPER, glow: -0.3 };
  bar('a', -pw, ph, 0, apexY, foldZ, 0.28, 0.08, crease);
  bar('a', pw, ph, 0, apexY, foldZ, 0.28, 0.08, crease);
  bar('a', -pw, -ph, -1.3, -ENV_H * 0.04, foldZ, 0.22, 0.08, crease);
  bar('a', pw, -ph, 1.3, -ENV_H * 0.04, foldZ, 0.22, 0.08, crease);

  // Seconde enveloppe, de papier, en retrait.
  b.cube(
    'a',
    behind,
    (p) => {
      setBox(p, 0, 0, 0, ENV_W - 0.8, ENV_H - 0.4, ENV_T);
    },
    { tone: TONE_PAPER, glow: -0.58 }
  );

  // Bordure « par avion » sur le cadre : segments d'accent et de bleu en alternance.
  const inset = 0.32;
  const stripe = 0.3;
  const stripeZ = ENV_T / 2 + 0.04;
  const edge = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    horizontal: boolean,
    phase: number
  ): void => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.round(len / 1.05));
    for (let i = 0; i < n; i += 1) {
      const mid = (i + 0.5) / n;
      const l = len / n - 0.12;
      const accent = (i + phase) % 2 === 0;
      box(
        accent ? 'o' : 'a',
        x0 + (x1 - x0) * mid,
        y0 + (y1 - y0) * mid,
        stripeZ,
        horizontal ? l : stripe,
        horizontal ? stripe : l,
        0.08,
        accent ? undefined : { tone: TONE_BLUE, glow: -0.32 }
      );
    }
  };
  const ex = ENV_W / 2 - inset;
  const ey = ENV_H / 2 - inset;
  edge(-ex, ey, ex, ey, true, 0);
  edge(-ex, -ey, ex, -ey, true, 1);
  edge(-ex, -ey + 0.55, -ex, ey - 0.55, false, 1);
  edge(ex, -ey + 0.55, ex, ey - 0.55, false, 0);

  // Timbre : cadre de papier et fenêtre de graphite, discret, en haut à droite de la plaque.
  const stampX = ENV_W / 2 - 1.9;
  const stampY = ENV_H / 2 - 2.35;
  box('a', stampX, stampY, plateZ + 0.07, 1.5, 1.9, 0.1, {
    tone: TONE_PAPER,
    glow: -0.4,
  });
  box('g', stampX, stampY, plateZ + 0.14, 1.12, 1.52, 0.06, { glow: -0.15 });

  // Feuille de papier, pliée en trois : chaque panneau penche un peu plus que le précédent, les reflets se répartissent
  // en bandes au lieu d'un aplat.
  /** Éclat par panneau : le plus penché reçoit le plus de lumière, on l'atténue le plus. */
  const PAPER_GLOW = [-0.42, -0.44] as const;
  ([0, 1] as const).forEach((panel) => {
    b.cube(
      'a',
      stand,
      (p, f) => {
        onCard(
          p,
          f,
          panel,
          0,
          flatBase[panel] + PANEL_H[panel] / 2,
          0,
          CARD_W,
          PANEL_H[panel] - 0.025,
          CARD_T
        );
      },
      { tone: TONE_PAPER, glow: PAPER_GLOW[panel] }
    );
  });
  // Lignes de texte : des mots (blocs de graphite) ; la première (en tête) et la dernière sont courtes.
  const rowsY = [3.4, 2.35, 0.8, -0.25, -1.3, -2.35];
  const left = -CARD_W / 2 + 1;
  const usable = CARD_W - 2;
  rowsY.forEach((ly, r) => {
    const panel = panelOf(ly);
    let x = 0;
    for (let i = 0; x < usable - 0.4; i += 1) {
      const w = Math.min(1 + hash(r * 17 + i * 5 + 3) * 2, usable - x);
      if (r === 0 && x > usable * 0.35) break;
      if (r === rowsY.length - 1 && x > usable * 0.35) break;
      const lx = left + x + w / 2;
      b.cube('g', stand, (p, f) => {
        onCard(p, f, panel, lx, ly, CARD_T / 2 + 0.05, w - 0.14, 0.34, 0.1);
      });
      x += w + 0.2;
    }
  });

  // Cachet : étoile d'accent (deux carrés décalés de 45°) et empreinte de graphite, à l'angle de la feuille ; il
  // descend en dernier, à plat. Sa base rejoint l'enveloppe : la cire a coulé sur le papier et sur la plaque.
  const sealX = CARD_W / 2 - 1.25;
  const sealY = -CARD_H / 2 + 1.45;
  const sealZ = CARD_T / 2 + 0.3;
  const sealAt = (
    p: Pose,
    f: SelFrame,
    lift: number,
    w: number,
    d: number,
    turned: number
  ): void => {
    onCard(
      p,
      f,
      0,
      sealX,
      sealY,
      sealZ + lift + dropOf(f.seat) * SEAL_DROP,
      w,
      w,
      d
    );
    // Au lâcher le cachet est penché ; il se couche en tombant. Rotation locale autour de x puis du lacet voulu.
    const tilt = SEAL_TILT * dropOf(f.seat);
    quatZ(p, CARD_ROT + SLIDE_TWIST * awayOf(f.seat) + turned);
    if (tilt !== 0) turn(p, 'x', tilt);
  };
  b.cube('o', stand, (p, f) => {
    sealAt(p, f, 0, 1.75, 0.56, 0);
  });
  b.cube('o', stand, (p, f) => {
    sealAt(p, f, 0, 1.75, 0.5, Math.PI / 4);
  });
  b.cube(
    'o',
    stand,
    (p, f) => {
      sealAt(p, f, 0.3, 1.1, 0.12, Math.PI / 8);
    },
    { glow: 0.12 }
  );
  b.cube(
    'g',
    stand,
    (p, f) => {
      sealAt(p, f, 0.37, 0.62, 0.08, Math.PI / 4);
    },
    { glow: -0.1 }
  );

  // Mesure sur les pièces, puis recentrage (pied au sol) et mise à l'échelle du cadre.
  const raw: SelectionScene = {
    id: 'contact',
    extent: { w: 1, h: 1 },
    view: { yaw: 0, pitch: 0.3 },
    g: b.g,
    a: b.a,
    o: b.o,
    anchors: [[0, 0, 0]],
    order: b.order,
  };
  const m = measure(raw);
  const wrap = (list: SelPlace[]): SelPlace[] =>
    list.map((place) => (f, o) => {
      place(f, o);
      o.x = (o.x - m.dx) * k;
      o.y = (o.y - m.dy) * k;
      o.z *= k;
      o.sx *= k;
      o.sy *= k;
      o.sz *= k;
    });
  return {
    ...raw,
    extent: { w: m.w * k * FRAMING_W, h: m.h * k },
    g: wrap(b.g),
    a: wrap(b.a),
    o: wrap(b.o),
  };
}

const cache: Array<SelectionScene | undefined> = [];
/** Composition de Contact (large ou étroite), construite une fois : aucune graine ne la modifie. */
export function contactScene(compact: boolean = false): SelectionScene {
  const i = compact ? 1 : 0;
  return (cache[i] ??= build(compact));
}

export type { SelFrame };
