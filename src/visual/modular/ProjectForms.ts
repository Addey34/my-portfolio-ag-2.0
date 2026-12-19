import {
  Group,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  SphereGeometry,
  TorusGeometry,
  CylinderGeometry,
  type Material,
  type BufferGeometry,
  CanvasTexture,
  SRGBColorSpace,
  PlaneGeometry,
  Vector3,
  CatmullRomCurve3,
  CubicBezierCurve3,
  TubeGeometry,
  Shape,
  ExtrudeGeometry,
  Path,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  C4_GAME,
  c4New,
  c4Play,
  NIM_GAME,
  nimNew,
  nimPlay,
  LO_SOLVE,
  loStart,
  loPress,
} from './ludora/rules';
import { MagnotesKnowledgeModel } from '../magnotesKnowledgeModel';
import type { Live } from './magnotes/model';
export { group, piece, metal, glow, box, ball, ring, disk, ink, silver, gold };
const source = new MagnotesKnowledgeModel().snapshot();
const initial = source.notes.map((n, i) => ({
  gx: n.x,
  gy: n.y,
  status: i,
  day: n.day,
}));
export function layout(view: number, live?: Live) {
  const notes = live?.notes ?? initial;
  const levels: number[] = [];
  return notes.map((n, i) => {
    const peers = notes.filter((m) =>
      view === 0
        ? m.gx === n.gx && m.gy === n.gy
        : view === 1
          ? m.status === n.status
          : m.day === n.day
    );
    const rank = peers.indexOf(n) - (peers.length - 1) / 2;
    if (view === 0)
      return new Vector3(
        (n.gx - 1) * 1.28 + rank * 0.28,
        (1 - n.gy) * 1.17 + rank * 1.05,
        i === 1 ? 0.56 : -0.25
      );
    if (view === 1)
      return new Vector3(
        (n.status - 1) * 1.44,
        -rank * 1.13 - 0.26,
        -Math.abs(n.status - 1) * 0.38
      );
    const level = [0.79, -0.85, 1.66].find((y) =>
      levels.every((v, j) => v !== y || Math.abs(n.day - notes[j].day) > 2)
    )!;
    levels.push(level);
    return new Vector3(
      (n.day - 4) * 0.499,
      level,
      0.54 * Math.cos((n.day - 4) * 0.75)
    );
  });
}
function print(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = Math.round((640 * h) / w);
  const ctx = canvas.getContext('2d')!;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const mat = new MeshBasicMaterial({ map, transparent: true });
  return {
    ctx,
    mat,
    write(str: string, y: number, size: number, color: string) {
      ctx.fillStyle = color;
      ctx.font = 'bold ' + size + 'px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(str, 320, y, 582);
      map.needsUpdate = true;
    },
  };
}
export function magnotes() {
  const root = new Group(),
    brass = gold(),
    dark = ink();
  const hues = ['#66caff', '#ffb54d', '#74e7bc'];
  const status = hues.map((c) => metal(c, 0.19));
  const lanes = group(root),
    timeline = group(root);
  const headers = hues.map((_, i) => {
    const parent = group(lanes, (i - 1) * 1.44, 0, -Math.abs(i - 1) * 0.38);
    box(parent, dark, 1.31, 0.38, 0.09, 0, 1.27);
    box(parent, status[i], 1.28, 0.05, 0.06, 0, 1.07);
    const label = print(1.28, 0.34);
    piece(parent, new PlaneGeometry(1.28, 0.34), label.mat, 0, 1.27, 0.05);
    for (const side of [-1, 1])
      box(parent, status[i], 0.016, 2.77, 0.018, side * 0.674, -0.35, -0.18);
    return label;
  });
  box(timeline, brass, 3.8, 0.044, 0.04, 0, 0, -0.05);
  for (let j = 0; j < 7; j++) {
    const x = (j - 3) * 0.499;
    disk(timeline, dark, 0.165, 0.075, x);
    ring(timeline, brass, 0.163, 0.013, x, 0, 0.036);
    const l = print(0.22, 0.22);
    l.write(String(j + 1), 530, 550, 'white');
    piece(timeline, new PlaneGeometry(0.22, 0.22), l.mat, x, 0, 0.045);
  }
  const leaves = source.notes.map((n, i) => {
    const leaf = group(root),
      tone = metal(['#527cff', '#db578c', '#199f94'][i], 0.28);
    const pin = box(root, brass, 0.023, 1, 0.023);
    leaf.name = n.id;
    for (let j = 2; j >= 0; j--) {
      const page = box(
        leaf,
        j === 0 ? metal('#c9c4bd', 0.13) : j === 1 ? brass : tone,
        1.28,
        0.94,
        0.055,
        0,
        0,
        -j * 0.07,
        0.04
      );
      page.rotation.z = j * 0.046;
    }
    const tab = box(leaf, tone, 0.43, 0.105, 0.05, -0.32, 0.474, -0.012);
    const label = print(1.22, 0.84);
    piece(leaf, new PlaneGeometry(1.22, 0.84), label.mat, 0, 0, 0.032);
    for (const x of [-0.49, 0.49])
      ring(leaf, brass, 0.062, 0.019, x, -0.32, 0.047);
    const glyph = group(leaf, 0, 0.186, 0.06);
    if (i === 0) {
      ring(glyph, tone, 0.18, 0.022).scale.y = 0.61;
      disk(glyph, tone, 0.071, 0.02);
    }
    if (i === 1)
      for (const d of [-1, 1]) {
        const loop = ring(glyph, tone, 0.095, 0.023, d * 0.082);
        loop.scale.y = 0.7;
        loop.rotation.z = 0.62;
      }
    if (i === 2)
      for (let k = 0; k < 3; k++) {
        const mark = group(glyph, (k - 1) * 0.118);
        for (const d of [-1, 1])
          box(mark, tone, 0.154, 0.034, 0.03, 0, d * 0.05).rotation.z =
            -d * 0.78;
      }
    return { leaf, tab, label, pin };
  });
  // Les deux rubans relient uniquement les extrémités des relations du modèle.
  const cables = source.relations.map((rel, i) => {
    const a = leaves.find((p) => p.leaf.name === rel.from)!.leaf,
      b = leaves.find((p) => p.leaf.name === rel.to)!.leaf;
    const [start, exit, arch, entry, end] = Array.from(
      { length: 5 },
      () => new Vector3()
    );
    const curve = new CatmullRomCurve3([start, exit, arch, entry, end]);
    const geo = new TubeGeometry(
      new CubicBezierCurve3(
        new Vector3(),
        new Vector3(1),
        new Vector3(2),
        new Vector3(3)
      ),
      40,
      0.035,
      8
    );
    const mesh = piece(root, geo, metal(i ? '#ff8fa9' : '#73baff', 0.28));
    mesh.frustumCulled = false;
    const bead = ball(root, glow('#fff2c8'), 0.089);
    return (t: number, canvas: number, kanban: number) => {
      start
        .set(0.49, -0.32, 0.05)
        .multiplyScalar(a.scale.x)
        .applyQuaternion(a.quaternion)
        .add(a.position);
      end
        .set(-0.49, -0.32, 0.05)
        .multiplyScalar(b.scale.x)
        .applyQuaternion(b.quaternion)
        .add(b.position);
      // Dégager les deux œillets avant de passer derrière le papier.
      const clearance = 0.09 + 0.07 * (1 - kanban);
      exit.copy(start).add(new Vector3(clearance - 0.38 * canvas, -0.29, 0.09));
      entry.copy(end).add(new Vector3(-clearance, -0.29, 0.09));
      arch.lerpVectors(start, end, 0.5);
      arch.x +=
        ((i ? 1 : -1) * 0.73 * (1 - canvas) - 0.94 * canvas) * (1 - kanban);
      arch.y -= 0.23 + 0.72 * kanban;
      arch.z = Math.min(start.z, end.z) - 0.84 + 0.47 * kanban;
      curve.updateArcLengths();
      const frames = curve.computeFrenetFrames(40, false),
        v = new Vector3(),
        p = new Vector3();
      for (let j = 0; j <= 40; j++) {
        curve.getPointAt(j / 40, p);
        for (let k = 0; k <= 8; k++) {
          v.copy(frames.normals[j])
            .multiplyScalar(-Math.cos((k * pi) / 4))
            .addScaledVector(frames.binormals[j], Math.sin((k * pi) / 4));
          geo.attributes.normal.setXYZ(j * 9 + k, v.x, v.y, v.z);
          v.multiplyScalar(0.044 + 0.034 * Math.sin((j * pi) / 40)).add(p);
          geo.attributes.position.setXYZ(j * 9 + k, v.x, v.y, v.z);
        }
      }
      geo.attributes.normal.needsUpdate =
        geo.attributes.position.needsUpdate = true;
      curve.getPointAt((t * 0.27 + 0.5) % 1, bead.position);
    };
  });
  let language = '';
  return {
    root,
    step(
      t: number,
      proj: number,
      live: Live | undefined,
      from: Live | undefined,
      k: number,
      spread: number
    ) {
      const lang = document.documentElement.lang.startsWith('en') ? 'en' : 'fr';
      if (language !== lang) {
        language = lang;
        headers.forEach((l, i) => {
          l.ctx.clearRect(0, 0, 640, 640);
          l.write(
            (lang === 'fr'
              ? ['Explorer', 'En cours', 'Clarifié']
              : ['Explore', 'Working', 'Clear'])[i],
            126,
            108,
            hues[i]
          );
        });
        leaves.forEach(({ label }, i) => {
          label.ctx.clearRect(0, 0, 640, 640);
          label.write(source.notes[i].title[lang], 305, 103, '#17243d');
          label.write(source.notes[i].id, 423, 76, '#48566a');
        });
      }
      const left = Math.floor(proj) % 3,
        right = (left + 1) % 3,
        u = ease(proj % 1);
      const blend = (v: number) =>
        Number(left === v) * (1 - u) + Number(right === v) * u;
      for (const [g, v] of [
        [lanes, 1],
        [timeline, 2],
      ] as const) {
        g.visible = blend(v) > 0.52;
        g.scale.setScalar(Math.max(0.001, ease((blend(v) - 0.52) / 0.48)));
      }
      const points = (data?: Live) => {
        const end = layout(right, data);
        return layout(left, data).map((p, i) => p.lerp(end[i], u));
      };
      const start = points(from),
        end = points(live);
      leaves.forEach(({ leaf, tab, pin }, i) => {
        tab.material = status[(live?.notes ?? initial)[i].status];
        leaf.position.copy(start[i]).lerp(end[i], ease(k));
        leaf.position.z += Math.sin(pi * u) * (i - 1) * 0.67;
        leaf.rotation.set(
          0.09 + 0.048 * Math.sin(t + i),
          (0.32 + spread * 0.27) * (1 - i) * blend(0),
          (0.127 * (i - 1) + 0.035 * Math.sin(t + i)) * blend(0)
        );
        leaf.scale.setScalar(1 - 0.19 * blend(2));
        pin.visible = blend(2) > 0.93;
        const reach = 1 - 0.33 / Math.max(0.4, Math.abs(leaf.position.y));
        pin.position.copy(leaf.position).multiplyScalar(0.5 * reach);
        pin.position.x = leaf.position.x;
        pin.scale.y = reach * Math.hypot(leaf.position.y, leaf.position.z);
        pin.rotation.x = Math.atan2(leaf.position.z, leaf.position.y);
      });
      cables.forEach((update) => update(t, blend(0), blend(1)));
    },
  };
}
const pi = Math.PI;
export function ease(x: number) {
  const u = Math.max(0, Math.min(1, x));
  return u * u * (3 - 2 * u);
}
const metal = (color: string, m = 0.54, r = 0.29) =>
  new MeshStandardMaterial({ color, metalness: m, roughness: r });
const ink = () => metal('#18243c'),
  silver = () => metal('#abbcd6', 0.72),
  gold = () => metal('#f3b266', 0.65);
const glow = (color: string) => new MeshBasicMaterial({ color });
function group(p: Group, x = 0, y = 0, z = 0) {
  const g = new Group();
  g.position.set(x, y, z);
  p.add(g);
  return g;
}
function piece(
  p: Group,
  geo: BufferGeometry,
  m: Material,
  x = 0,
  y = 0,
  z = 0
) {
  const a = new Mesh(geo, m);
  a.position.set(x, y, z);
  p.add(a);
  return a;
}
// Réserver aux pièces fixes, opaques, à géométrie propre dans le repère du groupe.
export function joinDetails(parent: Group) {
  const batches = new Map<string, Mesh<BufferGeometry, Material>[]>();
  for (const mesh of parent.children) {
    if (
      !(mesh instanceof Mesh) ||
      Array.isArray(mesh.material) ||
      mesh.material.transparent
    )
      continue;
    const key = mesh.material.uuid + (mesh.geometry.index ? ':i' : ':v');
    const batch = batches.get(key) ?? [];
    batch.push(mesh);
    batches.set(key, batch);
  }
  for (const batch of batches.values()) {
    if (batch.length < 2) continue;
    const parts = batch.map((mesh) => {
      mesh.updateMatrix();
      return mesh.geometry.applyMatrix4(mesh.matrix);
    });
    piece(parent, mergeGeometries(parts), batch[0].material);
    for (const mesh of batch) {
      parent.remove(mesh);
      mesh.geometry.dispose();
    }
  }
}

function box(
  p: Group,
  m: Material,
  w: number,
  h: number,
  d: number,
  x = 0,
  y = 0,
  z = 0,
  r = 0.025
) {
  return piece(
    p,
    new RoundedBoxGeometry(w, h, d, Math.min(w, h, d) < 0.045 ? 1 : 2, r),
    m,
    x,
    y,
    z
  );
}
function ring(
  p: Group,
  m: Material,
  r: number,
  b: number,
  x = 0,
  y = 0,
  z = 0,
  arc = 2 * pi
) {
  return piece(
    p,
    new TorusGeometry(r, b, b < 0.025 ? 6 : 10, r < 0.3 ? 32 : 64, arc),
    m,
    x,
    y,
    z
  );
}
function ball(p: Group, m: Material, r: number, x = 0, y = 0, z = 0) {
  return piece(
    p,
    r < 0.09 ? new SphereGeometry(r, 14, 10) : new SphereGeometry(r, 36, 22),
    m,
    x,
    y,
    z
  );
}
function disk(
  p: Group,
  m: Material,
  r: number,
  h: number,
  x = 0,
  y = 0,
  z = 0
) {
  const a = piece(p, new CylinderGeometry(r, r, h, 40), m, x, y, z);
  a.rotation.x = pi / 2;
  return a;
}

export function selection() {
  const root = new Group(),
    steel = silver(),
    dark = ink(),
    brass = gold();
  const hues = ['#ffc478', '#61deff', '#ff93c4'];
  let satellite: Mesh;
  const portals = hues.map((color, i) => {
    const g = group(root),
      core = group(g),
      rim = group(g),
      light = glow(color);
    ring(g, dark, 0.88, 0.104);
    ring(g, steel, 0.935, 0.035, 0, 0, 0.066);
    ring(g, light, 0.806, 0.014, 0, 0, 0.068);
    for (let j = 0; j < 3; j++) {
      const jaw = group(rim);
      jaw.rotation.z = (j * 2 * pi) / 3;
      ring(jaw, i === j ? brass : steel, 0.886, 0.044, 0, 0, 0.094, 1.66);
      ring(jaw, light, 0.888, 0.021, 0, 0, 0.144, 0.28);
      for (let k = 0; k < 4; k++) {
        const tick = group(jaw);
        tick.rotation.z = 1.77 + k * 0.074;
        box(tick, steel, 0.102, 0.022, 0.03, 0.878, 0, 0.108);
      }
    }
    if (i === 0) {
      const globe = group(core);
      globe.rotation.z = 0.36;
      ball(globe, metal('#ed9a4c', 0.23), 0.47);
      for (const y of [-0.27, -0.21, 0.06, 0.12, 0.15, 0.3]) {
        ring(
          globe,
          y < 0 ? brass : light,
          Math.sqrt(0.47 ** 2 - y * y),
          0.01,
          0,
          y
        ).rotation.x = pi / 2;
      }
      for (const radius of [0.63, 0.74])
        ring(globe, radius > 0.7 ? steel : brass, radius, 0.022).rotation.x =
          1.24;
      satellite = ball(globe, light, 0.072, 0.63);
    } else if (i === 1) {
      box(core, metal('#1767b6', 0.33), 0.93, 0.93, 0.93, 0, 0, 0, 0.154);
      const faces = [
        [5, 0, 0],
        [1, pi / 2, 0],
        [3, 0, -pi / 2],
        [2, 0, pi],
        [6, -pi / 2, 0],
        [4, 0, pi / 2],
      ];
      for (const [count, x, y] of faces) {
        const face = group(core);
        face.rotation.set(x, y, 0);
        for (const a of [-1, 0, 1])
          for (const b of [-1, 0, 1]) {
            if (
              (a === 0 && b === 0 && count % 2) ||
              (a && b && (count >= 4 || (count >= 2 && a === b))) ||
              (a && b === 0 && count === 6)
            )
              disk(face, light, 0.069, 0.009, a * 0.223, b * 0.223, 0.466);
          }
      }
    } else {
      for (let j = 0; j < 3; j++) {
        const leaf = group(core, (j - 1) * 0.177, 0, (j - 1) * 0.16);
        leaf.rotation.z = (1 - j) * 0.32;
        box(
          leaf,
          metal(['#823660', '#e36b9a', '#ffe8d9'][j], 0.13),
          0.71,
          0.96,
          0.095,
          0,
          0,
          0,
          0.047
        );
        box(leaf, brass, 0.135, 0.12, 0.028, -0.2, 0.43, 0.056);
        for (let l = 0; l < 3; l++)
          box(
            leaf,
            dark,
            l === 2 ? 0.29 : 0.48,
            0.042,
            0.014,
            l === 2 ? -0.095 : 0,
            0.14 - l * 0.136,
            0.053
          );
      }
    }
    return { g, rim, core };
  });
  return {
    root,
    step(t: number, focus: readonly number[]) {
      const total = Math.min(
        1,
        focus.reduce((a, b) => a + b, 0)
      );
      portals.forEach(({ g, rim, core }, i) => {
        const f = focus[i],
          a = pi / 2 - (i * 2 * pi) / 3;
        const r = 1.17 + 0.69 * total - 1.86 * f;
        g.position.set(
          Math.cos(a) * r,
          Math.sin(a) * r - 0.23 * (1 - total),
          1.26 * f - 0.39 * total
        );
        g.scale.setScalar(1 - 0.61 * total + 1.0 * f);
        core.position.z = 0.39 * f;
        if (i === 0) {
          const phase = t * 0.6 + f * 1.1;
          satellite.position.set(
            0.63 * Math.cos(phase),
            0.63 * Math.sin(phase) * Math.cos(1.24),
            0.63 * Math.sin(phase) * Math.sin(1.24)
          );
        }
        if (i === 2)
          core.children.forEach((leaf, j) => {
            leaf.position.set(
              (j - 1) * (0.177 + 0.21 * f),
              j === 1 ? 0.22 * f : -0.1 * f,
              (j - 1) * (0.16 + 0.075 * f)
            );
            leaf.rotation.z = (1 - j) * (0.32 + 0.26 * f);
          });
        g.rotation.set(
          (i === 0 ? -0.19 : 0.14) * (1 - f),
          Math.cos(a) * -0.32 * (1 - f),
          0
        );
        rim.rotation.z = t * 0.16 * (i === 1 ? -1 : 1) + f * 1.6;
        core.rotation.set(
          i === 1 ? 0.49 : 0.08,
          i === 1 ? 0.62 + 0.23 * Math.sin(t) : 0.22 * Math.sin(t),
          i === 1 ? -0.22 : 0.03
        );
      });
    },
  };
}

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
export function ludora() {
  const root = new Group(),
    drum = group(root),
    steel = silver(),
    dark = ink(),
    brass = gold();
  const blue = metal('#26477d', 0.43),
    ice = glow('#96f5ff'),
    amber = glow('#ffb351');
  const { chips, line, heaps, lamps } = gameFrames();
  const faces = [0, 1, 2].map((i) => {
    const pivot = group(drum);
    pivot.rotation.y = (i * 2 * pi) / 3;
    const face = group(pivot, 0, 0, 1.04);
    const post = group(face, -1.8);
    piece(post, new CylinderGeometry(0.108, 0.108, 3.54, 24), dark);
    for (const sign of [-1, 1]) {
      const y = sign * 1.58;
      const feed = i === 0 && sign === 1;
      box(
        face,
        dark,
        3.6,
        0.24,
        feed ? 0.065 : 0.25,
        0,
        y,
        feed ? 0.155 : 0,
        0.06
      );
      box(
        face,
        steel,
        3.55,
        0.058,
        feed ? 0.065 : 0.24,
        0,
        y + sign * 0.106,
        feed ? 0.155 : 0.02
      );
      box(
        face,
        i === 1 ? amber : ice,
        3.4,
        0.02,
        0.018,
        0,
        y,
        feed ? 0.19 : 0.126
      );
      for (const h of [1.32, 1.6, 1.73])
        piece(
          post,
          new CylinderGeometry(0.15, 0.15, 0.084, 24),
          h === 1.6 ? brass : steel,
          0,
          sign * h
        );
    }
    return face;
  });
  const [grid, nim, lights] = faces;
  // La façade ajourée et le fond opaque isolent les jetons des autres jeux.
  const plate = new Shape();
  plate.moveTo(-1.69, -1.49);
  plate.lineTo(1.69, -1.49);
  plate.lineTo(1.69, 1.49);
  plate.lineTo(-1.69, 1.49);
  plate.closePath();
  const X = (col: number) => (col - 3) * 0.47,
    Y = (row: number) => (row - 2.5) * 0.47;
  for (let c = 0; c < 7; c++)
    for (let r = 0; r < 6; r++) {
      const hole = new Path();
      hole.absarc(X(c), Y(r), 0.195, 0, 2 * pi, true);
      plate.holes.push(hole);
    }
  const skin = new ExtrudeGeometry(plate, {
    depth: 0.046,
    bevelSegments: 2,
    bevelSize: 0.013,
    bevelThickness: 0.014,
    curveSegments: 16,
  });
  piece(grid, skin, blue, 0, 0, 0.126);
  box(grid, metal('#0c1525', 0.16), 3.38, 3, 0.064, 0, 0, -0.153);
  for (let j = 0; j < 8; j++)
    box(grid, blue, 0.024, 2.92, 0.234, X(j) - 0.235, 0, 0);
  const colors = [metal('#ff6346', 0.18), metal('#ffcc45', 0.19)];
  const coins = chips.map(({ col, row, seat }) => {
    const coin = group(grid, X(col), Y(row));
    disk(coin, colors[seat], 0.219, 0.17);
    ring(coin, colors[seat], 0.139, 0.021, 0, 0, 0.084);
    const win = ring(coin, ice, 0.145, 0.018, 0, 0, 0.092);
    return { coin, win, col, row };
  });
  const beads = heaps[0].heaps.map((count, i) => {
    const x = (i - 1.5) * 0.81;
    piece(nim, new CylinderGeometry(0.049, 0.049, 3.12, 24), steel, x);
    for (const sign of [-1, 1])
      piece(
        nim,
        new CylinderGeometry(0.18, 0.16, 0.12, 24),
        brass,
        x,
        sign * 1.41
      );
    return Array.from({ length: count }, (_, j) => {
      const b = group(nim, x, -1.16 + j * 0.366);
      const m = metal(['#fa9660', '#6ddbc8', '#b196ff', '#f4bd52'][i], 0.29);
      piece(b, new CylinderGeometry(0.315, 0.315, 0.255, 32), m);
      for (const sign of [-1, 1])
        ring(b, m, 0.265, 0.051, 0, sign * 0.124).rotation.x = pi / 2;
      ring(b, brass, 0.314, 0.014).rotation.x = pi / 2;
      return b;
    });
  });
  const keys = lamps[0].map((_, i) => {
    const g = group(
      lights,
      ((i % 5) - 2) * 0.595,
      (2 - Math.floor(i / 5)) * 0.584
    );
    box(g, dark, 0.596, 0.585, 0.27, 0, 0, 0, 0.067);
    const key = box(g, blue, 0.51, 0.5, 0.16, 0, 0, 0.134, 0.063);
    const lens = box(g, ice, 0.392, 0.382, 0.048, 0, 0, 0.22, 0.022);
    const dot = disk(g, amber, 0.089, 0.015, 0, 0, 0.254);
    return { key, lens, dot };
  });
  const on = metal('#24d2d7', 0.18);
  let angle = 0,
    last = 0,
    previous = -1,
    start = 0;
  return {
    root,
    step(t: number, chosen: number, animated: boolean) {
      if (previous !== chosen) {
        previous = chosen;
        start = t;
      }
      const time = animated ? (chosen < 0 ? t : t - start) : 3.2;
      const turn = time / 9,
        part = turn % 1;
      const target =
        chosen >= 0 ? chosen : Math.floor(turn) + ease((part - 0.84) / 0.16);
      const delta = ((((target - angle) % 3) + 4.5) % 3) - 1.5;
      angle +=
        animated && last
          ? delta * (1 - Math.exp(-Math.min(0.1, t - last) * 7))
          : delta;
      last = t;
      drum.rotation.y = (-angle * 2 * pi) / 3;
      // Chaque face garde sa partie gagnée pendant le passage de relais.
      const progress = (id: number) =>
        chosen >= 0
          ? id === chosen
            ? part
            : 0
          : Math.floor(turn) % 3 === id
            ? part
            : (Math.floor(turn) + 1) % 3 === id
              ? 0
              : 1;
      const move = animated ? 8 + Math.min(11, progress(0) * 16) : 14;
      coins.forEach(({ coin, win, col, row }, i) => {
        const k = Math.max(0, Math.min(1, move - i));
        coin.visible = k > 0;
        coin.position.y = Y(row) + (1.46 - Y(row)) * (1 - k * k);
        win.visible =
          move === 19 && line.some(([x, y]) => x === col && y === row);
      });
      const action = animated
          ? Math.max(0, Math.min(7, (progress(1) - 0.06) * 10))
          : 1,
        index = Math.floor(action),
        k = action - index;
      beads.forEach((pile, i) =>
        pile.forEach((b, j) => {
          const removed = j >= heaps[index].heaps[i];
          const take = !removed && j >= heaps[Math.min(7, index + 1)].heaps[i];
          b.visible = !removed;
          b.scale.setScalar(take ? 1 - ease(k * 1.8) : 1);
          b.position.y = -1.16 + j * 0.366 + (take ? 0.23 * ease(k * 1.8) : 0);
        })
      );
      const phase = animated
          ? Math.max(0, Math.min(7, (progress(2) - 0.06) * 10))
          : 2,
        step = Math.floor(phase),
        fraction = phase - step;
      const press = LO_SOLVE[step];
      keys.forEach(({ key, lens, dot }, i) => {
        const hit = !!press && i === press[0] + 5 * press[1];
        const lit = lamps[Math.min(7, step + Number(fraction > 0.4))][i];
        const d = hit ? 0.077 * Math.sin(fraction * pi) : 0;
        key.position.z = 0.134 - d;
        lens.position.z = 0.22 - d;
        dot.position.z = 0.254 - d;
        key.material = lit ? on : blue;
        lens.material = lit ? ice : dark;
        dot.visible = hit;
      });
    },
  };
}
