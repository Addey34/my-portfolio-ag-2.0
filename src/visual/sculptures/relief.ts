import {
  BoxGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { box, disk, ease, gold, group, ink, metal, piece } from './kit';
import { light, panel, type Point } from './planes';

/**
 * Relief d'AIGen : un paysage en plans découpés, qui se forme depuis un nuage
 * de pixels, puis se décline.
 */
export function relief() {
  const root = new Group();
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
  const step = (t: number, animated: boolean) => {
    const cycle = t % 12;
    // Décliner le même relief sans charger de texture ou de modèle externe.
    const variant = Math.floor(t / 12) % 3;
    sky.uniforms.variant.value = variant;
    rack.rotation.y = 0.135 * Math.sin(t * 0.62);
    const p = animated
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
    slots.forEach((m, j) => m.color.set(p * 4 > j ? '#bd88ff' : '#362559'));
    // À temps fixe, les 288 pixels restent en place.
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
  return { root, step };
}
