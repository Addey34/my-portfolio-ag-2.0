import { Group, ShaderMaterial } from 'three';
import { ball, box, disk, ease, gold, group, metal, ring } from './kit';
import { light, line, panel, type Point } from './planes';

const pi = Math.PI;

/**
 * Lettre de contact : le brouillon se plie, entre dans l'enveloppe, et le rabat
 * qui porte le monogramme se referme. Elle se rouvre avec le formulaire.
 */
export function letter() {
  const root = new Group();
  const shell = group(root, 0, -0.12);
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
  /**
   * `arrival` : avancement de l'arrivée dans la page (la lettre se plie sur la fin).
   * `draft` : formulaire ouvert, la lettre se déplie avec lui.
   * `snug` : cadre bas (1), où la lettre dépliée, deux fois plus haute, se réduit.
   * `opening` : ouverture choisie dans la vue 3D, prioritaire sur le formulaire.
   */
  const step = (
    t: number,
    animated: boolean,
    arrival: number,
    draft: boolean,
    snug: number,
    opening?: number
  ) => {
    const target = Number(draft);
    const delta = animated ? Math.min(0.1, Math.max(0, t - previous)) : 1;
    previous = t;
    openness +=
      Math.sign(target - openness) *
      Math.min(Math.abs(target - openness), delta * 1.25);
    const seat =
      opening === undefined
        ? Math.min(arrival, 1 - 0.47 * openness)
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
    shell.scale.setScalar(1 - 0.36 * snug * (1 - close));
    shell.position.y = -0.12 - (0.43 - 0.13 * snug) * (1 - close);
    traces.forEach((update) => update(animated ? (t * 0.39) % 1 : 0.54));
    cursor.scale.x = 0.62 + 0.38 * close;
    shell.rotation.y = animated ? 0.075 * Math.sin(0.82 * t) : 0;
  };
  return { root, step };
}
