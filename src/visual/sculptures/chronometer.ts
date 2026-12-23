import {
  BufferGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  RingGeometry,
  TorusGeometry,
} from 'three';
import { turnedRing } from './geometry';
import { alloy, blade, box, palette, part, tau, type Finish } from './alloy';

/** Horloge à l'heure locale : six chiffres, piste des secondes, course du jour. */
export function chronometer() {
  const root = new Group(),
    { ice, gold, hot, ink, silver } = palette();
  const night = alloy(0x050c18, 0, 0.14);
  night.roughness = 0.74;
  // Carrure tournée sur plusieurs épaulements, vide au centre.
  function bezel(r: number, w: number, z: number, m: Finish, depth = w) {
    return part(root, turnedRing(r, r - w, depth, 0.004), m, 0, 0, z);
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
      const hours = now.getHours();
      const minutes = now.getMinutes();
      const seconds = now.getSeconds() + now.getMilliseconds() / 1000;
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
