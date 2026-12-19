import {
  Group,
  Vector3,
  BufferGeometry,
  Float32BufferAttribute,
  CubicBezierCurve3,
  TubeGeometry,
  CatmullRomCurve3,
  MeshStandardMaterial,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  group,
  piece,
  joinDetails,
  metal,
  glow,
  ball,
  gold,
  ease,
  layout,
  box,
} from './ProjectForms';
import type { Live } from './magnotes/model';
import { MagnotesKnowledgeModel } from '../magnotesKnowledgeModel';
const pi = Math.PI,
  tau = 2 * pi;
const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const source = new MagnotesKnowledgeModel().snapshot();
// Le maillage suit la relation pendant les déplacements sans recréer de géométrie.
function tendril(parent: Group, mat: Material, r: number) {
  const geo = new BufferGeometry(),
    points = new Float32BufferAttribute(new Float32Array(21 * 8 * 3), 3),
    indices: number[] = [];
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 8; j++) {
      const k = i * 8 + j,
        n = i * 8 + ((j + 1) % 8);
      indices.push(k, n, n + 8, k, n + 8, k + 8);
    }
  geo.setAttribute('position', points);
  geo.setIndex(indices);
  piece(parent, geo, mat).frustumCulled = false;
  const oldA = v(Infinity),
    oldB = v(Infinity);
  let lastBend = Infinity,
    lastDepth = Infinity;
  const path = new CubicBezierCurve3(),
    axis = v(),
    normal = v(),
    center = v(),
    side = v(),
    point = v();
  return (a: Vector3, b: Vector3, bend: number, depth: number) => {
    if (
      a.equals(oldA) &&
      b.equals(oldB) &&
      bend === lastBend &&
      depth === lastDepth
    )
      return path;
    oldA.copy(a);
    oldB.copy(b);
    lastBend = bend;
    lastDepth = depth;
    path.v0.copy(a);
    path.v3.copy(b);
    path.v1.copy(a).add(v(-0.22, bend + 0.36, -depth));
    path.v2.copy(b).add(v(-0.29, bend - 0.2, -depth));
    for (let i = 0; i <= 20; i++) {
      path.getPoint(i / 20, center);
      path.getTangent(i / 20, axis);
      normal.set(-axis.y, axis.x, 0).normalize();
      side.crossVectors(axis, normal);
      for (let j = 0; j < 8; j++) {
        point
          .copy(center)
          .addScaledVector(normal, r * Math.cos((j * pi) / 4))
          .addScaledVector(side, r * Math.sin((j * pi) / 4));
        points.setXYZ(i * 8 + j, point.x, point.y, point.z);
      }
    }
    points.needsUpdate = true;
    geo.computeVertexNormals();
    return path;
  };
}

function trunk(root: Group) {
  const brass = gold();
  const lights = ['#54f7ff', '#ff6397', '#ffd27a'].map(glow);
  const pulses: { path: CatmullRomCurve3; dot: ReturnType<typeof ball> }[] = [];
  const spine = new CatmullRomCurve3([
    v(0.22, -0.92),
    v(0.08, -0.78),
    v(-0.43, -0.54),
    v(-0.56, -0.22),
    v(-0.38, 0.14),
    v(-0.09, 0.32),
  ]);
  // Les fils fixes d'une même finition partagent un seul appel de rendu.
  [metal('#94371a', 0.74), brass, metal('#da8142', 0.72)].forEach((m, j) => {
    const tubes: TubeGeometry[] = [];
    for (let i = 0; i < 9; i++) {
      const a = (tau * (3 * i + j)) / 27;
      const pts = Array.from({ length: 24 }, (_, n) => {
        const t = n / 23,
          p = spine.getPoint(t),
          d = spine.getTangent(t),
          r = 0.146 - 0.092 * t,
          angle = a + 5 * t + 0.14 * Math.sin(10 * t + a);
        return p
          .addScaledVector(v(d.y, -d.x), r * Math.cos(angle))
          .add(v(0, 0, r * Math.sin(angle)));
      });
      // Chaque racine est le prolongement d’un fil, jusqu’à sa pointe effilée.
      const s = Math.cos(a),
        depth = Math.sin(a);
      const span = s * (1.18 + 0.42 * Math.sin(i * 8 + j) ** 2);
      const end = v(
        span,
        -1.96 + 0.48 * Math.abs(s) + 0.12 * Math.sin(a * 7),
        depth * 0.44
      );
      const path = new CatmullRomCurve3([
        end,
        v(span * 0.9 + 0.08 * Math.sin(6 * a), end.y + 0.22, depth * 0.37),
        v(span * 0.72, -1.29 + 0.09 * Math.sin(4 * a), depth * 0.32),
        v(0.14 + span * 0.31, -1.08, depth * 0.19),
        pts[0],
      ]);
      const strand = new TubeGeometry(path, 24, 0.027, 6);
      const pos = strand.getAttribute('position');
      for (let k = 0; k <= 24; k++) {
        const center = path.getPointAt(k / 24);
        for (let l = 0; l <= 6; l++) {
          const index = k * 7 + l;
          const pt = v()
            .fromBufferAttribute(pos, index)
            .lerp(center, 0.94 * (1 - k / 24) ** 1.35);
          pos.setXYZ(index, pt.x, pt.y, pt.z);
        }
      }
      strand.computeVertexNormals();
      tubes.push(strand);
      if (i % 2 === 0) pulses.push({ path, dot: ball(root, lights[j], 0.042) });
      tubes.push(
        new TubeGeometry(
          new CatmullRomCurve3(pts),
          42,
          0.018 + (i % 3) * 0.005,
          6
        )
      );
    }
    piece(root, mergeGeometries(tubes), m);
    tubes.forEach((t) => t.dispose());
  });
  return (t: number) =>
    pulses.forEach(({ path, dot }, i) => {
      const progress = (t * 0.31 + i * 0.618) % 1;
      path.getPointAt(progress, dot.position);
      dot.scale.setScalar(0.32 + 0.83 * Math.sin(pi * progress));
    });
}
export function bonsai() {
  const root = new Group(),
    brass = gold(),
    copper = metal('#ea8746', 0.55),
    light = glow('#fff2b0');
  const roots = trunk(root);
  const branches = group(root);
  const tips = [v(-0.09, 0.32), v(-0.56, -0.22), v(-0.31, -0.62)];
  const notes = source.notes.map((note, i) => {
    const g = group(root);
    g.name = note.id;
    const color = ['#09c5de', '#ff3982', '#ffa51b'][i];
    const glass = new MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.16,
      roughness: 0.42,
      metalness: 0.14,
      transparent: true,
      opacity: 0.78,
    });
    const rim = glow(['#8bffff', '#ff96b8', '#ffdf83'][i]);
    const cluster = group(g);
    // Une carte centrale par note. Les lamelles latérales se replient en vue structurée.
    const cards = [
      [0, 0, 0.14],
      [-0.54, 0.33, -0.05],
      [0.43, 0.42, -0.15],
      [-0.53, -0.33, -0.1],
      [0.55, -0.26, -0.06],
    ].map(([x, y, z], j) => {
      const twig = group(cluster);
      const card = group(twig, x, y, z);
      box(card, glass, 0.72, 0.47, 0.055, 0, 0, 0, 0.027);
      box(card, rim, 0.65, 0.012, 0.013, 0, 0.228, 0.027);
      box(card, rim, 0.65, 0.012, 0.013, 0, -0.228, 0.027);
      ball(card, brass, 0.045, 0, 0.161, 0.044);
      for (let k = 0; k < 2; k++)
        box(
          card,
          rim,
          0.45 - k * 0.13,
          0.012,
          0.009,
          -0.04 - 0.065 * k,
          0.032 - 0.084 * k,
          0.034
        );
      joinDetails(card);
      if (j)
        piece(
          twig,
          new TubeGeometry(
            new CubicBezierCurve3(
              v(0, 0, 0),
              v(x * 0.45, 0, -0.08),
              v(x * 0.83, y - 0.26, z),
              v(x, y, z)
            ),
            10,
            0.014,
            5
          ),
          brass
        );
      return { twig, card };
    });
    const wires = [brass, copper, brass].map((m, j) =>
      tendril(branches, m, j === 1 ? 0.035 : 0.016)
    );
    const pulse = ball(branches, light, 0.041);
    return { g, cards, cluster, wires, pulse };
  });
  const links = source.relations.map((rel) => {
    const start = notes[source.notes.findIndex((n) => n.id === rel.from)].g;
    const end = notes[source.notes.findIndex((n) => n.id === rel.to)].g;
    return {
      start,
      end,
      wire: tendril(root, copper, 0.016),
      spark: ball(root, light, 0.036),
    };
  });
  const lanes = group(root),
    calendar = group(root);
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 1.44;
    box(lanes, brass, 0.026, 2.38, 0.03, x, 0.14, -0.38);
    for (let j = 0; j <= i; j++)
      ball(lanes, brass, 0.065, x + (j - i / 2) * 0.17, 1.39, -0.38);
  }
  box(calendar, brass, 3.06, 0.04, 0.04, 0, -1.16);
  const days = Array.from({ length: 7 }, (_, i) => v((i - 3) * 0.5, -1.16));
  days.forEach((pt) => ball(calendar, brass, 0.069, ...pt.toArray()));
  const stems = notes.map(() => tendril(calendar, copper, 0.02));
  function positions(view: number, l?: Live) {
    const pts = layout(view, l);
    return pts.map((p, i) => {
      if (view === 0) {
        // La pose initiale dégage le tronc et conserve l'ordre de la grille.
        const original =
          !l ||
          l.notes.every(
            (n, j) => n.gx === source.notes[j].x && n.gy === source.notes[j].y
          );
        if (original)
          return [v(-0.96, 1.16), v(1.02, 0.87, 0.19), v(1.05, -0.56, 0.18)][i];
        return v(p.x * 0.94, 0.22 + p.y * 0.85, p.z * 0.58);
      }
      if (view === 1) return v(p.x, 0.22 - p.y, p.z * 0.5);
      const same = pts.filter((q) => q.x === p.x);
      return v(
        p.x,
        same.length > 1
          ? 0.36 + (same.indexOf(p) - (same.length - 1) / 2) * 1.06
          : p.y * 0.72 + 0.16,
        p.z * 0.47
      );
    });
  }
  function day(i: number, l?: Live) {
    return l?.notes[i].day ?? source.notes[i].day;
  }
  return {
    root,
    step(t: number, proj: number, live?: Live, from?: Live, k = 1, amount = 0) {
      const a = Math.floor(proj) % 3,
        b = (a + 1) % 3,
        u = ease(proj % 1);
      const blend = (j: number) =>
        Number(a === j) * (1 - u) + Number(b === j) * u;
      const sort = blend(1),
        date = blend(2);
      for (const [g, w] of [
        [lanes, sort],
        [calendar, date],
      ] as const) {
        g.visible = w > 0.012;
        g.scale.setScalar(Math.max(0.001, w));
      }
      const at = (l?: Live) => {
        const x = positions(a, l),
          y = positions(b, l);
        return x.map((p, i) => p.lerp(y[i], u));
      };
      const before = at(from),
        after = at(live);

      roots(t);
      const free = blend(0);
      notes.forEach(({ g, cluster, cards, wires, pulse }, i) => {
        g.position.copy(before[i]).lerp(after[i], ease(k));
        g.position.z += Math.sin(pi * u) * (i - 1) * 0.52;
        cluster.rotation.set(
          0.06 * Math.sin(t + i),
          0.12 * Math.sin(0.63 * t + i),
          free * (i - 1) * 0.125
        );
        const distance = Math.min(
          ...after.map((p, j) => (i === j ? Infinity : p.distanceTo(after[i])))
        );
        const spread =
          free * Math.min(1, distance / 1.36) * (1 - 0.18 * amount);
        cards.forEach(({ twig, card }, j) => {
          twig.scale.setScalar(j ? spread : 1);
          twig.visible = !j || spread > 0.05;
          card.scale.setScalar(
            j
              ? 0.49 + 0.07 * Math.cos(j * 2 + i)
              : Math.min(1.3 - 0.36 * free, distance * 1.1)
          );
          card.rotation.z = j ? Math.sin(3.8 * j + i) * 0.36 : 0;
        });
        const foot = days[day(i, from) - 1]
          .clone()
          .lerp(days[day(i, live) - 1], ease(k));
        if (calendar.visible) stems[i](foot, g.position, 0.08, 0.23);
        const anchor = tips[i];
        wires.forEach((draw, j) => {
          const path = draw(
            anchor,
            g.position,
            (0.33 - i * 0.14) * free + 0.071 * (j - 1),
            0.09 + j * 0.085
          );
          if (j === 1) path.getPoint((t * 0.27 + i * 0.32) % 1, pulse.position);
        });
      });
      links.forEach(({ start, end, wire, spark }, i) => {
        const link = wire(
          start.position,
          end.position,
          (i ? -0.4 : 0.36) * (1 - 0.65 * free),
          0.49
        );
        link.getPoint((t * 0.35 + i * 0.5) % 1, spark.position);
      });
    },
  };
}
