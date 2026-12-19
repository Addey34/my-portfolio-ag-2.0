import {
  Module,
  SceneBuilder,
  hash,
  ramp,
  setBar,
  setBox,
  type SelFrame,
  type SelectionScene,
} from '../selection/kit';

/**
 * Galaxy 3D — « Table d'échelle » (PORT-3D-GALAXY-001).
 *
 * Une colonne d'instrument porte le plateau des orbites (Terre, Jupiter, Neptune) dont les rayons suivent
 * l'échelle choisie dans l'observatoire (compressée ↔ réelle). Un axe vertical monte du plateau vers une
 * spirale procédurale : le voisinage stellaire, deux niveaux plus haut. Au premier plan, un monde en trois
 * niveaux de détail rappelle les textures 1K à 8K. Les proportions sont une interprétation graphique, pas
 * des mesures. Fonction pure du temps et du cadre : rejouable à l'envers avec le défilement.
 */
const TAU = Math.PI * 2;
const COMPRESSED = [0.43, 0.65, 1] as const;
/** Vitesses angulaires symboliques des trois orbites (rapports de périodes adoucis). */
const OMEGA = [0.7, 0.24, 0.085] as const;
const SQUASH = 0.72;

/** Module racine : le départ replie la composition entière vers son centre. */
function root(centre: readonly [number, number, number]): Module {
  return new Module(0, (f, out) => {
    const s = Math.max(0, 1 - ramp(f.depart ?? 0, 0, 1));
    out.s = s;
    out.px = centre[0] * (1 - s);
    out.py = centre[1] * (1 - s);
    out.pz = centre[2] * (1 - s);
  });
}

/** Rayons des trois pistes (cellules) suivant l'échelle ; séparés d'au moins une planète. */
function tracks(
  f: SelFrame,
  rMax: number,
  rMin: number
): [number, number, number] {
  const r = f.radii ?? COMPRESSED;
  const a = Math.max(rMin, rMax * r[0]);
  const b = Math.max(a + 1.3, rMax * r[1]);
  const c = Math.max(b + 1.3, rMax * r[2]);
  return [a, b, c];
}

/** Sphère de voxels creuse : plus le cube est fin, plus la surface se lit lisse. */
function voxelWorld(
  b: SceneBuilder,
  m: Module,
  c: readonly [number, number, number],
  radius: number,
  size: number,
  seed: number
): void {
  const n = Math.ceil(radius / size);
  for (let ix = -n; ix <= n; ix += 1)
    for (let iy = -n; iy <= n; iy += 1)
      for (let iz = -n; iz <= n; iz += 1) {
        const d = Math.hypot(ix, iy, iz) * size;
        if (d > radius || d < radius - size * 1.05) continue;
        const land = hash(ix * 12.9 + iy * 78.2 + iz * 37.7 + seed) > 0.62;
        const k = size * 0.94;
        b.fixed(
          land ? 'o' : 'a',
          m,
          [c[0] + ix * size, c[1] + iy * size, c[2] + iz * size],
          [k, k, k],
          land ? { tone: 1, glow: 0.1 } : {}
        );
      }
}

/** Repères d'angle d'une vue : quatre équerres, plus légères qu'un cadre fermé. */
function corners(
  b: SceneBuilder,
  m: Module,
  c: readonly [number, number, number],
  w: number,
  h: number,
  arm: number
): void {
  for (const sx of [-1, 1])
    for (const sy of [-1, 1]) {
      const x = c[0] + (sx * w) / 2;
      const y = c[1] + (sy * h) / 2;
      b.cube('a', m, (p) => setBar(p, x, y, c[2], x - sx * arm, y, c[2], 0.12));
      b.cube('a', m, (p) => setBar(p, x, y, c[2], x, y - sy * arm, c[2], 0.12));
    }
}

function build(compact: boolean): SelectionScene {
  const W = compact ? 30 : 34;
  const H = compact ? 22 : 22;
  const floor = -H / 2;
  const m = root([0, 0, 0]);
  const b = new SceneBuilder();

  // Plateau des orbites, porté par une colonne d'instrument.
  const sys: [number, number, number] = compact
    ? [0, -3.2, 0]
    : [-0.5, -3.4, 0];
  const plateY = sys[1] - 0.9;
  const rMax = compact ? 8 : 8.6;
  b.fixed('g', m, [sys[0], floor + 0.3, sys[2]], [8, 0.6, 8], {});
  for (let i = 0; i < 5; i += 1)
    b.fixed(
      i % 2 ? 'a' : 'g',
      m,
      [sys[0], floor + 1.1 + i * 1.5, sys[2]],
      [1.2, 1.3, 1.2],
      {}
    );
  b.fixed(
    'a',
    m,
    [sys[0], plateY, sys[2]],
    [rMax * 2 + 2.6, 0.4, rMax * SQUASH * 2 + 2.6],
    {}
  );
  b.fixed(
    'g',
    m,
    [sys[0], plateY + 0.35, sys[2]],
    [rMax * 2 + 1.2, 0.2, rMax * SQUASH * 2 + 1.2],
    {}
  );

  // Pistes : cubes graphite espacés régulièrement, le long de chaque ellipse.
  [42, 62, 90].forEach((n, k) => {
    for (let i = 0; i < n; i += 1)
      b.cube('a', m, (p, f) => {
        const rr = tracks(f, rMax, 1.7)[k];
        const th = (i / n) * TAU;
        setBox(
          p,
          sys[0] + Math.cos(th) * rr,
          plateY + 0.62,
          sys[2] + Math.sin(th) * rr * SQUASH,
          0.34,
          0.14,
          0.34
        );
      });
  });

  // Étoile centrale et trois planètes ; vitesses de Kepler adoucies.
  b.fixed('o', m, [sys[0], sys[1] - 0.15, sys[2]], [1.7, 1.7, 1.7], {
    tone: 1,
    glow: 0.9,
  });
  b.fixed('a', m, [sys[0], plateY + 0.6, sys[2]], [0.7, 0.18, 0.7], {});
  [0.8, 1.3, 0.95].forEach((size, k) => {
    b.cube(
      'o',
      m,
      (p, f) => {
        const rr = tracks(f, rMax, 1.7)[k];
        const th = f.time * OMEGA[k] + k * 2.3;
        setBox(
          p,
          sys[0] + Math.cos(th) * rr,
          plateY + 0.75 + size / 2,
          sys[2] + Math.sin(th) * rr * SQUASH,
          size,
          size,
          size
        );
      },
      { tone: 1, glow: k === 1 ? 0.45 : 0.25 }
    );
  });

  // Règle graduée des UA sur le bord avant du plateau : une graduation par repère de piste.
  const ticks = 22;
  for (let i = 0; i <= ticks; i += 1) {
    const major = i % 5 === 0;
    b.fixed(
      'a',
      m,
      [
        sys[0] - rMax + (i * rMax * 2) / ticks,
        plateY + 0.55 + (major ? 0.25 : 0),
        sys[2] + rMax * SQUASH + 1.1,
      ],
      [0.14, major ? 0.62 : 0.32, 0.14],
      {}
    );
  }
  corners(b, m, [sys[0], sys[1] + 0.2, sys[2]], rMax * 2 + 3, 7.4, 1.8);

  // Axe d'échelle : de petits cubes montent du plateau vers la spirale (changement d'ordre de grandeur).
  const top: [number, number, number] = compact
    ? [0, 6.4, -2]
    : [-1.5, 6.8, -3];
  for (let i = 0; i < 10; i += 1) {
    const t = (i + 1) / 11;
    b.fixed(
      'a',
      m,
      [
        sys[0] + (top[0] - sys[0]) * t,
        sys[1] + 1.3 + (top[1] - sys[1] - 1.8) * t,
        sys[2] + (top[2] - sys[2]) * t,
      ],
      [0.16, 0.16 + 0.3 * (i % 3 === 0 ? 1 : 0), 0.16],
      {}
    );
  }

  // Voisinage stellaire : spirale procédurale à deux bras, sous-ordonnée (pas une galaxie décor).
  const N = compact ? 170 : 220;
  const rr0 = compact ? 5.2 : 6.2;
  for (let i = 0; i < N; i += 1) {
    const arm = i % 2;
    const t = Math.floor(i / 2) / (N / 2);
    const r = 0.9 + rr0 * Math.pow(t, 0.85);
    const th0 =
      arm * Math.PI +
      4.6 * Math.pow(t, 0.75) +
      (hash(i * 3.1) - 0.5) * 0.45 * (0.3 + t);
    const lift = (hash(i * 5.7) - 0.5) * 0.9 * (1 - 0.7 * t);
    const star = hash(i * 2.9) > 0.9;
    const size = 0.3 + 0.28 * hash(i * 1.7);
    b.cube(
      star ? 'o' : hash(i * 9.3) > 0.78 ? 'a' : 'g',
      m,
      (p, f) => {
        const th = th0 + (f.time * 0.2) / Math.sqrt(r);
        setBox(
          p,
          top[0] + Math.cos(th) * r,
          top[1] + lift,
          top[2] + Math.sin(th) * r * SQUASH,
          size,
          size * 0.8,
          size
        );
      },
      star ? { tone: 1, glow: 0.6 } : {}
    );
  }
  for (let i = 0; i < 14; i += 1) {
    const th = hash(i * 4.3) * TAU;
    const rr = 1.3 * hash(i * 6.7);
    b.fixed(
      'o',
      m,
      [
        top[0] + Math.cos(th) * rr,
        top[1] + (hash(i * 8.1) - 0.5),
        top[2] + Math.sin(th) * rr,
      ],
      [0.42, 0.42, 0.42],
      { tone: 1, glow: 0.8 }
    );
  }
  corners(b, m, [top[0], top[1], top[2]], compact ? 14.5 : 17, 7.4, 1.8);

  // Monde en trois niveaux de détail (1K → 8K) : voxels de plus en plus fins, du plus grossier au plus lisse.
  const wy = floor + 2.3;
  const wx = compact ? 5.6 : 7.6;
  const wz = compact ? 8.6 : 10.4;
  const gap = compact ? 3.1 : 3.9;
  [
    [1.0, 1.0],
    [0.62, 2.0],
    [0.4, 3.0],
  ].forEach(([size, k], i) => {
    const cx = wx + (i - 1) * gap;
    voxelWorld(b, m, [cx, wy + i * 0.55, wz], 1.8, size, k * 7);
    b.fixed('g', m, [cx, floor + 0.3, wz], [2.2, 0.6, 2.2], {});
  });

  return {
    id: 'galaxy',
    extent: { w: W, h: H },
    view: { yaw: compact ? -0.22 : -0.3, pitch: compact ? 0.54 : 0.47 },
    g: b.g,
    a: b.a,
    o: b.o,
    anchors: [[sys[0], sys[1], sys[2]]],
  };
}

const cache: Array<SelectionScene | undefined> = [];

export function galaxyScene(compact: boolean = false): SelectionScene {
  const k = compact ? 1 : 0;
  return (cache[k] ??= build(compact));
}
