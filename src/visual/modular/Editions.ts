import {
  Group,
  Vector3,
  Color,
  BufferGeometry,
  Float32BufferAttribute,
  DoubleSide,
  CylinderGeometry,
  Shape,
  Path,
  ExtrudeGeometry,
  LatheGeometry,
  Vector2,
} from 'three';
import {
  group,
  piece,
  joinDetails,
  metal,
  box,
  ball,
  ring,
  disk,
  gold,
  layout,
  ease,
  ink,
  glow,
  silver,
} from './ProjectForms';
import type { Live } from './magnotes/model';
import { MagnotesKnowledgeModel } from '../magnotesKnowledgeModel';
import { gameFrames } from './ProjectForms';
import { LO_SOLVE } from './ludora/rules';
const pi = Math.PI,
  tau = 2 * pi;
const colors = ['#e48b35', '#2663ac', '#c4476d'];
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
function weights(t: number, focus: readonly number[]) {
  const p = t / 5,
    i = Math.floor(p) % 3,
    k = ease(((p % 1) - 0.7) / 0.3);
  const free =
    1 -
    Math.min(
      1,
      focus.reduce((a, b) => a + b, 0)
    );
  return focus.map(
    (f, j) => f + free * (j === i ? 1 - k : j === (i + 1) % 3 ? k : 0)
  );
}
const pads = [
  '  xxx     xxx  ',
  ' xxxxxxxxxxxxx ',
  ' xxdxxxxxxxbxx ',
  ' xdddxxxxxbxbx ',
  'xxxdxxxxxxxbxxx',
  'xxxxxxxxxxxxxxx',
  'xxxxxx   xxxxxx',
  'xxxx       xxxx',
  'xxx         xxx',
  'xx           xx',
];
const leaf = [
  'xxxxxxxxxx  ',
  'xddddddddxx ',
  'xddddddddxxx',
  'xddddddddddx',
  'xdxxxxxxdddx',
  'xddddddddddx',
  'xdxxxxxxxxdx',
  'xddddddddddx',
  'xdxxxxxddddx',
  'xddddddddddx',
  'xdddddbbbbdx',
  'xxxxxxxxxxxx',
];
function pixels() {
  const root = new Group();
  const targets = Array.from(
    { length: 3 },
    () => [] as { p: Vector3; c: Color }[]
  );
  for (let y = -4; y <= 4; y++)
    for (let x = -4; x <= 4; x++) {
      const d = 21 - y * y - x * x;
      if (d >= 0)
        targets[0].push({
          p: v(x * 0.258, y * 0.258, Math.sqrt(d) * 0.24).applyAxisAngle(
            v(0, 0, 1),
            0.38
          ),
          c: new Color(y % 3 ? '#df853c' : '#ffce74'),
        });
    }
  for (const front of [...targets[0]])
    targets[0].push({
      p: front.p.clone().multiply(v(1, 1, -1)),
      c: new Color('#bc6542'),
    });
  for (let j = 0; j < 42; j++) {
    const a = (j * tau) / 42;
    targets[0].push({
      p: v(
        1.98 * Math.cos(a),
        0.51 * Math.sin(a),
        1.76 * Math.sin(a)
      ).applyAxisAngle(v(0, 0, 1), 0.38),
      c: new Color('#c7ddff'),
    });
  }
  for (const [id, rows] of [pads, leaf].entries())
    rows.forEach((s, y) =>
      [...s].forEach((ch, x) => {
        if (ch === ' ') return;
        const p = v(
          (x - (rows[0].length - 1) / 2) * 0.258,
          ((rows.length - 1) / 2 - y) * 0.258,
          ch === 'b' ? 0.44 : ch === 'd' && id === 0 ? 0.41 : 0.23
        );
        if (!id) p.z += 0.16 * Math.sin((pi * x) / 14);
        else p.z += 0.14 * Math.sin(x * 0.45);
        targets[id + 1].push({
          p,
          c: new Color(
            ch === 'x' ? colors[id + 1] : ch === 'd' ? '#96aecb' : '#ffb74f'
          ),
        });
      })
    );
  for (const id of [1, 2])
    for (const front of [...targets[id]])
      targets[id].push({
        p: front.p.clone().add(v(0, 0, -0.32)),
        c: new Color(id === 1 ? '#152b4b' : '#7b304b'),
      });
  const cubes = Array.from(
    { length: Math.max(...targets.map((a) => a.length)) },
    () => box(root, metal('#859acb', 0.39), 0.243, 0.243, 0.29, 0, 0, 0, 0.045)
  );
  const scratch = new Color();
  return {
    root,
    step(t: number, focus: readonly number[]) {
      const w = weights(t, focus);
      const scatter = 1 - Math.max(...w);
      cubes.forEach((c, j) => {
        c.position.setScalar(0);
        const mat = c.material as ReturnType<typeof metal>;
        mat.color.setScalar(0);
        let scale = 0;
        targets.forEach((a, i) => {
          const item = a[j];
          if (!item) return;
          c.position.addScaledVector(item.p, w[i]);
          mat.color.add(scratch.copy(item.c).multiplyScalar(w[i]));
          scale += w[i];
        });
        if (scale > 0.001) c.position.divideScalar(scale);
        const a = j * 2.39996;
        c.position.addScaledVector(
          v(Math.cos(a), Math.sin(a), Math.sin(4 * a)),
          scatter * 1.35
        );
        c.rotation.set(scatter * Math.sin(a) * pi, scatter * pi, 0);
        c.scale.setScalar(Math.max(0.001, scale * (1 - 1.26 * scatter)));
        c.visible = scale > 0.01;
      });
      root.rotation.set(
        0.16 * Math.sin(t * 0.4),
        Math.sin(t * 0.61) * 0.36,
        0.1 * w[2] - 0.07 * w[1]
      );
    },
  };
}
function strip(parent: Group, color: string, n = 64) {
  const geo = new BufferGeometry(),
    pos = new Float32BufferAttribute(new Float32Array((n + 1) * 6), 3);
  geo.setAttribute('position', pos);
  const faces: number[] = [];
  for (let j = 0; j < n * 2; j += 2)
    faces.push(j, j + 1, j + 2, j + 2, j + 1, j + 3);
  geo.setIndex(faces);
  const m = metal(color, 0.5);
  m.side = DoubleSide;
  piece(parent, geo, m).frustumCulled = false;
  return (sample: (u: number, side: number) => Vector3, tint?: Color) => {
    if (tint) m.color.copy(tint);
    for (let j = 0; j <= n; j++)
      for (let s = 0; s < 2; s++) {
        const p = sample(j / n, s - 0.5);
        pos.setXYZ(j * 2 + s, p.x, p.y, p.z);
      }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  };
}
function ribbons() {
  const root = new Group(),
    brass = gold(),
    night = ink(),
    ivory = glow('#fff2cd');
  const bands = Array.from({ length: 12 }, (_, i) => ({
    draw: strip(root, '#bbccdd', 80),
    edge: strip(root, '#efaa56', 80),
    tints: [
      i % 3 === 0 ? '#cc713d' : '#ebae65',
      i % 3 === 0 ? '#1a4884' : '#3182bc',
      i === 0 ? '#771832' : i === 11 ? '#ea8baa' : '#d6c2a9',
    ].map((x) => new Color(x)),
  }));
  const orbit = group(root),
    dice = group(root),
    bookmark = group(root);
  orbit.rotation.z = 0.47;
  for (const r of [1.73, 1.81, 1.97])
    ring(
      orbit,
      r === 1.81 ? brass : night,
      r,
      r === 1.81 ? 0.041 : 0.016
    ).rotation.x = 1.27;
  const moon = ball(orbit, ivory, 0.123);
  const side = 1.242;
  box(dice, night, 2.39, 2.4, 2.39, 0, 0, 0, 0.28);
  for (const [count, x, y] of [
    [5, 0, 0],
    [1, pi / 2, 0],
    [3, 0, -pi / 2],
    [2, 0, pi],
    [6, -pi / 2, 0],
    [4, 0, pi / 2],
  ]) {
    const face = group(dice);
    face.rotation.set(x, y, 0);
    for (const a of [-1, 0, 1])
      for (const b of [-1, 0, 1]) {
        if (
          (!a && !b && count % 2) ||
          (a && b && (count >= 4 || (count >= 2 && a === b))) ||
          (a && !b && count === 6)
        ) {
          disk(face, night, 0.213, 0.057, a * 0.614, b * 0.614, side);
          disk(face, ivory, 0.145, 0.066, a * 0.614, b * 0.614, side + 0.013);
          ring(face, brass, 0.166, 0.021, a * 0.614, b * 0.614, side + 0.038);
        }
      }
  }
  const ribbon = strip(bookmark, '#c42d48');
  ribbon((u, s) =>
    v(
      0.92 + s * 0.21,
      1.137 - 0.42 * ease((0.091 - u) * 11),
      1.78 - u * 3.1
    ).applyAxisAngle(v(1), 0.72)
  );
  for (let j = 0; j < 5; j++) {
    const line = strip(bookmark, j === 0 ? '#80283e' : '#f9c780', 28);
    line((u, s) => {
      const b = 0.16 + u * (j === 4 ? 0.42 : 0.68);
      return v(
        -b * 1.79,
        0.366 * Math.sin(b * 2.65) + 0.68 + 0.18 * b,
        -0.7 + j * 0.32 + s * (j === 0 ? 0.104 : 0.041)
      ).applyAxisAngle(v(1), 0.72);
    });
  }
  const tint = new Color(),
    tmp = new Color(),
    z = v(0, 0, 1),
    x = v(1);
  return {
    root,
    step(t: number, focus: readonly number[]) {
      const w = weights(t, focus);
      for (const [i, g] of [orbit, dice, bookmark].entries()) {
        const k = ease((w[i] - 0.7) / 0.3);
        g.visible = k > 0.005;
        g.scale.setScalar(Math.max(0.001, k));
      }
      const angle = t * 0.88;
      moon.position.set(
        1.81 * Math.cos(angle),
        1.81 * Math.sin(angle) * Math.cos(1.27),
        1.81 * Math.sin(angle) * Math.sin(1.27)
      );
      dice.rotation.set(0.43, 0.58 + 0.18 * Math.sin(t * 0.6), -0.13);
      root.rotation.y = 0.18 * Math.sin(t * 0.54);
      root.scale.setScalar(1 - 0.1 * w[2]);
      bands.forEach(({ draw, edge, tints }, i) => {
        tint.setScalar(0);
        w.forEach((f, j) => tint.add(tmp.copy(tints[j]).multiplyScalar(f)));
        function shape(u: number, s: number) {
          const a = u * tau,
            h = (i - 5.5 + s * 0.88) * 0.207,
            r = Math.sqrt(1.64 - h * h);
          const globe = v(r * Math.cos(a), h, r * Math.sin(a)).applyAxisAngle(
            z,
            0.47
          );
          const c = Math.cos(a),
            d = Math.sin(a),
            norm = 1.232 / Math.pow(c ** 10 + d ** 10, 0.1);
          const die = v(norm * c, h, norm * d).applyEuler(dice.rotation);
          const b = (u - 0.5) * 2;
          const book = v(
            b * 1.79,
            0.366 * Math.sin(Math.abs(b) * 2.65) +
              (i - 5.5) * 0.11 +
              0.18 * Math.abs(b) +
              0.055 * Math.sin(t + i * 0.4) * b,
            s * 2.7
          ).applyAxisAngle(x, 0.72);
          return globe
            .multiplyScalar(w[0])
            .addScaledVector(die, w[1])
            .addScaledVector(book, w[2]);
        }
        draw(shape, tint);
        edge((u, s) => shape(u, 0.527 + s * 0.049));
      });
    },
  };
}
export function indexArt(id: number) {
  return id === 1 ? pixels() : ribbons();
}
const source = new MagnotesKnowledgeModel().snapshot();
export function drumArt() {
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
    piece(g, new CylinderGeometry(r, r, h, 48), m, 0, y);
  spindle(root, 0.226, 3.74, 0, steel);
  // Le rotor triangulaire est pris entre deux paliers coaxiaux.
  for (const sign of [-1, 1]) {
    const cap = group(rotor, 0, sign * 1.52);
    cap.rotation.x = sign < 0 ? pi : 0;
    const profile = new Shape();
    profile.moveTo(-1.56, -1.12);
    profile.lineTo(1.56, -1.12);
    profile.quadraticCurveTo(2.15, -1.12, 1.87, -0.59);
    profile.lineTo(0.32, 2.1);
    profile.quadraticCurveTo(0, 2.57, -0.32, 2.1);
    profile.lineTo(-1.87, -0.59);
    profile.quadraticCurveTo(-2.15, -1.12, -1.56, -1.12);
    const bore = new Path();
    bore.absarc(0, 0, 0.275, 0, tau, true);
    profile.holes.push(bore);
    for (const [y, m, r] of [
      [0, dark, 1],
      [0.106, brass, 0.993],
      [0.165, steel, 0.967],
      [0.237, dark, 0.91],
    ] as const) {
      const layer = piece(
        cap,
        new ExtrudeGeometry(profile, {
          depth: y === 0 ? 0.092 : 0.043,
          bevelSegments: 3,
          bevelSize: 0.02,
          bevelThickness: 0.014,
        }),
        m,
        0,
        y
      );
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
function emblem(g: Group, i: number) {
  const light = glow('#fff2c4');
  if (i === 0) {
    ring(g, light, 0.17, 0.018).scale.y = 0.61;
    disk(g, light, 0.057, 0.024);
  }
  if (i === 1)
    for (const d of [-1, 1]) {
      const loop = ring(g, light, 0.09, 0.019, d * 0.077);
      loop.rotation.z = 0.63;
      loop.scale.y = 0.7;
    }
  if (i === 2)
    for (const x of [-0.09, 0.025])
      for (const d of [-1, 1])
        box(g, light, 0.143, 0.031, 0.028, x, d * 0.05).rotation.z = -d * 0.78;
}
export function knowledge(id: number) {
  const root = new Group(),
    brass = gold(),
    dark = ink(),
    steel = silver(),
    fans = id === 1;
  const shades = ['#c67a38', '#267ab8', '#c54776'],
    lights = ['#ffc478', '#76dbff', '#ff9fbf'];
  const lanes = group(root),
    timeline = group(root);
  const calendar = (x: number, r: number) => {
    const a = x * 1.49;
    return v(r * Math.sin(a), r * Math.cos(a) - 0.26, -0.33 * Math.cos(a));
  };
  for (let i = 0; i < 3; i++) {
    const track = fans
      ? group(lanes, (i - 1) * 1.44, 0, -0.55 - Math.abs(i - 1) * 0.38)
      : group(lanes, 0, (1 - i) * 1.27, 0);
    if (!fans) {
      track.rotation.z = pi / 2;
      piece(track, new CylinderGeometry(0.082, 0.082, 3.58, 32), steel);
      for (const side of [-1, 1]) {
        piece(
          track,
          new CylinderGeometry(0.247, 0.247, 0.097, 32),
          dark,
          0,
          1.73 * side
        );
        piece(
          track,
          new CylinderGeometry(0.186, 0.186, 0.087, 32),
          brass,
          0,
          1.816 * side
        );
      }
      for (let j = 0; j <= i; j++)
        piece(
          track,
          new CylinderGeometry(0.146, 0.146, 0.069, 32),
          brass,
          0,
          1.49 - j * 0.129
        );
      continue;
    }
    for (const sign of [-1, 1]) {
      const x = sign * 0.51;
      box(track, steel, 0.045, 2.77, 0.066, x, -0.1);
      box(track, brass, 0.086, 0.165, 0.099, x, 1.29);
    }
    box(track, dark, 1.24, 0.39, 0.2, 0, 1.39, 0, 0.082);
    for (let j = 0; j <= i; j++)
      disk(track, brass, 0.078, 0.032, (j - i * 0.5) * 0.242, 1.39, 0.109);
    box(track, brass, 1.16, 0.045, 0.08, 0, -1.49);
  }
  if (fans) box(timeline, dark, 3.8, 0.166, 0.14, 0, 0, -0.06, 0.08);
  else
    for (const r of [0.88, 1.04]) {
      const arc = strip(timeline, r < 1 ? '#e7ac61' : '#89a4c7');
      arc((u, s) => calendar((u - 0.5) * 3.14, r + s * 0.084));
    }
  for (let j = 0; j < 7; j++) {
    const x = (j - 3) * 0.499;
    const tick = group(timeline);
    tick.position.copy(fans ? v(x) : calendar(x, 0.96));
    disk(tick, steel, 0.119, 0.06, 0, 0, 0.02);
    disk(tick, dark, 0.082, 0.08, 0, 0, 0.03);
    if (fans)
      for (const d of [-1, 1])
        box(tick, brass, 0.016, 0.072, 0.036, d * 0.164, 0, 0.026);
  }
  const notes = source.notes.map((note, i) => {
    const g = group(root),
      tone = metal(shades[i], 0.33),
      light = glow(lights[i]),
      pin = box(root, brass, 0.04, 1, 0.04);
    g.name = note.id;
    const mark = group(root);
    disk(mark, light, 0.07, 0.035, 0, 0, 0.082);
    const front = group(g, 0, 0, fans ? 0.18 : 0.61);
    const badge = group(front);
    disk(badge, brass, 0.272, 0.072);
    disk(badge, dark, 0.23, 0.084);
    emblem(group(badge, 0, 0, 0.056), i);
    const flags = Array.from({ length: 3 }, (_, j) =>
      disk(badge, light, 0.024, 0.021, (j - 1) * 0.067, -0.168, 0.052)
    );
    const folds: Group[] = [];
    if (fans) {
      for (let j = 0; j < 11; j++) {
        const fold = group(g, 0, 0, -j * 0.047);
        folds.push(fold);
        const h = 1.2 - 0.22 * Math.abs((j - 5) / 5);
        box(
          fold,
          j % 2 ? tone : metal(lights[i], 0.4),
          0.256,
          h,
          0.042,
          0,
          h * 0.5,
          0,
          0.02
        );
        box(fold, brass, 0.257, 0.049, 0.045, 0, h - 0.025, 0.002);
        box(fold, dark, 0.016, h * 0.72, 0.012, -0.094, h * 0.59, 0.023);
        for (let l = 0; l <= i; l++)
          box(
            fold,
            light,
            0.127,
            0.018,
            0.009,
            0.02,
            h - 0.11 - l * 0.052,
            0.024
          );
      }
      disk(g, brass, 0.106, 0.76, 0, 0, -0.174);
    } else {
      const reel = group(g);
      folds.push(reel);
      piece(reel, new CylinderGeometry(0.448, 0.448, 0.93, 40), dark);
      for (let j = 0; j < 20; j++) {
        const part = group(reel);
        part.rotation.y = (j * pi) / 10;
        box(
          part,
          j % 4 ? tone : metal(lights[i], 0.51),
          0.143,
          0.788,
          0.096,
          0,
          0,
          0.458,
          0.028
        );
        box(part, j % 4 ? brass : light, 0.037, 0.432, 0.022, 0, 0, 0.509);
      }
      for (const d of [-1, 1]) {
        piece(
          reel,
          new CylinderGeometry(0.568, 0.568, 0.091, 48),
          brass,
          0,
          d * 0.447
        );
        piece(
          reel,
          new CylinderGeometry(0.497, 0.497, 0.062, 48),
          dark,
          0,
          d * 0.516
        );
        ring(reel, steel, 0.39, 0.026, 0, d * 0.549).rotation.x = pi / 2;
        piece(
          reel,
          new CylinderGeometry(0.21, 0.21, 0.076, 28),
          tone,
          0,
          d * 0.584
        );
      }
      box(g, dark, 0.196, 0.86, 0.13, 0, 0, 0.527);
    }
    return { g, folds, flags, pin, mark, badge };
  });
  const links = source.relations.map((rel, i) => {
    const a = notes[source.notes.findIndex((n) => n.id === rel.from)].g,
      b = notes[source.notes.findIndex((n) => n.id === rel.to)].g;
    const draw = strip(root, i ? '#f2a060' : '#afc9df', 36),
      spark = ball(root, glow('#fff6cd'), 0.068);
    return (t: number, amount: number) => {
      const direction = b.position.clone().sub(a.position);
      const normal = v(-direction.y, direction.x).normalize();
      const line = (u: number, s: number) => {
        const p = a.position.clone().lerp(b.position, u);
        const arch = Math.sin(pi * u);
        p.z -= arch * (0.69 + amount * 0.33);
        p.addScaledVector(
          normal,
          s * (fans ? 0.108 : 0.168) + arch * (i ? -0.5 : 0.5)
        );
        return p;
      };
      draw(line);
      spark.position.copy(line((t * 0.24 + 0.5) % 1, 0));
    };
  });
  return {
    root,
    step(t: number, proj: number, live?: Live, from?: Live, k = 1, spread = 0) {
      const a = Math.floor(proj) % 3,
        b = (a + 1) % 3,
        u = ease(proj % 1);
      const blend = (id: number) =>
        Number(a === id) * (1 - u) + Number(b === id) * u;
      const free = blend(0),
        sort = blend(1),
        date = blend(2);
      for (const [g, w] of [
        [lanes, sort],
        [timeline, date],
      ] as const) {
        g.visible = w > 0.025;
        g.scale.setScalar(Math.max(0.001, ease(w)));
      }
      const positions = (view: number, l?: Live) => {
        const all = layout(view, l);
        return all.map((pt, i) => {
          if (fans) {
            if (view === 2 && all.some((n) => n.y > 1)) {
              if (pt.y > 1) return v(pt.x, 1.48, pt.z - 0.54);
              if (pt.y > 0) return v(pt.x, 0.55, pt.z + 0.24);
            }
            return pt;
          }
          if (view === 0)
            return v(pt.x, pt.y, pt.z + 0.39 * (i === 1 ? 1 : -1));
          if (view === 1)
            return v((-pt.y - 0.26) * 0.96, (-pt.x * 1.27) / 1.44, 0);
          const peers = all.filter((n) => n.x === pt.x);
          const center = calendar(pt.x, 1.55);
          center.z += (peers.indexOf(pt) - (peers.length - 1) / 2) * 1.13;
          return center;
        });
      };
      const at = (l?: Live) => {
        const x = positions(a, l),
          y = positions(b, l);
        return x.map((p, i) => p.lerp(y[i], u));
      };
      const p = at(from),
        q = at(live);
      notes.forEach(({ g, folds, flags, pin, mark, badge }, i) => {
        const status = live?.notes[i]?.status ?? i;
        g.position.copy(p[i]).lerp(q[i], ease(k));
        g.position.z += Math.sin(pi * u) * (i - 1) * 0.69;
        const open = fans ? 0.25 * free + 0.18 * date : 0;
        g.position.y -= open;
        g.position.x *= 1 + 0.044 * free;
        g.rotation.set(
          fans ? 0.08 : 0.31 * free,
          0.12 * Math.sin(t + i) * free,
          fans
            ? (1 - i) * 0.57 * free
            : (i - 1) * 0.74 * free +
                (sort * pi) / 2 -
                date *
                  ((live?.notes[i]?.day ?? source.notes[i].day) - 4) *
                  0.499 *
                  1.49
        );
        badge.rotation.z = -g.rotation.z;
        const size =
          (fans ? 0.83 : 1) - 0.19 * date - (fans ? 0.04 : 0.15) * sort;
        g.scale.setScalar(size);
        flags.forEach((f, j) => (f.visible = j <= status));
        folds.forEach((fold, j) => {
          if (fans) {
            fold.rotation.z =
              (j - 5) *
              (0.276 * free +
                0.124 * sort +
                0.245 * date +
                0.01 * Math.sin(t + i));
            fold.position.x = (j - 5) * 0.025 * sort;
          } else fold.rotation.y = t * 0.27 + status * 0.73 + proj * 0.75;
        });
        mark.visible = pin.visible = date > 0.9;
        const dx = ((live?.notes[i]?.day ?? source.notes[i].day) - 4) * 0.499;
        mark.position.copy(fans ? v(g.position.x) : calendar(dx, 0.96));
        const delta = g.position.clone().sub(mark.position);
        pin.position.copy(g.position).lerp(mark.position, 0.5);
        pin.scale.y = delta.length();
        pin.quaternion.setFromUnitVectors(v(0, 1), delta.normalize());
      });
      links.forEach((update) => update(t, spread));
    },
  };
}
