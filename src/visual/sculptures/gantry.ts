import {
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  Shape,
  Vector2,
} from 'three';
import { alloy, box, palette, part, tau, type Finish } from './alloy';

// Photopolymérisation par tranches. Les deux patins guident la même rampe arrière.
export function gantry() {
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
