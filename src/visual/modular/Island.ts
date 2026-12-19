import {
  Group,
  Vector3,
  Shape,
  Path,
  ExtrudeGeometry,
  CylinderGeometry,
  ShaderMaterial,
  DoubleSide,
  PlaneGeometry,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  group,
  piece,
  metal,
  gold,
  ink,
  silver,
  ball,
  box,
  ease,
} from './ProjectForms';

const pi = Math.PI,
  tau = 2 * pi;
const tones = ['#00cee4', '#ffa431', '#ff347a'];

function roller(
  g: Group,
  m: Material,
  x: number,
  y: number,
  z: number,
  r: number,
  w: number
) {
  const mesh = piece(g, new CylinderGeometry(r, r, w, 36), m, x, y, z);
  mesh.rotation.z = pi / 2;
  return mesh;
}

// Le profil de denture est partagé par les deux roues d'un même engrenage.
function cog(
  g: Group,
  brass: Material,
  x: number,
  y: number,
  z: number,
  n: number
) {
  const wheel = group(g, x, y, z);
  const shape = new Shape(),
    r = n * 0.022;
  for (let j = 0; j < n * 4; j++) {
    const a = (tau * (Math.floor(j / 4) + [0, 0.21, 0.53, 0.74][j % 4])) / n;
    const d = r + (j % 4 === 1 || j % 4 === 2 ? 0.025 : -0.025);
    const u = d * Math.cos(a),
      v = d * Math.sin(a);
    if (!j) shape.moveTo(u, v);
    else shape.lineTo(u, v);
  }
  shape.closePath();
  for (let j = 0; j < 6; j++) {
    const a = (j * pi) / 3 + 0.1,
      b = ((j + 1) * pi) / 3 - 0.1,
      h = new Path();
    h.absarc(0, 0, r * 0.72, a, b, false);
    h.absarc(0, 0, r * 0.29, b, a, true);
    h.closePath();
    shape.holes.push(h);
  }
  piece(
    wheel,
    new ExtrudeGeometry(shape, {
      depth: 0.065,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
      curveSegments: 12,
    }),
    brass,
    -0.032,
    0,
    0
  ).rotation.y = pi / 2;
  roller(wheel, brass, 0, 0, 0, r * 0.23, 0.165);
  roller(wheel, ink(), 0, 0, 0, r * 0.14, 0.18);
  return wheel;
}

// Une seule étoffe courbe. Le motif, la trame et les signaux suivent les mêmes coordonnées.
function textile(parent: Group) {
  const plane = new PlaneGeometry(2.26, 1, 1, 40);
  const pos = plane.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const d = (0.5 - pos.getY(i)) * 1.13;
    const a = Math.min(pi / 2, d / 0.191);
    pos.setY(
      i,
      -0.89 + 0.191 * Math.cos(a) - Math.max(0, d - (0.191 * pi) / 2)
    );
    pos.setZ(i, 0.86 + 0.191 * Math.sin(a) + 0.045 * d * d);
  }
  plane.computeVertexNormals();
  const inputs = { clock: { value: 0 }, mode: { value: new Vector3(1, 0, 0) } };
  const shader = new ShaderMaterial({
    side: DoubleSide,
    uniforms: inputs,
    vertexShader: `varying vec2 p;
 void main(){p=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;
 uniform vec3 mode;
 uniform float clock;
 void main(){
 vec2 q=vec2(p.x,1.-p.y-clock*.061);
 float x=q.x*9.;
 float y=q.y*5.;
 float lane=floor(x);
 float wave=sin(x*1.34+y*1.18)*.47;
 float rhythm=mod(lane,3.)*.52;
 float branch=abs(x-4.5)*.38+abs(fract(x*.5)-.5)*.22;
 float path=y+dot(mode,vec3(wave,rhythm,branch));
 float stripe=mod(floor(path*1.18)+floor(lane/3.),3.);
 vec3 cyan=vec3(.01,.58,.73), amber=vec3(1.,.44,.038), pink=vec3(.92,.032,.21);
 vec3 c=stripe<1.?cyan:(stripe<2.?amber:pink);
 float across=abs(fract(path*1.18)-.5);
 float track=1.-smoothstep(.032,.086,across);
 float pin=1.-smoothstep(.07,.15,length(vec2(fract(x)-.5,across)));
 float signal=pow(max(0.,cos(path*3.351-clock*2.2)),10.);
 vec2 weave=fract(q*vec2(36.,21.))-.5;
 float thread=1.-.56*smoothstep(.22,.51,max(abs(weave.x),abs(weave.y)));
 vec3 outColor=c*(.24+.32*signal)*thread+vec3(1.,.65,.21)*(track*.62+pin*(.7+signal));
 if(abs(p.x-.5)>.476||p.y<.027)outColor=vec3(1.,.55,.14)*thread;
 gl_FragColor=vec4(outColor*(.74+.26*p.y),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const cloth = piece(parent, plane, shader);
  cloth.name = 'tissu';
  return inputs;
}

export function loom() {
  const root = new Group(),
    frame = group(root, 0, 0.15);
  const brass = gold(),
    dark = ink(),
    steel = silver(),
    bronze = metal('#98552c', 0.68);
  // Les deux flancs ajourés laissent lire les fils à travers le bâti.
  const outline = new Shape();
  outline.moveTo(-1.04, -1.23);
  outline.lineTo(-1.04, 1.4);
  outline.quadraticCurveTo(-0.78, 1.86, -0.52, 1.42);
  outline.lineTo(0.98, -0.53);
  outline.quadraticCurveTo(1.33, -1.19, 0.86, -1.25);
  outline.closePath();
  const hole = new Path();
  hole.moveTo(-0.78, -0.98);
  hole.lineTo(0.89, -0.98);
  hole.lineTo(-0.78, 1.19);
  hole.closePath();
  outline.holes.push(hole);
  const rim = new ExtrudeGeometry(outline, {
    depth: 0.1,
    bevelThickness: 0.025,
    bevelSize: 0.032,
    bevelSegments: 3,
  });
  for (const s of [-1, 1]) {
    const plate = group(frame, s * 1.42, 0, 0);
    plate.rotation.y = -pi / 2;
    piece(plate, rim, dark, 0, 0, -0.05);
    for (const [z, y] of [
      [-0.78, 1.4],
      [0.86, -0.89],
      [-0.83, -0.99],
    ]) {
      roller(frame, brass, s * 1.43, y, z, 0.205, 0.28);
      roller(frame, bronze, s * 1.43, y, z, 0.157, 0.33);
      roller(frame, brass, s * 1.43, y, z, 0.089, 0.37);
    }
  }
  roller(frame, brass, 0, 1.4, -0.78, 0.139, 2.77);
  roller(frame, brass, 0, -0.89, 0.86, 0.177, 2.75);
  roller(frame, steel, 0, -0.99, -0.83, 0.061, 2.8);
  for (const s of [-1, 1]) {
    const brace = box(frame, bronze, 0.09, 0.13, 1.56, s * 1.43, -0.16, -0.35);
    brace.rotation.x = 0.986;
    for (const [y, z] of [
      [0.27, -0.63],
      [-0.39, -0.193],
    ])
      roller(frame, brass, s * 1.43, y, z, 0.082, 0.29);
    for (const [y, z] of [
      [0.74, -0.191],
      [0.22, 0.177],
    ]) {
      box(frame, bronze, 0.062, 0.46, 0.058, s * 1.25, y, z);
      roller(frame, brass, s * 1.34, y, z, 0.05, 0.22);
    }
  }
  const gears = [
    cog(frame, brass, -1.57, 0.27, -0.63, 24),
    cog(frame, brass, -1.57, -0.39, -0.193, 12),
  ];
  const shuttle = group(frame, 0, -0.36, 0.63);
  shuttle.name = 'navette';
  roller(shuttle, bronze, 0, 0, 0, 0.083, 1.02);
  roller(shuttle, metal('#ed3262', 0.35), 0, 0, 0, 0.09, 0.69);
  for (const s of [-1, 1]) {
    box(shuttle, brass, 1.1, 0.048, 0.155, 0, s * 0.113);
    piece(
      shuttle,
      new CylinderGeometry(0, 0.14, 0.275, 12),
      brass,
      s * 0.61,
      0
    ).rotation.z = (-s * pi) / 2;
  }
  const combs = [0, 1].map((i) => {
    const comb = group(frame, 0, 0, i ? 0.177 : -0.191);
    for (const s of [-1, 1]) {
      box(comb, steel, 2.49, 0.052, 0.059, 0, s * 0.147);
      ball(comb, brass, 0.072, s * 1.26, 0);
    }
    const bars = Array.from({ length: 25 }, (_, j) =>
      new CylinderGeometry(0.012, 0.012, 0.29, 6).translate(
        (j - 12) * 0.094,
        0,
        0
      )
    );
    piece(comb, mergeGeometries(bars), steel);
    bars.forEach((b) => b.dispose());
    return comb;
  });
  const yarn = tones.map((tone, i) => {
    const mat = metal(tone, 0.32);
    mat.emissive.set(tone);
    mat.emissiveIntensity = 0.19;
    const x = (i - 1) * 0.752;
    roller(frame, mat, x, 1.4, -0.78, 0.175, 0.734);
    const turns = Array.from({ length: 12 }, (_, j) =>
      new CylinderGeometry(0.18, 0.18, 0.021, 24)
        .rotateZ(pi / 2)
        .translate(x + (j - 5.5) * 0.061, 1.4, -0.78)
    );
    piece(frame, mergeGeometries(turns), mat);
    turns.forEach((m) => m.dispose());
    // Les huit fils sont regroupés par couleur et par parité de levée.
    return [0, 1].map((parity) => {
      const bundle = Array.from({ length: 4 }, (_, j) =>
        new CylinderGeometry(0.012, 0.012, 1, 6).translate(
          x + (2 * j + parity - 3.5) * 0.094,
          0,
          0
        )
      );
      const geo = mergeGeometries(bundle);
      bundle.forEach((m) => m.dispose());
      const strands = Array.from({ length: 3 }, () => piece(frame, geo, mat));
      return (lift: number, offset: number) => {
        const dy = parity ? -lift : lift;
        const points = [
          [1.49, -0.632],
          [0.74 + dy + offset, -0.191],
          [0.22 + dy - offset, 0.177],
          [-0.699, 0.86],
        ];
        strands.forEach((m, j) => {
          const [y, z] = points[j],
            [ey, ez] = points[j + 1];
          m.position.set(0, (ey + y) / 2, (ez + z) / 2);
          m.scale.y = Math.hypot(ey - y, ez - z);
          m.rotation.x = Math.atan2(ez - z, ey - y);
        });
      };
    });
  });
  const inputs = textile(frame);
  return {
    root,
    step(t: number, focus: readonly number[]) {
      const p = t / 5,
        a = Math.floor(p) % 3,
        u = ease(((p % 1) - 0.7) / 0.3);
      const sum = focus.reduce((x, y) => x + y, 0);
      const weights = focus.map(
        (w, i) =>
          w / Math.max(1, sum) +
          Math.max(0, 1 - sum) * (a === i ? 1 - u : (a + 1) % 3 === i ? u : 0)
      );
      const [sync, rules, links] = weights;
      inputs.mode.value.set(sync, rules, links);
      inputs.clock.value = t;
      frame.rotation.set(
        0.174 + 0.035 * Math.cos(t * 0.43),
        0.52 + 0.09 * Math.sin(t * 0.38),
        -0.025
      );
      const cycle = t * 2.15 + 0.56;
      const sweep = Math.sin(cycle);
      shuttle.position.x =
        0.69 * (sweep * (sync + links) + rules * Math.tanh(2.8 * sweep));
      gears[0].rotation.x = -cycle * 0.25;
      gears[1].rotation.x = cycle * 0.5 + pi / 12;
      combs.forEach((comb, i) => {
        comb.position.y =
          (i ? 0.22 : 0.74) + (i ? -1 : 1) * 0.096 * Math.cos(cycle * 2);
      });
      yarn.forEach((pair, i) => {
        const lift =
          sync * Math.cos(cycle) +
          rules * Math.tanh(3 * Math.cos(cycle + i * pi)) +
          links * Math.cos(cycle + (i - 1) * 1.6);
        pair.forEach((update) =>
          update(lift * 0.119, 0.096 * Math.cos(cycle * 2))
        );
      });
    },
  };
}
