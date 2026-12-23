import {
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  Path,
  Shape,
  Vector2,
  Vector3,
} from 'three';
import {
  C4_GAME,
  LO_SOLVE,
  NIM_GAME,
  c4New,
  c4Play,
  loPress,
  loStart,
  nimNew,
  nimPlay,
} from './gameRules';
import { sharedRod } from './geometry';
import {
  box,
  disk,
  ease,
  glow,
  gold,
  group,
  ink,
  joinDetails,
  metal,
  piece,
  ring,
  silver,
} from './kit';

const pi = Math.PI,
  tau = 2 * pi;

/** Chaque image des trois parties, jouée par les règles réelles. */
export function gameFrames() {
  let c = c4New(),
    n = nimNew(),
    l = loStart();
  const chips = C4_GAME.map((col) => {
    const row = c.columns[col].length,
      seat = c.current;
    c = c4Play(c, col);
    return { col, row, seat };
  });
  const heaps = [n, ...NIM_GAME.map((move) => (n = nimPlay(n, move)))];
  const lamps = [l, ...LO_SOLVE.map(([x, y]) => (l = loPress(l, x, y)))];
  return { chips, line: c.line, heaps, lamps };
}

/** Tambour de Ludora : trois jeux sur une même mécanique, une face par jeu. */
export function drum() {
  const root = new Group(),
    rotor = group(root),
    dark = ink(),
    steel = silver(),
    brass = gold(),
    black = metal('#0c1525', 0.24),
    teal = metal('#0c6976', 0.4);
  const pulse = glow('#ffb949'),
    ice = glow('#a4edff'),
    enamel = metal('#235788', 0.38, 0.36);
  // Un léger retour de lumière conserve la lecture des pions côté ombre.
  for (const m of [enamel, brass, steel]) {
    m.emissive.copy(m.color);
    m.emissiveIntensity = m === enamel ? 0.19 : 0.075;
  }
  const { chips, line, heaps, lamps } = gameFrames();
  const spindle = (g: Group, r: number, h: number, y: number, m: typeof dark) =>
    piece(g, sharedRod(r, h, 48), m, 0, y);
  spindle(root, 0.226, 3.74, 0, steel);
  // Le rotor triangulaire est pris entre deux paliers coaxiaux.
  const flange = new Shape();
  flange.moveTo(-1.56, -1.12);
  flange.lineTo(1.56, -1.12);
  flange.quadraticCurveTo(2.15, -1.12, 1.87, -0.59);
  flange.lineTo(0.32, 2.1);
  flange.quadraticCurveTo(0, 2.57, -0.32, 2.1);
  flange.lineTo(-1.87, -0.59);
  flange.quadraticCurveTo(-2.15, -1.12, -1.56, -1.12);
  const bore = new Path();
  bore.absarc(0, 0, 0.275, 0, tau, true);
  flange.holes.push(bore);
  const [thick, thin] = [0.092, 0.043].map(
    (depth) =>
      new ExtrudeGeometry(flange, {
        depth,
        bevelSegments: 3,
        bevelSize: 0.02,
        bevelThickness: 0.014,
      })
  );
  for (const sign of [-1, 1]) {
    const cap = group(rotor, 0, sign * 1.52);
    cap.rotation.x = sign < 0 ? pi : 0;
    for (const [y, m, r] of [
      [0, dark, 1],
      [0.106, brass, 0.993],
      [0.165, steel, 0.967],
      [0.237, dark, 0.91],
    ] as const) {
      const layer = piece(cap, y === 0 ? thick : thin, m, 0, y);
      layer.rotation.x = -pi / 2;
      layer.scale.set(r, sign * r, 1);
    }
    for (let j = 0; j < 3; j++) {
      const rib = group(cap);
      rib.rotation.y = (j * tau) / 3;
      box(rib, steel, 0.32, 0.067, 1.2, 0, 0.296, -1.19 * sign, 0.033);
      box(rib, brass, 0.065, 0.036, 0.86, 0, 0.341, -1.17 * sign);
      for (const z of [-1, 1]) {
        const socket = group(rib, 0.51 * z, 0, sign * 0.67);
        spindle(socket, 0.101, 0.063, 0.295, brass);
        box(socket, dark, 0.126, 0.012, 0.024, 0, 0.328);
      }
    }
    const axle = group(root, 0, sign * 1.52);
    if (sign < 0) axle.rotation.x = pi;
    for (const [r, h, y, m] of [
      [0.59, 0.094, 0.36, dark],
      [0.524, 0.083, 0.423, brass],
      [0.429, 0.088, 0.491, steel],
      [0.32, 0.081, 0.548, dark],
      [0.168, 0.052, 0.59, brass],
    ] as const)
      spindle(axle, r, h, y, m);
    for (let j = 0; j < 24; j++) {
      const tooth = box(axle, steel, 0.076, 0.094, 0.096, 0, 0.368, 0, 0.013);
      tooth.rotation.y = (j * tau) / 24;
      tooth.translateZ(0.597);
    }
    joinDetails(axle);
  }
  const faces = [0, 1, 2].map((i) => {
    const pivot = group(rotor);
    pivot.rotation.y = (i * tau) / 3;
    const face = group(pivot, 0, 0, 1.08);
    const corner = group(face, -Math.sqrt(3) * 1.08);
    spindle(corner, 0.14, 3.12, 0, dark);
    for (let j = 0; j < 10; j++) {
      const flute = box(corner, steel, 0.034, 2.42, 0.022);
      flute.rotation.y = (j * tau) / 10;
      flute.translateZ(0.14);
    }
    for (const sign of [-1, 1]) {
      for (const [r, h, y, m] of [
        [0.216, 0.185, 1.422, enamel],
        [0.193, 0.076, 1.292, brass],
        [0.163, 0.041, 1.214, steel],
      ] as const)
        spindle(corner, r, h, y * sign, m);
      box(face, dark, 3.55, 0.14, 0.21, 0, 1.422 * sign, 0, 0.04);
      box(face, brass, 3.4, 0.039, 0.034, 0, 1.476 * sign, 0.107);
    }
    for (let j = 0; j < 3; j++)
      box(
        face,
        i === j ? pulse : steel,
        0.233,
        0.045,
        0.02,
        (j - 1) * 0.29,
        1.405,
        0.111
      );
    joinDetails(corner);
    return face;
  });
  const [grid, nim, lights] = faces;
  for (const side of [-1, 1])
    for (const face of [grid, lights]) {
      box(face, dark, 0.107, 2.68, 0.237, side * 1.615, 0, 0, 0.042);
      box(face, brass, 0.024, 2.58, 0.037, side * 1.625, 0, 0.114);
    }
  const pitch = 0.436,
    X = (x: number) => (x - 3) * pitch,
    Y = (y: number) => (y - 2.5) * pitch;
  const plate = new Shape();
  plate.moveTo(-1.575, -1.36);
  plate.lineTo(1.575, -1.36);
  plate.lineTo(1.575, 1.36);
  plate.lineTo(-1.575, 1.36);
  plate.closePath();
  for (let c = 0; c < 7; c++)
    for (let r = 0; r < 6; r++) {
      const hole = new Path();
      hole.absarc(X(c), Y(r), 0.174, 0, tau, true);
      plate.holes.push(hole);
      ring(grid, steel, 0.183, 0.008, X(c), Y(r), 0.169);
    }
  piece(
    grid,
    new ExtrudeGeometry(plate, {
      depth: 0.052,
      curveSegments: 12,
      bevelSegments: 2,
      bevelThickness: 0.014,
      bevelSize: 0.012,
    }),
    enamel,
    0,
    0,
    0.103
  );
  box(grid, black, 3.156, 2.71, 0.055, 0, 0, -0.139);
  for (let j = 0; j <= 7; j++)
    box(grid, dark, 0.02, 2.69, 0.211, X(j) - pitch / 2, 0, 0);
  const red = metal('#e83c24', 0.2),
    yellow = metal('#ffb21f', 0.19);
  for (const m of [red, yellow]) {
    m.emissive.copy(m.color);
    m.emissiveIntensity = 0.24;
  }
  joinDetails(grid);
  const tokens = group(grid);
  const moves = chips.map(({ col, row, seat }) => {
    const g = group(tokens, X(col)),
      m = seat ? yellow : red;
    g.name = 'jeton-' + col + '-' + row;
    disk(g, m, 0.203, 0.121);
    ring(g, m, 0.131, 0.021, 0, 0, 0.061);
    disk(g, m, 0.107, 0.025, 0, 0, 0.064);
    joinDetails(g);
    const win = ring(g, ice, 0.143, 0.014, 0, 0, 0.081);
    return { g, win, row, col };
  });
  // Chaque anneau est alésé pour laisser passer la tige sans la traverser.
  const profile = [
    [0.058, -0.155],
    [0.201, -0.155],
    [0.254, -0.132],
    [0.285, -0.092],
    [0.292, -0.043],
    [0.292, 0.043],
    [0.285, 0.092],
    [0.254, 0.132],
    [0.201, 0.155],
    [0.058, 0.155],
    [0.058, -0.155],
  ];
  const beadGeo = new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    40
  );
  const piles = heaps[0].heaps.map((count, i) => {
    const rail = group(nim, (i - 1.5) * 0.775);
    spindle(rail, 0.045, 2.77, 0, steel);
    const shade = metal(['#f18350', '#3fc8b5', '#916bbc', '#e9a43c'][i], 0.31);
    shade.emissive.copy(shade.color);
    shade.emissiveIntensity = 0.18;
    for (const sign of [-1, 1]) {
      spindle(rail, 0.202, 0.112, sign * 1.312, brass);
      spindle(rail, 0.14, 0.06, sign * 1.228, dark);
    }
    return Array.from({ length: count }, (_, j) => {
      const b = group(rail, 0, -1.039 + j * 0.321);
      b.name = 'nim-' + i + '-' + j;
      piece(b, beadGeo, shade);
      for (const d of [-1, 1])
        ring(b, brass, 0.291, 0.009, 0, d * 0.044).rotation.x = pi / 2;
      return b;
    });
  });
  const jade = metal('#0d999f', 0.24),
    off = metal('#142d47', 0.3);
  box(lights, teal, 3.13, 2.731, 0.184, 0, 0, -0.044, 0.092);
  for (const x of [-1.466, 1.466])
    box(lights, brass, 0.046, 2.603, 0.078, x, 0, 0.052);
  const keys = group(lights);
  const buttons = lamps[0].map((_, i) => {
    const g = group(
      keys,
      ((i % 5) - 2) * 0.546,
      (2 - Math.floor(i / 5)) * 0.53,
      0.096
    );
    g.name = 'lampe-' + i;
    box(g, black, 0.538, 0.525, 0.122, 0, 0, 0, 0.061);
    const key = group(g);
    const bevel = box(key, jade, 0.465, 0.454, 0.19, 0, 0, 0.111, 0.077);
    const lens = box(key, ice, 0.36, 0.35, 0.048, 0, 0, 0.199, 0.023);
    const touch = ring(key, pulse, 0.113, 0.029, 0, 0, 0.249);
    return { key, bevel, lens, touch };
  });
  const eyeLocal = new Vector3();
  let last = 0,
    start = 0,
    picked = -2,
    turn = 0;
  return {
    root,
    // Le dos plein masque les touches et les jetons. Conserver les chants visibles de biais.
    orient(eye: Vector3) {
      keys.visible = lights.worldToLocal(eyeLocal.copy(eye)).z > -2;
      tokens.visible = grid.worldToLocal(eyeLocal.copy(eye)).z > -2;
    },
    step(t: number, choice: number, animated: boolean) {
      if (choice !== picked) {
        start = t;
        picked = choice;
      }
      const phase = animated ? (t - start) / 9.6 : 0.31;
      const part = phase % 1,
        id = choice < 0 ? Math.floor(phase) % 3 : choice;
      const target = id + (choice < 0 ? ease((part - 0.81) / 0.19) : 0);
      const delta = ((((target - turn) % 3) + 4.5) % 3) - 1.5;
      turn +=
        animated && last
          ? delta * (1 - Math.exp(-Math.min(0.12, Math.max(0, t - last)) * 8))
          : delta;
      last = t;
      rotor.rotation.y = (-turn * tau) / 3;
      const progress = (i: number) =>
        i === id ? part : i === (id + 1) % 3 ? 0 : choice < 0 ? 1 : 0;
      const move = animated
        ? 8 + Math.min(11, Math.max(0, progress(0) - 0.048) * 16)
        : 14;
      moves.forEach(({ g, win, row, col }, j) => {
        const f = Math.min(1, Math.max(0, (move - j) * 1.37));
        g.visible = f > 0;
        g.position.y = Y(row) + (1.14 - Y(row)) * (1 - f * f);
        win.visible =
          move === 19 && line.some(([x, y]) => x === col && y === row);
      });
      const nimMove = animated
        ? Math.min(7, Math.max(0, progress(1) - 0.064) * 10.6)
        : 1;
      const index = Math.floor(nimMove),
        k = nimMove - index;
      piles.forEach((pile, i) =>
        pile.forEach((bead, j) => {
          const count = heaps[index].heaps[i],
            take = j >= heaps[Math.min(7, index + 1)].heaps[i];
          const leave = take ? ease((k - 0.064 * (count - 1 - j)) * 1.68) : 0;
          bead.visible = j < count && leave < 1;
          bead.scale.y = 1 - leave;
          bead.position.y = -1.039 + j * 0.321 + 0.15 * leave;
        })
      );
      const presses = animated
        ? Math.min(7, Math.max(0, progress(2) - 0.07) * 10.55)
        : 2;
      const step = Math.floor(presses),
        d = presses - step;
      const press = LO_SOLVE[step];
      buttons.forEach(({ key, bevel, lens, touch }, i) => {
        const hit = !!press && i === press[0] + press[1] * 5;
        const lit = lamps[step + Number(d > 0.48)][i];
        key.position.z = hit ? -0.047 * Math.sin(pi * d) : 0;
        touch.visible = hit;
        bevel.material = lit ? jade : dark;
        lens.material = lit ? ice : off;
        lens.name = lit ? 'allumée' : 'éteinte';
      });
    },
  };
}
