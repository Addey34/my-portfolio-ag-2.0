import {
  type Module as Mod,
  Module,
  type Placement,
  type SelFrame,
  type SelectionScene,
  SceneBuilder,
  lerp,
  quatAxis,
  quatSet,
  ramp,
  setBar,
  turn,
} from './kit';
import { galaxyMini, ludoraMini, magnotesMini } from './minis';

/**
 * PORT-3D-SELECTION-002 — le totem de Sélection.
 *
 * Un mât élancé porte trois bras ; chaque bras tient la nacelle d'une miniature
 * (Galaxy, Ludora, MagNotes). Au repos la sculpture est un éventail lisible, en
 * équilibre ; quand un projet est mis en avant, tout le totem pivote pour
 * amener son bras face à la caméra, le bras s'allonge et la miniature se
 * déploie à sa manière (anneaux, plateau, couches). Au départ vers Galaxy, les
 * deux autres miniatures et la structure se résorbent dans celle de Galaxy,
 * dont les anneaux se concentrent comme ceux de l'astrolabe.
 *
 * Tout est fonction pure de (temps, focus, départ) : réversible, stable
 * quand la sélection change vite.
 */
const REST: SelFrame = { time: 0, focus: [0, 0, 0], compact: false, leave: 0 };
const MINIS = [galaxyMini, ludoraMini, magnotesMini] as const;
const foc = (f: SelFrame, i: number): number => f.focus[i] ?? 0;
const maxOther = (f: SelFrame, i: number): number => {
  let m = 0;
  for (let k = 0; k < 3; k += 1) if (k !== i) m = Math.max(m, foc(f, k));
  return m;
};

interface Plan {
  id: string;
  extent: { w: number; h: number };
  view: { yaw: number; pitch: number };
  /** Azimut de chaque bras (rad, 0 = vers la caméra), rayon, hauteur de nacelle (cellules, depuis le sol). */
  az: readonly [number, number, number];
  radius: number;
  levels: readonly [number, number, number];
  scale: number;
  mast: number;
  deck: number;
  /** Rayon de la nacelle de chaque projet. */
  dock: readonly [number, number, number];
}

const WIDE: Plan = {
  id: 'totem',
  extent: { w: 26, h: 26 },
  view: { yaw: -0.3, pitch: 0.16 },
  az: [-1.0, 0.1, 1.0],
  radius: 8.0,
  levels: [14.8, 5.6, 9.8],
  scale: 1.14,
  mast: 24.4,
  deck: 13,
  dock: [2.6, 4.9, 4.2],
};

const NARROW: Plan = {
  id: 'totem',
  extent: { w: 27.5, h: 18.5 },
  view: { yaw: -0.2, pitch: 0.2 },
  az: [-1.2, 0.0, 1.2],
  radius: 8.6,
  levels: [9.6, 2.2, 6.4],
  scale: 0.94,
  mast: 17.6,
  deck: 12,
  dock: [2.6, 4.9, 4.2],
};

/** Place d'une miniature : bras au repos, puis rotation, allongement et déploiement du projet. */
function arm(
  plan: Plan,
  floor: number,
  i: number,
  e: number
): [number, number, number] {
  const r = plan.radius * (1 + 0.2 * e);
  return [
    r * Math.sin(plan.az[i]),
    floor + plan.levels[i] + 0.55,
    r * Math.cos(plan.az[i]),
  ];
}

/** Replie un module vers Galaxy et le résorbe, pendant le départ. */
function foldTo(
  o: Placement,
  leave: number,
  target: readonly [number, number, number],
  delay: number
): void {
  const c = ramp(leave, 0.04 + delay * 0.2, 0.7 + delay * 0.2);
  o.px = lerp(o.px, target[0], c);
  o.py = lerp(o.py, target[1], c);
  o.pz = lerp(o.pz, target[2], c);
  o.s *= 1 - ramp(leave, 0.3 + delay * 0.2, 0.85 + delay * 0.1);
}

function build(plan: Plan): SelectionScene {
  const b = new SceneBuilder();
  const { h: H } = plan.extent;
  const floor = -H / 2;
  const yawOf = (f: SelFrame): number => {
    let y = 0;
    for (let i = 0; i < 3; i += 1) y -= foc(f, i) * plan.az[i];
    return y;
  };
  const root = new Module(-1, (f, o) => {
    quatAxis(o, 0, 1, 0, yawOf(f));
  });
  const galaxyAt = arm(plan, floor, 0, 0);
  const minis: Mod[] = [0, 1, 2].map(
    (i) =>
      new Module(
        i,
        (f, o) => {
          const e = foc(f, i);
          const p = arm(plan, floor, i, e);
          o.px = p[0];
          o.py = p[1];
          o.pz = p[2];
          o.s = plan.scale * (0.9 + 0.34 * e - 0.05 * maxOther(f, i));
          if (i === 0) {
            o.s *= 1 + 0.22 * ramp(f.leave, 0, 0.7);
            o.s *= 1 - ramp(f.leave, 0.74, 1.0);
          } else foldTo(o, f.leave, galaxyAt, i === 1 ? 0 : 0.35);
          // Nacelle : la miniature garde sa face vers la caméra quand le totem tourne.
          quatAxis(o, 0, 1, 0, -yawOf(f));
          // Ludora s'incline vers le visiteur : le plateau se montre.
          if (i === 1) turn(o, 'x', 0.34 * e);
        },
        root
      )
  );
  const struct = new Module(
    -2,
    (f, o) => {
      foldTo(o, f.leave, galaxyAt, 0.1);
    },
    root
  );

  // Socle : un plateau mince, une plaque incrustée, un liseré d'aluminium.
  b.fixed('g', struct, [0, floor + 0.4, 0], [plan.deck, 0.8, plan.deck]);
  b.fixed(
    'a',
    struct,
    [0, floor + 0.86, 0],
    [plan.deck - 2.6, 0.12, plan.deck - 2.6]
  );
  b.fixed(
    'a',
    struct,
    [0, floor + 0.45, plan.deck / 2 + 0.05],
    [plan.deck, 0.2, 0.2]
  );
  // Mât, finale, colliers.
  b.fixed(
    'g',
    struct,
    [0, floor + 0.8 + plan.mast / 2, 0],
    [1.3, plan.mast, 1.3]
  );
  b.fixed('o', struct, [0, floor + 1.1 + plan.mast, 0], [0.8, 0.8, 0.8]);
  [0, 1, 2].forEach((i) => {
    b.fixed(
      'a',
      struct,
      [0, floor + plan.levels[i] - 0.1, 0],
      [2.3, 0.28, 2.3]
    );
    // Bras : du mât à la nacelle, plus un hauban fin qui le tient.
    b.cube(
      'g',
      struct,
      (p, f) => {
        const e = foc(f, i);
        const t = arm(plan, floor, i, e);
        setBar(p, 0, t[1] - 0.45, 0, t[0], t[1] - 0.45, t[2], 0.6);
      },
      {}
    );
    b.cube(
      'a',
      struct,
      (p, f) => {
        const e = foc(f, i);
        const t = arm(plan, floor, i, e);
        setBar(p, 0, t[1] + 3.4, 0, t[0] * 0.9, t[1] - 0.45, t[2] * 0.9, 0.13);
      },
      {}
    );
  });

  // Nacelles : plateau, liseré et voyant de projet, dans le repère de la miniature.
  [0, 1, 2].forEach((i) => {
    const m = minis[i];
    const rad = plan.dock[i];
    b.fixed('g', m, [0, -0.3, 0], [rad * 2, 0.6, rad * 2]);
    b.fixed('a', m, [0, -0.05, 0], [rad * 2 - 0.5, 0.1, rad * 2 - 0.5]);
    b.cube(
      'o',
      m,
      (p, f, e) => {
        quatSet(p, 0, 0, 0, 1);
        p.px = 0;
        p.py = -0.3;
        p.pz = rad + 0.04;
        p.sx = rad * 1.2;
        p.sy = 0.2;
        p.sz = 0.14;
        p.glow = 0.12 + 0.6 * e;
        void f;
      },
      { tone: i + 1 }
    );
  });
  minis.forEach((m, i) => MINIS[i](b, m));

  const anchors = minis.map((m) => {
    const w = m.resolve(REST);
    return [w.px, w.py + 3.3 * w.s, w.pz] as const;
  });
  return {
    id: plan.id,
    extent: plan.extent,
    view: plan.view,
    g: b.g,
    a: b.a,
    o: b.o,
    anchors,
  };
}

export const buildTotem = (compact: boolean): SelectionScene =>
  build(compact ? NARROW : WIDE);
