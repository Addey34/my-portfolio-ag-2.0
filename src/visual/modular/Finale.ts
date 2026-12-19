import {
  Group,
  Mesh,
  InstancedMesh,
  BoxGeometry,
  Color,
  Vector3,
  Matrix4,
  PlaneGeometry,
  Shape,
  ExtrudeGeometry,
  MeshBasicMaterial,
  ShaderMaterial,
  type Material,
} from 'three';
import { sculpturePresence } from './grounding';
import {
  group,
  piece,
  joinDetails,
  metal,
  gold,
  ink,
  silver,
  ball,
  box,
  disk,
  ring,
  ease,
} from './ProjectForms';
import { runResult, type RunSlot } from './aigen/model';
import type { DiagFrame } from './siteguardian/model';

const pi = Math.PI;
type Point = [number, number];
type Tick = (
  t: number,
  animated: boolean,
  seat: number,
  run?: readonly RunSlot[],
  diag?: DiagFrame,
  opening?: number
) => void;
function panel(
  g: Group,
  m: Material,
  pts: Point[],
  z: number,
  depth = 0.035,
  bevel = 0.006
) {
  const outline = new Shape();
  pts.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
  outline.closePath();
  return piece(
    g,
    new ExtrudeGeometry(outline, {
      depth,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
    }),
    m,
    0,
    0,
    z
  );
}
function line(g: Group, m: Material, a: Point, b: Point, z: number, r = 0.014) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  const bar = box(
    g,
    m,
    Math.hypot(dx, dy) + r,
    r,
    r,
    a[0] + dx / 2,
    a[1] + dy / 2,
    z,
    r * 0.35
  );
  bar.rotation.z = Math.atan2(dy, dx);
  return bar;
}
function light(color: string) {
  return new MeshBasicMaterial({ color, toneMapped: false });
}

// Un paysage en plans découpés. La file du laboratoire pilote la formation des plans.
function reveal(root: Group): Tick {
  const brass = gold(),
    dark = ink();
  const rack = group(root, 0.18, 0);
  box(rack, brass, 2.85, 3.18, 0.19, 0, 0, -0.17, 0.085);
  box(rack, dark, 2.79, 3.12, 0.19, 0, 0, -0.145, 0.079);
  for (const side of [-1, 1]) {
    const x = side * 1.32;
    for (const y of [-1.4, 1.47]) disk(rack, brass, 0.036, 0.018, x, y, -0.012);
  }
  const sky = new ShaderMaterial({
    uniforms: { progress: { value: 1 }, variant: { value: 0 } },
    vertexShader: `varying vec2 p;
 void main(){p=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;uniform float progress; uniform float variant;
 void main(){
 float d=distance(p,variant<.5?vec2(.65,.713):variant<1.5?vec2(.28,.79):vec2(.79,.81));
 vec3 base=mix(vec3(.94,.24,.31),vec3(.043,.024,.145),smoothstep(.42,1.,p.y));
 base+=vec3(.65,.22,.07)*exp(-d*6.);
 base=mix(base,vec3(1.,.51,.19)+.25*(.84-p.y),1.-smoothstep(.148,.151,d));
 if(variant>.5)base=mix(base,base.bgr,variant<1.5?.87:.42);
 float cloud=sin(28.*p.x+sin(p.y*27.))+sin(19.*p.x-5.*p.y)+sin(43.*p.x+p.y*72.);
 float mist=exp(-abs(p.y-.672-.018*cloud)*60.)+.53*exp(-abs(p.y-.79-.009*cloud)*110.);
 base+=vec3(.39,.17,.12)*mist*smoothstep(.115,.19,d);
 vec2 star=p*vec2(67.,53.);
 float seed=fract(sin(dot(floor(star),vec2(41.7,87.3)))*1531.);
 base+=vec3(.68,.49,.32)*step(.972,seed)*(1.-smoothstep(.0,.24,length(fract(star)-.5)))*smoothstep(.72,.93,p.y);
 float scan=step(.992,fract(p.y*102.));
 gl_FragColor=vec4(mix(vec3(.009,.015,.04),base,progress)*(1.-scan*.17),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  piece(rack, new PlaneGeometry(2.69, 2.76), sky, 0, 0.125, -0.036);
  const layers: Group[] = [];
  const noise = (j: number) =>
    Math.sin(j * 78.23) * 0.5 +
    Math.sin(j * 3.71) * 0.3 +
    Math.sin(j * 13.9) * 0.2;
  const palette = [
    '#cd7194',
    '#9d579d',
    '#75439d',
    '#542d85',
    '#362969',
    '#231b4c',
    '#191335',
  ];
  const widths = 86;
  for (let i = 0; i < 7; i++) {
    const layer = group(rack, 0, 0, 0.086 * i);
    layers.push(layer);
    const ridge: Point[] = [];
    for (let j = 0; j <= widths; j++) {
      const x = (j / widths - 0.5) * 2.68;
      const y =
        i === 2
          ? 0.77 - Math.abs(x - 0.36) * 0.84 + 0.03 * noise(j)
          : 0.34 -
            i * 0.192 +
            0.167 * Math.sin(x * 3 + i * 1.52) +
            0.052 * noise(j + i * 33) +
            (i > 3 ? 0.22 * Math.abs(x) : 0);
      ridge.push([x, Math.max(-1.21, y)]);
    }
    // La brume se concentre au pied de chaque crête, dans sa profondeur propre.
    const mountain = new ShaderMaterial({
      uniforms: { tone: { value: new Color(palette[i]) }, rank: { value: i } },
      vertexShader: `varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform vec3 tone; uniform float rank; varying vec2 p;
      void main(){
       float valley=sin(p.x*3.+rank*1.52)*.155;
       float height=p.y+rank*.192-valley;
       float mist=1.-smoothstep(.028,.39,height);
       float facet=fract(3.2*p.x+1.6*abs(p.x-.36)*p.y+.17*sin(p.x*19.+p.y*11.)+.047*cos(p.x*63.-p.y*16.));
       vec3 shade=tone*(.83+.21*facet);
       vec3 air=vec3(.54,.18,.35)*pow(1.-rank*.137,1.45);
       gl_FragColor=vec4(shade+air*mist,1.);
       #include <tonemapping_fragment>
       #include <colorspace_fragment>
      }`,
    });
    panel(layer, mountain, [[-1.34, -1.23], ...ridge, [1.34, -1.23]], 0);
    if (i === 2) {
      panel(
        layer,
        light('#ffb491'),
        [
          [0.36, 0.79],
          [0.77, 0.4],
          [0.59, 0.48],
          [0.78, 0.23],
          [0.44, 0.52],
          [0.46, 0.39],
          [0.29, 0.55],
          [0.08, 0.38],
        ],
        0.043
      );
      panel(
        layer,
        light('#512c84'),
        [
          [0.35, 0.76],
          [0.21, 0.38],
          [-0.66, -0.32],
          [-0.14, 0.28],
        ],
        0.049
      );
      panel(
        layer,
        light('#ffe0bd'),
        [
          [0.36, 0.79],
          [0.28, 0.6],
          [0.14, 0.49],
          [0.15, 0.42],
          [-0.08, 0.39],
        ],
        0.052
      );
    }
  }
  const near = layers[6],
    pine = light('#130e2c');
  // Un seul contour continu ancre les sapins au premier plan.
  const forest: Point[] = [[-1.34, -1.23]];
  for (let i = 0; i < 23; i++) {
    const x = -1.265 + i * 0.115,
      y = -1.06 + 0.23 * Math.abs(x) + 0.075 * noise(i);
    const h =
      0.14 +
      (0.53 + 0.26 * noise(i + 9)) * Math.pow(Math.abs(x) / 1.27, 1.9) +
      0.09 * noise(i);
    const w = 0.033 + 0.019 * noise(i + 32);
    forest.push([x - 0.056, y], [x - 0.009, y], [x - 0.009, y + 0.041]);
    for (let j = 0; j < 4; j++) {
      const r = w * (1 - 0.18 * j),
        v = y + 0.049 + h * j * 0.205;
      forest.push([x - r, v], [x - r * 0.39, v + 0.15 * h]);
    }
    forest.push([x, y + 0.05 + h]);
    for (let j = 3; j >= 0; j--) {
      const r = w * (1 - 0.18 * j),
        v = y + 0.049 + h * j * 0.205;
      forest.push([x + r * 0.39, v + 0.15 * h], [x + r, v]);
    }
    forest.push([x + 0.009, y + 0.041], [x + 0.009, y], [x + 0.056, y]);
  }
  forest.push([1.34, -1.23]);
  panel(near, pine, forest, 0.056, 0.02, 0.001);
  const slots = Array.from({ length: 4 }, (_, j) => {
    const x = (j - 1.5) * 0.57;
    box(rack, brass, 0.48, 0.13, 0.09, x, -1.407, 0);
    const lamp = light('#917fff');
    box(rack, lamp, 0.35, 0.05, 0.024, x, -1.407, 0.055);
    return lamp;
  });
  const count = 288;
  const pixels = new InstancedMesh(
    new BoxGeometry(),
    metal('#b6a8ce', 0.32, 0.44),
    count
  );
  pixels.name = 'pixels';
  pixels.frustumCulled = false;
  rack.add(pixels);
  const samples = Array.from({ length: count }, (_, i) => {
    const h = i % 24,
      col = Math.floor(i / 24);
    pixels.setColorAt(
      i,
      new Color(
        ['#986aff', '#6333b1', '#ff87cc', '#8062ff', '#42caff'][
          (i * 7 + h * 2 + col) % 5
        ]
      )
    );
    return {
      x: -1.31 + col * 0.088,
      y: -1.149 + h * 0.111,
      phase: Math.abs(noise(i * 19)),
      d: 0.29 + 0.26 * noise(i),
    };
  });
  const matrix = new Matrix4(),
    dimensions = new Vector3();
  let lastTime = -1,
    lastProgress = -1;
  return (t, animated, _seat, run) => {
    const cycle = t % 12;
    // Décliner le même relief sans charger de texture ou de modèle externe.
    const variant = run
      ? Math.max(0, run.filter((slot) => slot.s !== -1).length - 1) % 3
      : Math.floor(t / 12) % 3;
    sky.uniforms.variant.value = variant;
    rack.rotation.y = 0.135 * Math.sin(t * 0.62);
    const p = run
      ? runResult(run)
      : animated
        ? 0.38 + 0.62 * ease(cycle / 4) * (1 - ease((cycle - 10) / 2))
        : 1;
    sky.uniforms.progress.value = ease(p * 1.5);
    layers.forEach((g, i) => {
      const k = ease((p - i * 0.073) * 1.8);
      g.scale.x = variant === 1 || (variant === 2 && i % 2 === 1) ? -1 : 1;
      g.visible = k > 0;
      g.scale.y = k;
      g.position.y = -1.23 * (1 - k);
    });
    slots.forEach((m, j) => {
      const s = run?.[j]?.s;
      m.color.set(
        s === undefined
          ? p * 4 > j
            ? '#bd88ff'
            : '#362559'
          : s === 2
            ? '#4decdd'
            : s === 1
              ? '#ffd27d'
              : s === 3
                ? '#ff466e'
                : s === 4
                  ? '#aab0bc'
                  : '#333452'
      );
    });
    // À temps fixe, les témoins peuvent changer sans déplacer les 288 pixels.
    if (t === lastTime && p === lastProgress) return;
    lastTime = t;
    lastProgress = p;
    samples.forEach(({ x, y, phase, d }, i) => {
      const pull = ease((p - 0.43 * phase) * 1.8);
      const scatter =
        (1 - pull) * 0.55 + 0.58 * phase ** 3 + 0.052 * Math.sin(t * 1.8 + i);
      const size =
        0.0001 +
        0.091 *
          (1 - 0.46 * scatter) *
          ease(
            (-0.48 -
              x -
              phase * 0.6 +
              0.23 * Math.cos(y * 3.1) +
              0.53 * (1 - p)) *
              2.7
          );
      matrix
        .makeRotationY(scatter * (0.64 * Math.sin(t * 0.92 + i) + 0.4))
        .scale(dimensions.set(size, size, size * (1 + phase)));
      matrix.setPosition(
        x - scatter,
        y + scatter * 0.27 * Math.cos(i),
        0.515 + d * 0.54 + scatter * 0.32
      );
      pixels.setMatrixAt(i, matrix);
    });
    pixels.instanceMatrix.needsUpdate = true;
  };
}

// L’optique se déplace sur les pages témoins. Seul le panneau central représente le service du laboratoire.
function watch(root: Group): Tick {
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
  const segments = [1.43, 1.25].map((length) => {
    const g = group(arm);
    box(g, brass, length, 0.242, 0.09, 0, 0, -0.098, 0.041);
    box(g, dark, length - 0.035, 0.199, 0.091, 0, 0, -0.062, 0.037);
    box(g, steel, length * 0.51, 0.022, 0.025, 0, 0, 0);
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
  return (t, animated, _seat, _run, diag) => {
    glass.uniforms.clock.value = t;
    const cycle = animated ? t % 15 : 5;
    const slide = (a: number) => ease((cycle - a) / 1.28);
    const x = diag
      ? 0
      : -0.82 +
        0.82 * slide(1) +
        0.82 * slide(6) -
        0.82 * slide(8.5) -
        0.82 * slide(13.7);
    const status =
      diag?.s ??
      (cycle < 2 ? -1 : cycle < 3 ? 1 : cycle < 9.78 ? 2 : cycle < 11 ? 3 : 0);
    lens.position.set(
      x,
      0.33 +
        0.12 * Math.cos(x * 3) -
        0.082 * Math.sin(pi * ease((cycle - 8.5) / 2.5)),
      0.52
    );
    const center = Math.abs(x) < 0.51;
    const tone = center
      ? (states[status] ?? neutral)
      : diag
        ? neutral
        : states[0];
    pages.forEach((p, i) => {
      p.material =
        i === 1
          ? (states[status] ?? neutral)
          : !diag && (i === 0 || cycle > 7.3)
            ? states[0]
            : neutral;
    });
    // Le lien se ressoude seulement après le dernier contrôle sain.
    const broken = center && (status > 0 || diag?.active === true);
    const gap = diag
      ? Number(broken)
      : ease((cycle - 2) / 0.36) *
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
      const sample = diag
        ? diag.hist[i]
        : cycle * 1.25 > i
          ? Number(i < 3 || i > 12)
          : undefined;
      m.material =
        sample === undefined ? neutral : sample ? states[0] : states[2];
    });
    // Cinématique inverse à deux bras de longueur fixe.
    const target: Point = [x - 0.57, lens.position.y + 0.67];
    const dx = target[0] - pivot[0],
      dy = target[1] - pivot[1],
      d = Math.hypot(dx, dy);
    const a =
      Math.atan2(dy, dx) +
      Math.acos((d * d + 1.43 ** 2 - 1.25 ** 2) / (2 * d * 1.43));
    const mid: Point = [
      pivot[0] + 1.43 * Math.cos(a),
      pivot[1] + 1.43 * Math.sin(a),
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
}

// Le monogramme fait partie des pistes du rabat. Aucun élément rapporté au centre.
function letter(root: Group): Tick {
  const shell = group(root, 0, -0.12);
  const draft =
    typeof document === 'undefined'
      ? null
      : document.querySelector<HTMLDetailsElement>(
          '#contact .contact__disclosure'
        );
  let openness = 0,
    previous = 0;
  const blue = metal('#172a49', 0.48, 0.36),
    mid = metal('#254268', 0.51, 0.35),
    golden = gold(),
    ice = light('#a3efff');
  box(shell, blue, 3.54, 2.18, 0.143, 0, 0, -0.141, 0.071);
  const paper = group(shell);
  paper.name = 'brouillon';
  for (let i = 0; i < 4; i++) {
    box(
      paper,
      blue,
      1.98 - 0.19 * i,
      0.035,
      0.01,
      -0.33 - 0.095 * i,
      0.69 - i * 0.15,
      0.006
    );
  }
  for (const s of [-1, 1]) {
    box(paper, golden, 0.026, 0.55, 0.014, 1.39 * s, 0.49, 0.004);
  }
  box(
    paper,
    metal('#9eb3cd', 0.25, 0.58),
    3.12,
    1.81,
    0.041,
    0,
    0,
    -0.028,
    0.034
  );
  const header = group(paper, 0, 0.898, -0.024);
  box(
    header,
    metal('#93accd', 0.24, 0.55),
    3.12,
    0.54,
    0.037,
    0,
    0.27,
    0,
    0.02
  );
  for (let i = 0; i < 3; i++)
    box(
      header,
      blue,
      1.62 - i * 0.24,
      0.021,
      0.01,
      -0.54 - i * 0.12,
      0.391 - 0.103 * i,
      0.026
    );
  for (let i = 0; i < 9; i++)
    box(
      header,
      blue,
      0.024,
      0.17 + 0.08 * Math.sin(i),
      0.012,
      0.73 + i * 0.074,
      0.288,
      0.025
    );
  for (const s of [-1, 1]) {
    panel(
      shell,
      mid,
      [
        [1.76 * s, 1.077],
        [1.76 * s, -1.07],
        [-0.045, -0.22],
      ],
      0.042
    );
    line(shell, golden, [1.76 * s, 1.077], [0, -0.22], 0.091, 0.021);
  }
  panel(
    shell,
    blue,
    [
      [-1.765, -1.072],
      [0, 0.124],
      [1.765, -1.072],
    ],
    0.095
  );
  const flap = group(shell, 0, 1.076, 0.164);
  flap.name = 'rabat';
  panel(
    flap,
    new ShaderMaterial({
      vertexShader: `varying vec2 p;
    void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;
    void main(){
      float line=abs(p.x)-p.y*.98;
      float rib=pow(.5+.5*cos(line*86.),5.);
      float stripe=1.-smoothstep(.0,.48,abs(p.x+p.y*.4+.68));
      vec3 base=mix(vec3(.006,.013,.039),vec3(.039,.084,.162),smoothstep(.4,1.85,line));
      base+=vec3(.014,.028,.052)*(stripe+rib*smoothstep(.72,1.46,line));
      gl_FragColor=vec4(base,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
    [
      [-1.765, 0],
      [1.765, 0],
      [0.31, -1.319],
      [-0.31, -1.319],
    ],
    0,
    0.055
  );
  for (const s of [-1, 1]) {
    line(shell, golden, [1.75 * s, -1.068], [0, 0.116], 0.148, 0.015);
    line(flap, golden, [1.757 * s, -0.013], [0.31 * s, -1.32], 0.068, 0.022);
    line(flap, ice, [1.54 * s, -0.075], [0.66 * s, -0.878], 0.074, 0.012);
    line(flap, ice, [0.66 * s, -0.878], [0.48 * s, -0.878], 0.074, 0.012);
    disk(flap, ice, 0.03, 0.016, 0.48 * s, -0.878, 0.075);
    for (let k = 0; k < 3; k++) {
      const x = (1.61 - k * 0.073) * s;
      line(
        shell,
        k === 0 ? ice : golden,
        [x, -0.73],
        [x, -0.47 + k * 0.103],
        0.102,
        0.017
      );
      disk(shell, ice, 0.021, 0.016, x, -0.47 + k * 0.103, 0.11);
    }
  }
  line(flap, golden, [-0.31, -1.32], [0.31, -1.32], 0.066, 0.022);
  const logo = group(flap, 0, -0.858, 0.105);
  logo.name = 'AG';
  line(logo, ice, [-0.39, -0.175], [-0.215, 0.195], 0, 0.052);
  line(logo, ice, [-0.215, 0.195], [-0.051, -0.175], 0, 0.052);
  line(logo, ice, [-0.324, -0.062], [-0.102, -0.062], 0, 0.043);
  ring(logo, ice, 0.179, 0.026, 0.172, 0.012, 0, pi * 1.76).rotation.z = 0.73;
  line(logo, ice, [0.19, -0.01], [0.35, -0.01], 0, 0.051);
  const traces = [-1, 1].map((s) => {
    const route: Point[] = [
      [1.36 * s, -0.94],
      [0.79 * s, -0.94],
      [0.55 * s, -0.7],
      [0.27 * s, -0.7],
    ];
    for (let i = 1; i < route.length; i++)
      line(shell, golden, route[i - 1], route[i], 0.16, 0.013);
    disk(shell, ice, 0.027, 0.014, 0.27 * s, -0.7, 0.164);
    const pulse = ball(shell, ice, 0.038);
    return (p: number) => {
      const u = p * 3,
        j = Math.floor(u) % 3,
        a = route[j],
        b = route[j + 1];
      pulse.position.set(
        a[0] + (b[0] - a[0]) * (u - j),
        a[1] + (b[1] - a[1]) * (u - j),
        0.17
      );
      pulse.scale.setScalar(0.32 + 0.68 * Math.sin(pi * p));
    };
  });
  const cursor = box(shell, ice, 0.255, 0.03, 0.021, 0, -0.7, 0.154);
  logo.scale.setScalar(1.09);
  return (t, animated, seat, _run, _diag, opening) => {
    // Hors exploration, seul l’état ouvert du formulaire pilote la lettre.
    const target = Number(draft?.open ?? false);
    const delta = animated ? Math.min(0.1, Math.max(0, t - previous)) : 1;
    previous = t;
    openness +=
      Math.sign(target - openness) *
      Math.min(Math.abs(target - openness), delta * 1.25);
    seat =
      opening === undefined
        ? Math.min(seat, 1 - 0.47 * openness)
        : 1 - 0.47 * opening;
    const fold = ease((seat - 0.53) / 0.15),
      insert = ease((seat - 0.62) / 0.18),
      close = ease((seat - 0.795) / 0.205);
    header.rotation.x = pi * fold;
    header.position.z = -0.024 + 0.041 * fold;
    flap.position.z = -0.105 + 0.269 * ease((close - 0.18) / 0.5);
    paper.position.y = 0.69 * (1 - insert);
    flap.rotation.x = -pi * (1 - close);
    logo.visible = close > 0.52;
    // Une lettre déployée doit laisser la barre de navigation libre en portrait.
    const extra =
      typeof window !== 'undefined' && window.innerWidth < window.innerHeight
        ? 1 - close
        : 0;
    shell.scale.setScalar(1 - 0.12 * extra);
    shell.position.y = -0.12 - 0.43 * (1 - close) - 0.075 * extra;
    traces.forEach((update) => update(animated ? (t * 0.39) % 1 : 0.54));
    cursor.scale.x = 0.62 + 0.38 * close;
    shell.rotation.y = animated ? 0.075 * Math.sin(0.82 * t) : 0;
  };
}

export class Finale {
  presence = 1;
  readonly stage: Group;
  private scenes = new Map<number, { root: Group; step: Tick }>();
  constructor(anchor: Group) {
    this.stage = group(anchor);
    this.stage.visible = false;
  }
  // Construire la pièce suivante à l'arrêt sans la rendre visible avant le raccord.
  prepare(id: 0 | 1 | 2) {
    let scene = this.scenes.get(id);
    if (!scene) {
      const root = group(this.stage);
      root.visible = false;
      root.name = ['aigen-relief', 'siteguardian-optique', 'contact-signal'][
        id
      ];
      const step = [reveal, watch, letter][id](root);
      root.traverse((n) => (n.userData.duoPrototype = true));
      scene = { root, step };
      this.scenes.set(id, scene);
    }
    return scene;
  }
  show(
    dep3: number,
    dep4: number,
    dep5: number,
    t: number,
    animated: boolean,
    pixels: number,
    unit: number,
    yaw: number,
    pitch: number,
    run?: readonly RunSlot[],
    diag?: DiagFrame,
    opening?: number
  ) {
    const stage = this.stage;
    stage.position.x = 0;
    stage.visible = dep3 >= 0.5 && unit > 0;
    if (!stage.visible) return false;
    const id = dep5 >= 0.5 ? 2 : dep4 >= 0.5 ? 1 : 0;
    const k =
      id === 0
        ? Math.min(dep3 * 2 - 1, 1 - dep4 * 2)
        : id === 1
          ? Math.min(dep4 * 2 - 1, 1 - dep5 * 2)
          : (dep5 - 0.5) * 4;
    const scene = this.prepare(id);
    for (const child of stage.children) child.visible = child === scene.root;
    const portrait =
      typeof window !== 'undefined' && window.innerWidth < window.innerHeight;
    this.presence = sculpturePresence(k);
    stage.scale.setScalar(
      (pixels * this.presence) / (unit * [3.8, portrait ? 4.6 : 4.04, 3.97][id])
    );
    stage.rotation.set(
      0.055 + pitch,
      (id === 0 ? -0.36 : -0.18) + yaw + 0.041 * Math.sin(0.53 * t),
      id === 2 ? -0.068 : 0
    );
    stage.position.y = id === 1 ? (portrait ? 0.4 : 0.31) * stage.scale.y : 0;
    // La loupe déplie une copie visuelle de la lettre sans modifier le formulaire.
    scene.step(t, animated, dep5, run, diag, opening);
    return true;
  }
  dispose() {
    this.stage.traverse((n) => {
      if (n instanceof InstancedMesh) n.dispose();
      if (n instanceof Mesh) {
        n.geometry.dispose();
        n.material.dispose();
      }
    });
    this.stage.removeFromParent();
  }
}
