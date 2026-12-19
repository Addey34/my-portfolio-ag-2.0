import {
  Group,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  CanvasTexture,
  SRGBColorSpace,
  PlaneGeometry,
  CylinderGeometry,
  TubeGeometry,
  CubicBezierCurve3,
  Vector3,
  SphereGeometry,
  OctahedronGeometry,
  EdgesGeometry,
  LineSegments,
  LineBasicMaterial,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { STACK_FAMILIES } from './stackLayout';
import { PRODUCT_IDS, PRODUCT_TECHS } from './concepts/productTech';

const palette = [0xff7139, 0x57ccff, 0xa29cff, 0xe9c263];
const labels = ['Interface', '3D / XR', 'Data', 'CI / CD'];
const metal = (color: number, m = 0.5) =>
  new MeshStandardMaterial({ color, metalness: m, roughness: 0.36 });
type Finish = MeshStandardMaterial | MeshBasicMaterial;
function block(
  parent: Group,
  mat: Finish,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0.024
) {
  const o = new Mesh(
    new RoundedBoxGeometry(w, h, d, 1, Math.min(w / 2, h / 2, d / 2, r)),
    mat
  );
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
}
function legend(
  g: Group,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number
) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.font = 'bold 92px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#f0f6ff';
  ctx.fillText(text, 256, 66, 496);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  const o = new Mesh(
    new PlaneGeometry(w, h),
    new MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })
  );
  o.position.set(x, y, z);
  g.add(o);
}
export function architecture(mode: 0 | 1) {
  const root = new Group(),
    steel = metal(0x8997a9, 0.76),
    ink = metal(0x131b29),
    porcelain = metal(0xe4e1d7, 0.28),
    rubber = metal(0x080f1c, 0.1);
  const lights: MeshBasicMaterial[] = [],
    paths: {
      curve: CubicBezierCurve3;
      dot: Mesh;
      product: number;
      family: number;
      wire: MeshStandardMaterial;
      channel: number;
    }[] = [];
  const hubs: MeshBasicMaterial[] = [];
  const signal = new MeshBasicMaterial({ color: 0xfff6cf, toneMapped: false });
  const bead = new SphereGeometry(0.018, 12, 8);
  function icon(g: Group, i: number, paint: Finish) {
    if (i === 0) {
      block(g, steel, 0, 0, 0, 0.305, 0.236, 0.065);
      block(g, ink, 0, 0, 0.034, 0.276, 0.214, 0.016);
      block(g, paint, 0, 0.069, 0.046, 0.242, 0.032, 0.01);
      block(g, porcelain, -0.07, -0.023, 0.047, 0.085, 0.104, 0.012);
      for (let k = 0; k < 3; k++)
        block(
          g,
          steel,
          0.052,
          0.013 - k * 0.036,
          0.05,
          0.106 - k * 0.015,
          0.014,
          0.014
        );
    } else if (i === 1) {
      const gem = new Mesh(
        new OctahedronGeometry(0.155),
        metal(palette[i], 0.35)
      );
      gem.rotation.set(0.28, 0.44, 0.17);
      gem.add(
        new LineSegments(
          new EdgesGeometry(gem.geometry),
          new LineBasicMaterial({ color: 0xbcedff })
        )
      );
      g.add(gem);
    } else if (i === 2) {
      for (let k = -1; k <= 1; k++) {
        const drum = new Mesh(
          new CylinderGeometry(0.129, 0.129, 0.067, 40),
          steel
        );
        drum.position.y = k * 0.085;
        g.add(drum);
        if (k < 1) {
          const ring = new Mesh(
            new CylinderGeometry(0.115, 0.115, 0.019, 40),
            paint
          );
          ring.position.y = k * 0.085 + 0.042;
          g.add(ring);
        }
      }
    } else {
      for (const s of [-1, 1]) {
        const length = s < 0 ? 0.125 : 0.23;
        const bar = block(
          g,
          paint,
          s < 0 ? -0.078 : 0.029,
          s < 0 ? -0.026 : 0.013,
          0,
          length,
          0.052,
          0.07
        );
        bar.rotation.z = s * 0.8;
      }
    }
  }
  const nodes = STACK_FAMILIES.map((family, i) => {
    const g = new Group(),
      hue = new MeshBasicMaterial({ color: palette[i], toneMapped: false });
    hubs.push(hue);
    root.add(g);
    const loom = mode === 1;
    const w = loom ? 0.57 : 1.24;
    g.position.set(
      loom ? -0.566 : i % 2 ? -0.054 : 0.054,
      loom ? 0.66 - i * 0.44 : 0.69 - i * 0.46,
      loom ? Math.sin(i * 1.6) * 0.14 : (i - 1.5) * 0.088
    );
    if (!loom) {
      block(g, steel, 0, 0, -0.058, w, 0.378, 0.285, 0.054);
      block(g, rubber, 0, 0, 0.077, w + 0.004, 0.354, 0.135, 0.04);
      block(g, metal(0x263244), 0.174, 0, 0.142, 0.871, 0.308, 0.038);
      block(g, metal(0x384554), -0.443, 0, 0.122, 0.346, 0.37, 0.122, 0.044);
      const badge = new Group();
      badge.position.set(-0.443, 0.03, 0.212);
      badge.scale.setScalar(0.81);
      g.add(badge);
      icon(badge, i, hue);
      block(g, ink, -0.443, -0.119, 0.187, 0.308, 0.074, 0.016, 0.009);
      legend(g, labels[i], -0.443, -0.118, 0.198, 0.257, 0.069);
      for (const [j, name] of family.techs.entries()) {
        const x = -0.106 + (j % 3) * 0.28,
          y = j < 3 ? 0.074 : -0.074;
        const short: Record<string, string> = {
          TypeScript: 'TS',
          'HTML / CSS': 'HTML',
          'Three.js': 'Three',
          'Canvas 2D': 'Canvas',
          'astronomy-engine': 'Astron.',
          'Node.js': 'Node',
          MongoDB: 'Mongo',
          PostgreSQL: 'PG',
          'GitHub Actions': 'Actions',
          Playwright: 'PW',
        };
        const lamp = new MeshBasicMaterial({
          color: palette[i],
          toneMapped: false,
        });
        lights.push(lamp);
        block(g, steel, x, y, 0.169, 0.252, 0.124, 0.021, 0.011);
        block(g, ink, x, y, 0.192, 0.245, 0.114, 0.044, 0.014).name = name;
        block(g, lamp, x, y - 0.048, 0.215, 0.178, 0.011, 0.006, 0.003);
        const tag = short[name] ?? name;
        legend(g, tag, x, y + 0.006, 0.217, 0.231, 0.083);
      }
      return g;
    }
    block(g, steel, 0, 0, -0.045, w + 0.012, 0.362, 0.312, 0.045);
    block(g, rubber, 0, 0, 0.05, w + 0.016, 0.37, 0.177, 0.04);
    block(g, ink, 0, 0, 0.12, w, 0.347, 0.13, 0.035);
    const badge = new Group();
    badge.position.set(-0.151, 0.014, 0.217);
    badge.scale.setScalar(0.69);
    g.add(badge);
    icon(badge, i, hue);
    legend(g, labels[i], 0.096, 0.064, 0.188, 0.296, 0.086);
    for (const [j, name] of family.techs.entries()) {
      const lamp = new MeshBasicMaterial({
        color: palette[i],
        toneMapped: false,
      });
      lights.push(lamp);
      const x = 0.095 + (j - 2.5) * 0.045;
      block(g, steel, x, -0.067, 0.191, 0.039, 0.058, 0.02, 0.006);
      const key = block(g, lamp, x, -0.067, 0.205, 0.026, 0.033, 0.011, 0.004);
      key.name = name;
    }
    block(g, hue, -w / 2 + 0.011, 0, 0.106, 0.022, 0.248, 0.17);
    return g;
  });
  function wire(
    start: Vector3,
    end: Vector3,
    i: number,
    p: number,
    bend: number,
    channel = -1
  ) {
    const a = start.clone(),
      b = end.clone();
    if (mode === 1) {
      a.x += 0.36;
      b.x -= 0.36;
      a.z += bend;
      b.z += bend;
    } else {
      a.x += bend;
      b.x += bend;
      a.z -= 0.16;
      b.z -= 0.16;
    }
    const curve = new CubicBezierCurve3(start, a, b, end);
    const mat = metal(palette[i], 0.28);
    const sleeve = new Mesh(new TubeGeometry(curve, 48, 0.011, 8, false), mat);
    const dot = new Mesh(bead, signal);
    for (const q of [start, end])
      block(root, steel, q.x, q.y, q.z, 0.056, 0.031, 0.034, 0.005);
    root.add(sleeve, dot);
    paths.push({ curve, dot, product: p, family: i, wire: mat, channel });
  }
  if (mode === 1) {
    // Chaque faisceau relie uniquement les familles présentes dans la fiche produit.
    const indices = [0, 0, 0, 0];
    PRODUCT_IDS.forEach((id, p) => {
      const x = 0.62,
        y = 0.55 - p * 0.55,
        z = 0.092 * (p - 1);
      block(root, steel, x, y, z, 0.5, 0.267, 0.33, 0.041);
      block(root, ink, x, y, z + 0.135, 0.51, 0.26, 0.139, 0.034);
      legend(
        root,
        id === 'magnotes' ? 'MagNotes' : id === 'galaxy' ? 'Galaxy' : 'Ludora',
        x,
        y + 0.024,
        z + 0.208,
        0.418,
        0.105
      );
      const tech = PRODUCT_TECHS[p];
      const ids = nodes
        .map((_, i) => i)
        .filter((i) => tech.some((j) => Math.floor(j / 6) === i));
      ids.forEach((i, k) => {
        const count = tech.filter((j) => Math.floor(j / 6) === i).length;
        const node = nodes[i].position,
          sy = node.y + 0.094 - indices[i]++ * 0.09,
          ey = y + 0.078 - k * 0.078;
        block(
          root,
          hubs[i],
          x + (k - 1) * 0.116,
          y - 0.068,
          z + 0.208,
          0.087,
          0.015,
          0.012
        );
        for (let j = 0; j < count; j++) {
          const offset = (j - (count - 1) / 2) * 0.028;
          wire(
            new Vector3(node.x + 0.28, sy + offset, node.z + offset * 1.55),
            new Vector3(x - 0.245, ey + offset, z + offset * 1.55),
            i,
            p,
            (p - 1) * 0.32 + i * 0.052
          );
        }
      });
    });
  } else {
    // Bus de sélection. Les six contacts sont ceux de la famille.
    for (const [i, node] of nodes.entries()) {
      const sign = i % 2 ? -1 : 1;
      const { x, y, z } = node.position;
      const bx = x - sign * 0.045;
      block(root, steel, bx, y, -0.44, 0.26, 0.239, 0.23);
      for (let j = 0; j < 6; j++) {
        const offset = (j - 2.5) * 0.044;
        wire(
          new Vector3(bx + sign * 0.122, y + offset, -0.44),
          new Vector3(x + sign * 0.618, y + offset, z - 0.056),
          i,
          -1,
          sign * 0.515,
          i * 6 + j
        );
      }
    }
    if (mode === 0) block(root, ink, 0, 0, -0.548, 0.196, 1.58, 0.14);
  }
  return {
    root,
    step(t: number, mask: readonly boolean[] | null, selected: number) {
      lights.forEach((m, j) =>
        m.color.set(!mask || mask[j] ? palette[Math.floor(j / 6)] : 0x263346)
      );
      for (const { curve, dot, product, family, wire, channel } of paths) {
        const on =
          product < 0
            ? !mask || mask[channel]
            : selected < 0 || selected === product;
        wire.color.set(on ? palette[family] : 0x242b32);
        dot.visible = on;
        if (on) {
          const u = (t * 0.61 + family * 0.19) % 1;
          curve.getPointAt(u, dot.position);
          dot.scale.setScalar(Math.min(0.82, u * 12, (1 - u) * 12));
        }
      }
    },
  };
}
