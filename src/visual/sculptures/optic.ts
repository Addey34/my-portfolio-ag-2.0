import { Group, Mesh, ShaderMaterial } from 'three';
import {
  ball,
  box,
  disk,
  ease,
  gold,
  group,
  ink,
  joinDetails,
  metal,
  ring,
  silver,
} from './kit';
import { light, line, type Point } from './planes';

const pi = Math.PI;

/**
 * Optique de vérification : elle passe de page en page, repère un lien rompu,
 * puis constate sa réparation après plusieurs contrôles sains.
 */
export function optic() {
  const root = new Group();
  const brass = gold(),
    dark = ink(),
    steel = silver(),
    edge = metal('#78482c');
  const neutral = light('#8298b3');
  const states = [
    light('#52f7c7'),
    light('#ffb344'),
    light('#ff6831'),
    light('#67c8ff'),
  ];
  const pages = [-1, 0, 1].map((s) => {
    const page = group(
      root,
      s * 1.08,
      -0.57 - 0.16 * Math.abs(s),
      -Math.abs(s) * 0.27
    );
    page.rotation.z = -s * 0.18;
    page.rotation.y = -s * 0.18;
    box(page, brass, 1.31, 1.54, 0.088, 0, 0, 0, 0.065);
    box(page, dark, 1.266, 1.492, 0.071, 0, 0, 0.035, 0.057);
    for (let i = 0; i < 3; i++)
      disk(page, brass, 0.036, 0.014, -0.482 + i * 0.118, 0.607, 0.08);
    box(page, brass, 1.238, 0.017, 0.024, 0, 0.49, 0.078);
    box(page, metal('#34476a'), 1.03, 0.47, 0.02, 0, 0.132, 0.08);
    for (let i = 0; i < 3; i++)
      box(
        page,
        steel,
        0.95 - i * 0.124,
        0.026,
        0.018,
        -i * 0.062,
        -0.25 - i * 0.118,
        0.079
      );
    if (s < 0) {
      line(page, steel, [-0.5, -0.09], [0.5, 0.36], 0.107, 0.018);
      line(page, steel, [-0.5, 0.36], [0.5, -0.09], 0.107, 0.018);
    } else {
      for (let j = 0; j < 6; j++) {
        const h = 0.085 + 0.25 * (0.5 + 0.5 * Math.sin(j * 1.6));
        box(
          page,
          j === 4 ? brass : steel,
          0.098,
          h,
          0.025,
          j * 0.147 - 0.367,
          -0.055 + h / 2,
          0.116
        );
      }
    }
    joinDetails(page);
    return disk(page, neutral, 0.057, 0.024, 0.467, -0.575, 0.086);
  });
  const lens = group(root, 0, 0.22, 0.52);
  lens.name = 'optique';
  // Verre convexe à reflet mobile. Aucune capture de la scène ni seconde passe.
  const glass = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock: { value: 0 } },
    vertexShader: `varying vec3 v;varying vec3 n;
    void main(){vec4 eye=modelViewMatrix*vec4(position,1.);v=-eye.xyz;n=normalMatrix*normal;gl_Position=projectionMatrix*eye;}`,
    fragmentShader: `varying vec3 v;varying vec3 n;uniform float clock;
    void main(){
      vec3 normalView=normalize(n),look=normalize(v);
      float rim=pow(1.-max(0.,dot(look,normalView)),1.6);
      vec3 ray=reflect(-look,normalView);
      float gleam=smoothstep(.71,.95,ray.y+.28*ray.x)*smoothstep(.05,.42,ray.z);
      float sweep=1.-smoothstep(.0,.11,abs(ray.x-.39*ray.y-.65*sin(clock*.74)));
      gl_FragColor=vec4(mix(vec3(.015,.09,.19),vec3(.55,.89,1.),rim+.78*gleam+.22*sweep),.19+.44*gleam+.55*rim+.08*sweep);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const dome = ball(lens, glass, 0.795, 0, 0, 0.052);
  dome.scale.z = 0.31;
  const dial = group(lens, 0, 0, 0.102);
  for (let i = 0; i < 13; i++) {
    const a = pi * (0.18 + i * 0.052);
    const tick = box(
      dial,
      i % 3 === 0 ? brass : steel,
      i % 3 === 0 ? 0.073 : 0.038,
      0.015,
      0.013,
      0.719 * Math.cos(a),
      0.719 * Math.sin(a)
    );
    tick.rotation.z = a;
  }
  joinDetails(dial);
  for (const [r, b, z, m] of [
    [0.88, 0.073, -0.089, edge],
    [0.866, 0.067, 0.017, brass],
    [0.795, 0.022, 0.035, steel],
    [0.93, 0.014, -0.044, brass],
  ] as const)
    ring(lens, m, r, b, 0, 0, z);
  ring(lens, light('#cef6ff'), 0.737, 0.015, 0, 0, 0.112, 0.88).rotation.z =
    0.62;
  ring(lens, light('#77cdff'), 0.746, 0.009, 0, 0, 0.107, 0.52).rotation.z =
    3.37;
  const badge = group(lens, 0, -0.055, 0.195);
  badge.rotation.z = 0.51;
  const halves = [-1, 1].map((s) => {
    const half = group(badge);
    half.rotation.x = s * 0.38;
    ring(half, states[2], 0.126, 0.041, s * 0.34, 0, 0, pi).rotation.z =
      (-s * pi) / 2;
    for (const sign of [-1, 1])
      box(
        half,
        states[2],
        0.262,
        0.082,
        0.075,
        s * 0.22,
        sign * 0.126,
        0,
        0.036
      );
    ring(half, states[2], 0.126, 0.041, s * 0.1, 0, 0, pi).rotation.z =
      (s * pi) / 2;
    return half;
  });
  const breakMark = group(badge);
  breakMark.name = 'rupture';
  for (const side of [-1, 1])
    for (const x of [-1, 0, 1])
      line(
        breakMark,
        states[1],
        [x * 0.076, side * 0.19],
        [x * 0.148, side * 0.295],
        0.018,
        0.032
      );
  const arm = group(root, 0, 0, 0.16);
  const pivot: Point = [-1.11, -0.33];
  /** Longueur d'un segment : plus long, le coude irait vers le texte. */
  const reach = 1.2;
  const joint = () => {
    const j = group(arm);
    disk(j, brass, 0.177, 0.13);
    disk(j, edge, 0.131, 0.075, 0, 0, 0.08);
    ring(j, steel, 0.108, 0.013, 0, 0, 0.126);
    disk(j, brass, 0.079, 0.04, 0, 0, 0.133);
    line(j, dark, [-0.039, -0.04], [0.039, 0.04], 0.158, 0.02);
    return j;
  };
  const first = joint(),
    elbow = joint(),
    end = joint();
  first.position.set(...pivot, 0);
  const segments = [0, 1].map(() => {
    const g = group(arm);
    box(g, brass, reach, 0.242, 0.09, 0, 0, -0.098, 0.041);
    box(g, dark, reach - 0.035, 0.199, 0.091, 0, 0, -0.062, 0.037);
    box(g, steel, reach * 0.51, 0.022, 0.025, 0, 0, 0);
    return g;
  });
  const history = Array.from({ length: 18 }, (_, i) =>
    disk(
      lens,
      neutral,
      0.024,
      0.013,
      0.865 * Math.sin((i - 8.5) * 0.083),
      -0.865 * Math.cos((i - 8.5) * 0.083),
      0.093
    )
  );
  const step = (t: number, animated: boolean) => {
    glass.uniforms.clock.value = t;
    const cycle = animated ? t % 15 : 5;
    const slide = (a: number) => ease((cycle - a) / 1.28);
    const x =
      -0.82 +
      0.82 * slide(1) +
      0.82 * slide(6) -
      0.82 * slide(8.5) -
      0.82 * slide(13.7);
    const status =
      cycle < 2 ? -1 : cycle < 3 ? 1 : cycle < 9.78 ? 2 : cycle < 11 ? 3 : 0;
    lens.position.set(
      x,
      0.33 +
        0.12 * Math.cos(x * 3) -
        0.082 * Math.sin(pi * ease((cycle - 8.5) / 2.5)),
      0.52
    );
    const center = Math.abs(x) < 0.51;
    const tone = center ? (states[status] ?? neutral) : states[0];
    pages.forEach((p, i) => {
      p.material =
        i === 1
          ? (states[status] ?? neutral)
          : i === 0 || cycle > 7.3
            ? states[0]
            : neutral;
    });
    // Le lien se ressoude seulement après le dernier contrôle sain.
    const broken = center && status > 0;
    const gap =
      ease((cycle - 2) / 0.36) *
      (1 - ease((cycle - 11) / 0.44)) *
      ease((0.58 - Math.abs(x)) / 0.28);
    badge.scale.setScalar(1 - 0.27 * Math.sin(pi * ease(Math.abs(x) / 0.82)));
    breakMark.visible = broken;
    halves.forEach((g, i) => {
      g.position.x = (i ? 1 : -1) * (0.143 * gap - 0.025 * (1 - gap));
      g.rotation.z = (i ? 1 : -1) * gap * 0.142;
      for (const m of g.children) if (m instanceof Mesh) m.material = tone;
    });
    history.forEach((m, i) => {
      const sample = cycle * 1.25 > i ? i < 3 || i > 12 : undefined;
      m.material =
        sample === undefined ? neutral : sample ? states[0] : states[2];
    });
    // Cinématique inverse à deux segments égaux.
    const target: Point = [x - 0.57, lens.position.y + 0.67];
    const dx = target[0] - pivot[0],
      dy = target[1] - pivot[1],
      d = Math.hypot(dx, dy);
    const a = Math.atan2(dy, dx) + Math.acos(d / (2 * reach));
    const mid: Point = [
      pivot[0] + reach * Math.cos(a),
      pivot[1] + reach * Math.sin(a),
    ];
    elbow.position.set(...mid, 0);
    elbow.rotation.z = a * 1.2;
    end.position.set(...target, 0);
    const path = [pivot, mid, target];
    segments.forEach((g, i) => {
      const [x0, y0] = path[i],
        [x1, y1] = path[i + 1];
      g.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
      g.rotation.z = Math.atan2(y1 - y0, x1 - x0);
    });
  };
  return { root, step };
}
