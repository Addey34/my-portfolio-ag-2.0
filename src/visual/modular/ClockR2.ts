// Référence pour le comparateur local uniquement.
import {
  Group,
  Mesh,
  MeshStandardMaterial,
  Shape,
  ExtrudeGeometry,
  TorusGeometry,
  Vector2,
  BufferGeometry,
  CylinderGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { readClock } from './clockLayout';

const tau = 2 * Math.PI;
function alloy(color: number, emissive = 0, metalness = 0.6) {
  return new MeshStandardMaterial({
    color,
    emissive,
    metalness,
    roughness: 0.29,
  });
}
function palette() {
  return {
    ink: alloy(0x233145),
    silver: alloy(0xb7cddd),
    gold: alloy(0xf49b45, 0x542000),
    hot: alloy(0xffbb61, 0xff790e, 0.25),
    ice: alloy(0xbcecff, 0x73caff, 0.22),
  };
}
type Finish = ReturnType<typeof alloy>;
function part(g: Group, geo: BufferGeometry, m: Finish, x = 0, y = 0, z = 0) {
  const o = new Mesh(geo, m);
  o.position.set(x, y, z);
  g.add(o);
  return o;
}
function box(
  g: Group,
  m: Finish,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number
) {
  return part(
    g,
    new RoundedBoxGeometry(w, h, d, 2, Math.min(0.018, w / 4, h / 4, d / 4)),
    m,
    x,
    y,
    z
  );
}
function blade(
  g: Group,
  m: Finish,
  points: number[][],
  z: number,
  d: number,
  b = 0.009
) {
  const path = new Shape(points.map(([x, y]) => new Vector2(x, y)));
  return part(
    g,
    new ExtrudeGeometry(path, {
      depth: d,
      bevelSegments: 3,
      bevelSize: b,
      bevelThickness: b,
    }),
    m,
    0,
    0,
    z
  );
}
export function chronometer() {
  const root = new Group(),
    { ice, gold, hot, ink, silver } = palette();
  const night = alloy(0x050c18, 0, 0.14);
  night.roughness = 0.74;
  // Carrure tournée sur plusieurs épaulements, vide au centre.
  function bezel(r: number, w: number, z: number, m: Finish, depth = w) {
    const path = new Shape();
    path.absarc(0, 0, r, 0, tau, false);
    const hole = new Shape();
    hole.absarc(0, 0, r - w, 0, tau, true);
    path.holes.push(hole);
    return part(
      root,
      new ExtrudeGeometry(path, {
        depth,
        bevelSize: 0.004,
        bevelThickness: 0.004,
        bevelSegments: 2,
        curveSegments: 84,
      }),
      m,
      0,
      0,
      z
    );
  }
  bezel(0.985, 0.178, -0.162, ink, 0.19);
  bezel(0.977, 0.164, 0.035, night, 0.029);
  bezel(0.996, 0.031, 0.035, silver, 0.06);
  bezel(0.809, 0.022, 0.031, gold, 0.04);
  bezel(0.996, 0.021, -0.131, gold, 0.026);
  bezel(0.978, 0.025, -0.18, silver, 0.029);
  const track = part(
    root,
    new TorusGeometry(0.946, 0.009, 8, 180),
    ink,
    0,
    0,
    0.081
  );
  const sweep = new Group();
  root.add(sweep);
  const trace = part(
    sweep,
    new TorusGeometry(0.946, 0.009, 8, 12, tau / 60),
    hot,
    0,
    0,
    0.082
  );
  trace.rotation.z = Math.PI / 2;
  track.position.z = 0.072;
  const future = alloy(0x5b7792, 0x101a24, 0.34);
  const marks = Array.from({ length: 60 }, (_, i) => {
    const a = (tau * i) / 60,
      major = i % 5 === 0,
      r = major ? 0.867 : 0.887;
    const o = box(
      root,
      major ? silver : ink,
      r * Math.sin(a),
      r * Math.cos(a),
      0.087,
      major ? 0.041 : 0.025,
      major ? 0.119 : 0.076,
      0.045
    );
    o.rotation.z = -a;
    return o;
  });
  const rotor = new Group();
  root.add(rotor);
  // L'index saute au changement du chiffre. Le filet parcourt la fraction restante.
  blade(
    rotor,
    hot,
    [
      [-0.042, 1.012],
      [0.042, 1.012],
      [0.032, 0.924],
      [0, 0.806],
      [-0.032, 0.924],
    ],
    0.116,
    0.028,
    0.004
  );
  box(rotor, ice, 0, 0.958, 0.151, 0.025, 0.04, 0.008);
  box(root, ink, 0, 0.041, -0.047, 1.73, 0.588, 0.14);
  box(root, night, 0, 0.041, 0.039, 1.485, 0.525, 0.054);
  for (const sign of [-1, 1]) {
    box(root, silver, sign * 0.391, 0.317, 0.046, 0.74, 0.022, 0.074);
    box(root, gold, sign * 0.52, -0.225, 0.046, 0.416, 0.024, 0.072);
    blade(
      root,
      ink,
      [
        [sign * 0.308, -0.17],
        [sign * 0.459, -0.17],
        [sign * 0.276, -0.761],
        [sign * 0.166, -0.805],
      ],
      -0.111,
      0.123
    );
    box(
      root,
      gold,
      sign * 0.26,
      -0.651,
      0.019,
      0.045,
      0.216,
      0.038
    ).rotation.z = -sign * 0.31;
  }
  box(root, gold, 0, -0.409, 0.018, 0.642, 0.397, 0.093);
  box(root, night, 0, -0.409, 0.082, 0.603, 0.365, 0.072);
  // Progression du jour civil, de minuit à minuit.
  // Le disque suit une demi-révolution au-dessus du pont des heures.
  const day = new Group();
  root.add(day);
  day.position.set(0, 0.325, -0.045);
  part(day, new TorusGeometry(0.333, 0.018, 8, 72, Math.PI), ink);
  part(day, new TorusGeometry(0.294, 0.008, 8, 72, Math.PI), gold);
  for (const x of [-0.333, 0.333])
    box(day, silver, x, 0.011, 0, 0.052, 0.079, 0.054);
  const hand = new Group();
  day.add(hand);
  part(
    hand,
    new CylinderGeometry(0.051, 0.051, 0.035, 32),
    hot,
    0.313,
    0,
    0.029
  ).rotation.x = Math.PI / 2;
  part(hand, new TorusGeometry(0.054, 0.009, 8, 32), silver, 0.313, 0, 0.048);
  const digits = Array.from({ length: 6 }, (_, i) => {
    const g = new Group();
    root.add(g);
    g.scale.setScalar(i < 4 ? 0.935 : 0.71);
    g.position.set(
      [-0.526, -0.222, 0.222, 0.526, -0.123, 0.123][i],
      i < 4 ? 0.043 : -0.408,
      i < 4 ? 0.098 : 0.158
    );
    return [
      [0, 0.202],
      [0.12, 0.101],
      [0.12, -0.101],
      [0, -0.202],
      [-0.12, -0.101],
      [-0.12, 0.101],
      [0, 0],
    ].map(([x, y]) => {
      const l = x ? 0.082 : 0.101;
      const mesh = blade(
        g,
        ink,
        [
          [-l, 0],
          [-l + 0.021, 0.021],
          [l - 0.021, 0.021],
          [l, 0],
          [l - 0.021, -0.021],
          [-l + 0.021, -0.021],
        ],
        0,
        0.029,
        0.003
      );
      mesh.position.set(x, y, 0);
      if (x) mesh.rotation.z = Math.PI / 2;
      return mesh;
    });
  });
  for (const y of [-0.087, 0.087])
    box(root, ice, 0, y + 0.043, 0.112, 0.056, 0.056, 0.061);
  let last = '';
  return {
    root,
    step(now: Date, animated: boolean) {
      const { hours, minutes, seconds } = readClock(now, null);
      const value = [hours, minutes, Math.floor(seconds)]
        .map((n) => String(n).padStart(2, '0'))
        .join('');
      const whole = Math.floor(seconds);
      hand.rotation.z =
        Math.PI * (1 - (hours * 3600 + minutes * 60 + whole) / 86400);
      rotor.rotation.z = (-tau * whole) / 60;
      sweep.rotation.z = rotor.rotation.z;
      const frac = animated ? seconds - whole : 0;
      trace.visible = frac > 0;
      trace.rotation.z = Math.PI / 2 - (frac * tau) / 60;
      // La géométrie du tore est indexée par rangée de section.
      const pos = trace.geometry.attributes.position;
      for (let j = 0; j <= 8; j++)
        for (let i = 0; i <= 12; i++) {
          const a = (tau * i * frac) / 720,
            r = 0.946 + 0.009 * Math.cos((j * tau) / 8);
          pos.setXYZ(
            j * 13 + i,
            r * Math.cos(a),
            r * Math.sin(a),
            0.009 * Math.sin((j * tau) / 8)
          );
        }
      pos.needsUpdate = true;
      if (value !== last) {
        last = value;
        digits.forEach((list, i) =>
          list.forEach((o, j) => {
            o.material =
              [63, 6, 91, 79, 102, 109, 125, 7, 127, 111][+value[i]] & (1 << j)
                ? i < 4
                  ? ice
                  : hot
                : night;
          })
        );
        marks.forEach((o, i) => {
          o.material =
            i === Math.floor(seconds)
              ? hot
              : i < Math.floor(seconds)
                ? gold
                : i % 5 === 0
                  ? silver
                  : future;
        });
      }
      return value;
    },
  };
}
