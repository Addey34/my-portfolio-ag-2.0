import {
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Shape,
  ExtrudeGeometry,
  TorusGeometry,
  RingGeometry,
  Vector2,
  BufferGeometry,
  Float32BufferAttribute,
  DoubleSide,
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
// Une section fermée suit les deux bords du ruban. Le filet sombre et la
// nervure sont usinés dans le profil, y compris dans les courbes du G.
type Rail = [number, number, number, number, number];
function ribbon(
  group: Group,
  rails: Rail[],
  face: Finish,
  edge: Finish,
  core: Finish,
  inlay: Finish
) {
  const profile: [number, number, Finish][] = [
    [0, -0.16, core],
    [0, -0.117, inlay],
    [0, -0.1, core],
    [0, -0.042, edge],
    [0.046, 0, face],
    [0.28, 0.034, edge],
    [0.31, 0.033, core],
    [0.34, 0.011, inlay],
    [0.392, 0.011, core],
    [0.42, 0.033, face],
    [0.91, 0, edge],
    [1, -0.027, core],
    [1, -0.1, inlay],
    [1, -0.117, core],
    [1, -0.16, core],
  ];
  const batches = new Map<Finish, number[]>();
  function emit(m: Finish, ...v: number[][]) {
    const buf = batches.get(m) ?? [];
    batches.set(m, buf);
    for (const point of v) buf.push(...point);
  }
  const rings = rails.map(([ax, ay, bx, by, z]) =>
    profile.map(([u, h]) => [ax + (bx - ax) * u, ay + (by - ay) * u, z + h])
  );
  for (let j = 0; j < profile.length; j++) {
    const k = (j + 1) % profile.length;
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1],
        b = rings[i];
      emit(profile[j][2], a[j], a[k], b[j], b[j], a[k], b[k]);
    }
    for (const cap of [rings[0], rings[rings.length - 1]]) {
      const mid = cap[0].map(
        (x, i) => (x + cap[14][i]) * 0.5 + (i === 2 ? 0.072 : 0)
      );
      emit(edge, mid, cap[j], cap[k]);
    }
  }
  for (const [m, buf] of batches) {
    const geo = new BufferGeometry();
    geo.setAttribute('position', new Float32BufferAttribute(buf, 3));
    geo.computeVertexNormals();
    m.side = DoubleSide;
    part(group, geo, m);
  }
}

export function signature() {
  const root = new Group(),
    arch = new Group(),
    bow = new Group(),
    key = new Group();
  root.add(arch, bow, key);
  const { silver, ink, gold, hot } = palette(),
    pale = alloy(0xffda96, 0x331600),
    steel = alloy(0x758fad);
  const spine: Rail[] = [
    [-1, -0.55, -0.75, -0.55, 0.14],
    [-0.954, -0.45, -0.708, -0.45, 0.16],
  ];
  // Intrados et extrados concentriques au sommet de la voûte.
  for (let i = 0; i <= 36; i++) {
    const a = 2.72 - (2.3 * i) / 36;
    const x = Math.cos(a),
      y = Math.sin(a);
    spine.push([
      -0.363 + 0.245 * x,
      0.34 + 0.245 * y,
      -0.363 + 0.034 * x,
      0.34 + 0.034 * y,
      0.232 + 0.029 * x,
    ]);
  }
  spine.push(
    [0.239, -0.46, -0.006, -0.46, 0.11],
    [0.28, -0.55, 0.033, -0.55, 0.095]
  );
  ribbon(arch, spine, silver, steel, ink, gold);
  const ring: Rail[] = [];
  for (let i = 0; i <= 144; i++) {
    const u = i / 144,
      a = 0.699 + (tau - 0.699) * u;
    const x = Math.cos(a),
      y = Math.sin(a),
      r = 0.366 - 0.032 * Math.sin(Math.PI * u);
    ring.push([
      0.401 + 0.563 * x,
      0.563 * y,
      0.401 + r * Math.cos(a - 0.49 * u),
      r * Math.sin(a - 0.49 * u),
      -0.125 + 0.054 * x,
    ]);
  }
  // Terminaison radiale à mi-hauteur, retour en biseau vers le centre.
  ring[144] = [0.964, 0, 0.739, -0.173, -0.071];
  ring.push([0.428, 0, 0.331, -0.173, 0.006]);
  ribbon(bow, ring, gold, pale, ink, hot);
  ribbon(
    key,
    [
      [-0.651, -0.239, -0.567, -0.075, 0.26],
      [-0.425, -0.239, -0.425, -0.075, 0.302],
      [0.087, -0.239, 0.016, -0.075, 0.27],
    ],
    gold,
    pale,
    ink,
    hot
  );
  let start: number | undefined;
  return {
    root,
    step(t: number) {
      if (t && start === undefined) start = t;
      const u = t ? Math.min(1, (t - (start ?? 0)) / 1.55) : 1;
      const open =
        (1 - u) ** 3 + 0.68 * Math.pow((1 - Math.cos(t * 0.74)) / 2, 6);
      bow.rotation.z = -0.31 * open;
      bow.position.set(
        0.401 * (1 - Math.cos(bow.rotation.z)) + 0.045 * open,
        -0.401 * Math.sin(bow.rotation.z),
        -0.15 * open
      );
      arch.rotation.y = -0.12 * open;
      key.position.set(-0.048 * open, 0, 0.14 * open);
    },
  };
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
  const titanium = alloy(0x637b95, 0x101e32, 0.65);
  const porcelain = alloy(0xd2e9fc, 0x42546c, 0.35);
  const copper = alloy(0xc27739, 0x301403, 0.64);
  // La carrure reste ouverte. Deux lèvres polies protègent le chemin des secondes.
  bezel(0.943, 0.175, -0.192, ink, 0.194);
  bezel(0.963, 0.046, -0.194, titanium, 0.037);
  bezel(0.951, 0.024, -0.131, copper, 0.03);
  bezel(0.974, 0.176, -0.081, titanium, 0.107);
  bezel(0.993, 0.027, 0.014, silver, 0.06);
  bezel(0.964, 0.177, 0.024, night, 0.029);
  bezel(0.805, 0.029, 0.052, titanium, 0.048);
  bezel(0.776, 0.01, 0.056, gold, 0.016);
  bezel(0.934, 0.009, 0.054, titanium, 0.014);
  const sweep = new Group();
  root.add(sweep);
  const graduated = new RingGeometry(0.942, 0.961, 720, 1, Math.PI / 2, tau);
  const arc = part(sweep, graduated, hot, 0, 0, 0.063);
  arc.scale.x = -1;
  // 12 subdivisions par seconde. Le dernier point suit la fraction exacte.
  const positions = graduated.attributes.position;
  const rest = new Float32Array(positions.array);
  let previous = -1;
  // Trois profils usinés, chacun répété autour du cadran. Le cran actif garde son émail propre.
  const marks = [1, 5, 15].map((step) => {
    const major = step !== 1,
      quarter = step === 15;
    const l = quarter ? 0.112 : major ? 0.096 : 0.062;
    const w = quarter ? 0.024 : major ? 0.018 : 0.009;
    const tick = blade(
      root,
      major ? porcelain : titanium,
      [
        [-w, l / 2],
        [w, l / 2],
        [w * 0.73, -l * 0.32],
        [0, -l / 2],
        [-w * 0.73, -l * 0.32],
      ],
      0.058,
      major ? 0.036 : 0.021,
      0.003
    );
    const positions = new Map<number, Matrix4>();
    for (let i = 0; i < 60; i++) {
      if ((i % 15 === 0 ? 15 : i % 5 === 0 ? 5 : 1) !== step) continue;
      const a = (tau * i) / 60;
      positions.set(
        i,
        new Matrix4()
          .makeRotationZ(-a)
          .setPosition(
            (0.923 - l / 2) * Math.sin(a),
            (0.923 - l / 2) * Math.cos(a),
            0.058
          )
      );
    }
    const fixed = new InstancedMesh(
      tick.geometry,
      tick.material,
      positions.size
    );
    root.add(fixed);
    tick.material = ice;
    tick.matrixAutoUpdate = false;
    return (whole: number) => {
      const current = positions.get(whole);
      tick.visible = !!current;
      if (current) {
        tick.matrix.copy(current);
        tick.matrixWorldNeedsUpdate = true;
      }
      fixed.count = 0;
      for (const [second, matrix] of positions)
        if (second !== whole) fixed.setMatrixAt(fixed.count++, matrix);
      fixed.instanceMatrix.needsUpdate = true;
      fixed.computeBoundingSphere();
    };
  });
  // L'index encadre le cran actif sans recouvrir son axe.
  const rotor = new Group();
  root.add(rotor);
  for (const s of [-1, 1])
    blade(
      rotor,
      hot,
      [
        [s * 0.004, 0.804],
        [s * 0.041, 0.851],
        [s * 0.051, 0.924],
        [s * 0.032, 0.924],
        [s * 0.024, 0.86],
      ],
      0.105,
      0.019,
      0.002
    );
  blade(
    rotor,
    hot,
    [
      [-0.046, 1.015],
      [0.046, 1.015],
      [0, 0.938],
    ],
    0.087,
    0.026,
    0.003
  );
  // Trois guichets taillés dans un pont commun, sans empiéter sur les index.
  function windowAt(
    x: number,
    y: number,
    w: number,
    h: number,
    z: number,
    m: Finish
  ) {
    const l = x - w / 2,
      r = x + w / 2,
      b = y - h / 2,
      t = y + h / 2,
      c = 0.058;
    const rim = [
      [l + c, b],
      [r - c, b],
      [r, b + c],
      [r, t - c],
      [r - c, t],
      [l + c, t],
      [l, t - c],
      [l, b + c],
    ];
    blade(root, m, rim, z - 0.088, 0.084, 0.008);
    blade(
      root,
      night,
      rim.map(([u, v]) => [
        x + (u - x) * (1 - 0.038 / w),
        y + (v - y) * (1 - 0.038 / h),
      ]),
      z,
      0.016,
      0.005
    );
  }
  blade(
    root,
    ink,
    [
      [-0.816, 0.138],
      [-0.702, 0.304],
      [0.702, 0.304],
      [0.816, 0.138],
      [0.816, -0.102],
      [0.676, -0.229],
      [-0.676, -0.229],
      [-0.816, -0.102],
    ],
    -0.115,
    0.142
  );
  for (const s of [-1, 1]) {
    windowAt(s * 0.37, 0.044, 0.668, 0.522, 0.098, titanium);
    blade(
      root,
      titanium,
      [
        [s * 0.612, -0.187],
        [s * 0.453, -0.183],
        [s * 0.255, -0.619],
        [s * 0.229, -0.765],
        [s * 0.335, -0.725],
      ],
      -0.098,
      0.096
    );
    blade(
      root,
      copper,
      [
        [s * 0.545, -0.217],
        [s * 0.503, -0.217],
        [s * 0.3, -0.699],
        [s * 0.323, -0.687],
      ],
      0.004,
      0.012,
      0.004
    );
  }
  windowAt(0, -0.415, 0.579, 0.396, 0.125, copper);
  // Progression du jour civil, de minuit à minuit.
  // Le disque suit une demi-révolution au-dessus du pont des heures.
  const day = new Group();
  root.add(day);

  day.position.set(0, 0.334, -0.036);
  part(day, new TorusGeometry(0.351, 0.026, 10, 84, Math.PI), titanium);
  part(day, new TorusGeometry(0.302, 0.009, 8, 84, Math.PI), gold);
  for (const x of [-0.33, 0.33]) box(day, silver, x, 0, 0, 0.103, 0.071, 0.084);
  const hand = new Group();
  day.add(hand);
  part(
    hand,
    new CylinderGeometry(0.043, 0.043, 0.033, 40),
    hot,
    0.327,
    0,
    0.058
  ).rotation.x = Math.PI / 2;
  part(hand, new TorusGeometry(0.051, 0.008, 10, 36), silver, 0.327, 0, 0.076);
  // Les 42 segments ne nécessitent que deux découpes.
  const segments = new Map<number, BufferGeometry>();
  const digits = Array.from({ length: 6 }, (_, i) => {
    const g = new Group();
    root.add(g);
    g.scale.setScalar(i < 4 ? 0.926 : 0.691);
    g.scale.x *= 0.934;
    g.position.set(
      [-0.522, -0.218, 0.218, 0.522, -0.118, 0.118][i],
      i < 4 ? 0.044 : -0.415,
      i < 4 ? 0.121 : 0.149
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
      const l = x ? 0.09 : 0.107;
      const w = 0.023;
      const geometry = segments.get(l);
      const mesh = geometry
        ? part(g, geometry, night)
        : blade(
            g,
            night,
            [
              [-l, 0],
              [-l + 0.021, w],
              [l - 0.021, w],
              [l, 0],
              [l - 0.021, -w],
              [-l + 0.021, -w],
            ],
            0,
            0.022,
            0.004
          );
      if (!geometry) segments.set(l, mesh.geometry);
      mesh.position.set(x, y, 0);
      if (x) mesh.rotation.z = Math.PI / 2;
      return mesh;
    });
  });
  for (const y of [-0.074, 0.074])
    part(
      root,
      new CylinderGeometry(0.023, 0.023, 0.052, 16),
      ice,
      0,
      y + 0.044,
      0.11
    ).rotation.x = Math.PI / 2;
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
      const elapsed = (animated ? seconds : whole) * 12;
      const end = Math.min(720, Math.ceil(elapsed));
      for (const row of [0, 1]) {
        const i = row * 721 + end;
        if (previous >= 0) {
          const j = row * 721 + previous;
          positions.setXY(j, rest[3 * j], rest[3 * j + 1]);
        }
        const a = (tau * elapsed) / 720,
          r = row ? 0.961 : 0.942;
        positions.setXY(i, -r * Math.sin(a), r * Math.cos(a));
      }
      previous = end;
      positions.needsUpdate = true;
      graduated.setDrawRange(0, end * 6);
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
        marks.forEach((update) => update(whole));
      }
      return value;
    },
  };
}

// Photopolymérisation par tranches. Les deux patins guident la même rampe arrière.
export function forge() {
  const root = new Group(),
    { silver, hot, ink, ice, gold } = palette();
  const bridge = new Group();
  bridge.name = 'Traverse Z';
  root.add(bridge);
  const graphite = alloy(0x101c2c, 0x030916, 0.36);
  const titanium = alloy(0x6786a9);
  const beam = ice.clone();
  beam.transparent = true;
  beam.opacity = 0.19;
  beam.depthWrite = false;
  // Deux montants en C, entraînement par vis entre deux paliers.
  for (const side of [-1, 1]) {
    const x = side * 0.872;
    box(root, ink, x, -0.9, -0.013, 0.228, 0.116, 1.116);
    box(root, titanium, x, -0.88, -0.397, 0.23, 0.132, 0.34);
    box(root, ink, x, 0, -0.489, 0.186, 1.77, 0.141);
    box(root, titanium, x + side * 0.089, 0, -0.386, 0.022, 1.74, 0.146);
    box(root, gold, x, 0.877, -0.391, 0.215, 0.103, 0.341);
    box(root, graphite, x, 0.837, -0.33, 0.142, 0.036, 0.142);
    part(
      root,
      new CylinderGeometry(0.027, 0.027, 1.65, 16),
      silver,
      x,
      0,
      -0.322
    );
    box(root, silver, x - side * 0.064, 0, -0.396, 0.032, 1.65, 0.056);
    box(root, graphite, x, -0.89, 0.45, 0.166, 0.116, 0.218);
    box(root, gold, x, -0.822, 0.45, 0.139, 0.017, 0.134);
    // Écrou et joues enserrent le guidage. Les projecteurs restent hors du volume utile.
    const carriage = new Shape([
      new Vector2(-0.074, -0.061),
      new Vector2(0.074, -0.061),
      new Vector2(0.074, 0.044),
      new Vector2(-0.074, 0.044),
    ]);
    const bore = new Shape();
    bore.absarc(0, 0, 0.029, 0, tau, true);
    carriage.holes.push(bore);
    const nut = part(
      bridge,
      new ExtrudeGeometry(carriage, {
        depth: 0.15,
        bevelEnabled: false,
        curveSegments: 24,
      }),
      ink,
      x,
      -0.075,
      -0.322
    );
    nut.rotation.x = -Math.PI / 2;
    nut.name = 'Écrou Z';
    box(bridge, gold, x, 0, -0.219, 0.205, 0.151, 0.093);
    box(bridge, graphite, x, 0, -0.162, 0.154, 0.115, 0.033);
    box(bridge, titanium, x, 0, 0.117, 0.121, 0.102, 0.557);
    box(bridge, ink, x, 0.055, 0.118, 0.089, 0.014, 0.546);
    box(bridge, gold, x, 0, 0.422, 0.155, 0.145, 0.114);
    box(bridge, graphite, x, 0, 0.483, 0.121, 0.102, 0.02);
    box(bridge, ice, x, 0, 0.498, 0.063, 0.029, 0.012);
    box(bridge, ice, side * 0.804, 0, 0.043, 0.018, 0.032, 0.811);
    box(bridge, beam, side * 0.4, 0, 0.043, 0.796, 0.006, 0.815);
  }
  for (const sign of [-1, 1])
    box(bridge, titanium, sign * 0.787, 0, -0.294, 0.096, 0.124, 0.045);
  box(bridge, ink, 0, 0, -0.537, 1.54, 0.136, 0.11);
  for (const side of [-1, 1])
    box(bridge, titanium, side * 0.751, 0, -0.423, 0.052, 0.124, 0.29);
  box(bridge, ice, 0, 0, -0.475, 1.462, 0.018, 0.015);
  box(root, ink, 0, -0.867, 0.073, 1.58, 0.133, 0.854);
  box(root, titanium, 0, -0.771, 0.042, 1.438, 0.065, 0.887);
  box(root, graphite, 0, -0.729, 0.042, 1.414, 0.018, 0.861);
  box(root, gold, 0, -0.824, 0.502, 0.622, 0.022, 0.014);
  const bed = -0.72;
  // Seule la section réellement coupée reçoit le trait lumineux.
  const layers: {
    mesh: Mesh;
    base: number;
    h: number;
    scene: number;
    rest: Float32Array;
    cap: Mesh;
  }[] = [];
  function layer(
    scene: number,
    m: Finish,
    x: number,
    base: number,
    z: number,
    w: number,
    h: number,
    d: number
  ) {
    const mesh = box(root, m, x, base + h / 2, z, w, h, d);
    const cap = box(root, ice, x, base, z, w, 0.008, d);
    const rest = new Float32Array(mesh.geometry.attributes.position.array);
    layers.push({ mesh, base, h, scene, rest, cap });
  }
  // Interface sur pied, avec navigation, contenu et action.
  layer(0, ink, 0, -0.72, 0, 0.78, 0.08, 0.51);
  layer(0, silver, 0, -0.64, 0, 0.24, 0.31, 0.16);
  layer(0, titanium, 0, -0.33, -0.027, 1.38, 0.994, 0.157);
  layer(0, graphite, 0, -0.31, 0.063, 1.34, 0.953, 0.055);
  layer(0, gold, 0, -0.688, 0.247, 0.54, 0.018, 0.036);
  layer(0, ink, 0, -0.64, 0.081, 0.132, 0.31, 0.019);
  layer(0, silver, 0, 0.46, 0.107, 1.27, 0.103, 0.04);
  for (let i = 0; i < 3; i++)
    layer(
      0,
      i ? ink : gold,
      -0.54 + i * 0.085,
      0.481,
      0.141,
      0.058,
      0.058,
      0.03
    );
  layer(0, titanium, -0.362, -0.25, 0.126, 0.494, 0.637, 0.09);
  for (let i = 0; i < 5; i++) {
    layer(
      0,
      i === 3 ? hot : gold,
      -0.53 + i * 0.085,
      -0.178,
      0.188,
      0.058,
      [0.121, 0.265, 0.19, 0.408, 0.347][i],
      0.047
    );
  }
  for (let i = 0; i < 4; i++)
    layer(
      0,
      i ? silver : ice,
      0.25 - i * 0.024,
      0.29 - i * 0.1,
      0.12,
      0.622 - i * 0.048,
      0.045,
      0.072
    );
  layer(0, hot, 0.129, -0.208, 0.12, 0.38, 0.108, 0.073);
  // Trois étages reliés par une colonne de données.
  layer(1, gold, 0, -0.72, 0.04, 0.32, 1.26, 0.32);
  for (let i = 0; i < 3; i++) {
    const y = -0.72 + i * 0.5;
    layer(1, ink, 0, y, 0.04, 1.26, 0.154, 0.72);
    layer(1, ice, 0, y + 0.045, 0.411, 1.12, 0.032, 0.027);
    for (const x of [-0.413, 0.413])
      layer(1, i === 2 ? gold : silver, x, y + 0.154, 0.04, 0.314, 0.181, 0.43);
  }
  for (let i = 0; i < 3; i++) {
    const y = bed + i * 0.5;
    for (const side of [-1, 1]) {
      layer(
        1,
        silver,
        side * 0.57,
        y + 0.154,
        -0.245,
        0.071,
        i === 2 ? 0.18 : 0.346,
        0.083
      );
      layer(1, graphite, side * 0.413, y + 0.191, 0.26, 0.259, 0.095, 0.026);
      layer(1, ice, side * 0.413, y + 0.223, 0.28, 0.138, 0.021, 0.022);
    }
    layer(
      1,
      i === 0 ? gold : titanium,
      0,
      y + 0.016,
      0.041,
      1.274,
      0.019,
      0.737
    );
  }
  // Relief stratifié. Les terrasses s'emboîtent sur trois crêtes de hauteurs différentes.
  for (let n = 0; n < 18; n++) {
    const u = n / 17,
      y = bed + n * 0.078;
    const x = 0.108 * Math.sin(u * 5.2) - 0.024;
    const w = 0.704 - 0.472 * u;
    const d = 0.725 - 0.55 * u;
    layer(
      2,
      n === 17 ? hot : n >= 14 ? gold : n % 4 === 0 ? titanium : ink,
      x,
      y,
      0.048,
      w,
      0.078,
      d
    );
    if (n % 3 === 0)
      layer(
        2,
        n >= 12 ? hot : ice,
        x,
        y + 0.015,
        0.048 + d / 2,
        w * 0.91,
        0.013,
        0.028
      );
    if (n < 9)
      layer(
        2,
        n === 8 ? gold : titanium,
        -0.507 - 0.012 * n,
        y,
        0.13,
        0.242 - 0.016 * n,
        0.078,
        0.469 - 0.038 * n
      );
    if (n < 6)
      layer(
        2,
        n === 5 ? ice : titanium,
        0.515 + 0.01 * n,
        y,
        0.226,
        0.261 - 0.023 * n,
        0.078,
        0.34 - 0.036 * n
      );
  }
  // Deux montants, trois tiroirs de stockage et tête de distribution.
  for (const side of [-1, 1]) {
    layer(3, silver, side * 0.541, bed, 0.04, 0.096, 1.399, 0.694);
    layer(3, ink, side * 0.54, bed, 0.393, 0.056, 1.399, 0.021);
  }
  for (let i = 0; i < 4; i++) {
    const y = bed + i * 0.348;
    layer(3, graphite, 0, y, 0.04, 0.998, 0.33, 0.655);
    layer(3, titanium, 0, y + 0.016, 0.371, 0.977, 0.022, 0.028);
    if (i === 3) {
      for (let j = 0; j < 6; j++) {
        layer(
          3,
          ink,
          -0.372 + j * 0.148,
          y + 0.093,
          0.391,
          0.125,
          0.138,
          0.062
        );
        layer(
          3,
          j === 0 ? hot : ice,
          -0.372 + j * 0.148,
          y + 0.132,
          0.426,
          0.076,
          0.044,
          0.019
        );
      }
    } else {
      for (let j = 0; j < 3; j++) {
        const x = -0.325 + j * 0.325;
        layer(
          3,
          j === i ? gold : titanium,
          x,
          y + 0.069,
          0.387,
          0.289,
          0.204,
          0.059
        );
        layer(3, graphite, x, y + 0.116, 0.418, 0.208, 0.112, 0.032);
        layer(3, j === i ? hot : ice, x, y + 0.158, 0.435, 0.124, 0.026, 0.015);
      }
    }
  }
  return {
    root,
    step(scene: number, p: number) {
      const u = Math.min(1, Math.max(0, p));
      const y = bed + 1.454 * (u - (0.21 * Math.sin(tau * u)) / tau);
      bridge.position.y = y;
      beam.opacity = u > 0 && u < 1 ? 0.18 : 0;
      for (const { mesh, base, h, scene: id, rest, cap } of layers) {
        mesh.visible = scene === id && y > base;
        cap.visible = mesh.visible && y < base + h;
        if (!mesh.visible) continue;
        const pos = mesh.geometry.attributes.position;
        const cut = Math.min(h, y - base) - h / 2;
        if (mesh.userData.cut !== cut) {
          mesh.userData.cut = cut;
          for (let n = 0; n < pos.count; n++)
            pos.setY(n, Math.min(rest[3 * n + 1], cut));
          pos.needsUpdate = true;
        }
        if (cap.visible) cap.position.y = y;
      }
    },
  };
}
