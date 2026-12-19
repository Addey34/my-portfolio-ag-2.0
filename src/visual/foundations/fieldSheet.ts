import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  LineSegments,
  Mesh,
  Group,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector2,
  Vector4,
  type IUniform,
} from 'three';

/**
 * Nappe de signal : version 3D du champ topographique de `SignalField.ts`.
 *
 * Une même fonction de hauteur déforme à la fois des lignes (courbes de
 * niveau, grille, anneaux, rayons — tracées dans le fragment shader avec
 * dérivées, donc nettes à toute distance) et un réseau de points. Le champ
 * se creuse sous la création, s'éclaire autour d'elle et change de
 * vocabulaire selon les profils du chapitre (courbes, orbites, grille,
 * convergence). Aucune donnée n'est calculée côté processeur : le coût est un
 * maillage de quelques dizaines de milliers de sommets et deux appels de rendu.
 */

/** Uniformes partagés par toutes les nappes d'un environnement. */
export interface SharedFieldUniforms {
  uTime: IUniform<number>;
  uAccent: IUniform<Color>;
  uWarm: IUniform<Color>;
  uProf: IUniform<Vector4>;
  uProf2: IUniform<Vector2>;
  uPresence: IUniform<number>;
  uPixelRatio: IUniform<number>;
}

export function createSharedUniforms(): SharedFieldUniforms {
  return {
    uTime: { value: 0 },
    uAccent: { value: new Color('#6ea8ff') },
    uWarm: { value: new Color('#ffb15c') },
    uProf: { value: new Vector4(1, 0, 0, 0) },
    uProf2: { value: new Vector2(0, 0) },
    uPresence: { value: 1 },
    uPixelRatio: { value: 1 },
  };
}

const HEIGHT_CHUNK = /* glsl */ `
uniform float uTime;
uniform vec2 uObj;
uniform float uObjR;
uniform vec4 uProf;
uniform vec2 uProf2;
uniform float uWell;
uniform float uAmp;

float fieldHeight(vec2 p) {
  vec2 d = p - uObj;
  float r = length(d);
  // Deux ondes lentes, de la même famille que les sinus de SignalField.
  float swell = sin(p.x * 0.42 + p.y * 0.27 + uTime * 0.16) * 0.5
              + sin(p.x * 0.16 - p.y * 0.36 - uTime * 0.11) * 0.85;
  float h = swell * (0.10 + 0.30 * uProf.x) * uAmp;
  // Orbites : des ondes concentriques quittent la création (Galaxy).
  h += uProf.z * 0.20 * cos(r * 2.4 - uTime * 0.55) * exp(-r * 0.20) * uAmp;
  // Grille : le relief se découpe en paliers réguliers (Ludora).
  float stepped = floor(h * 11.0 + 0.5) / 11.0;
  h = mix(h, stepped, clamp(uProf.y, 0.0, 1.0) * 0.75);
  // La matière se creuse là où la création repose.
  h -= uWell * exp(-r * r / (uObjR * uObjR));
  // Convergence : tout le relief glisse vers la création (Contact).
  h = mix(h, -uWell * exp(-r * 0.28), uProf2.x * 0.5);
  return h;
}
`;

const MESH_VERTEX = /* glsl */ `
${HEIGHT_CHUNK}
varying vec2 vP;
varying float vH;
varying float vDepth;
void main() {
  vec2 p = position.xy;
  float h = fieldHeight(p);
  vP = p;
  vH = h;
  vec4 mv = modelViewMatrix * vec4(p, h, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}
`;

const MESH_FRAGMENT = /* glsl */ `
uniform vec3 uAccent;
uniform vec3 uWarm;
uniform vec4 uProf;
uniform vec2 uProf2;
uniform vec2 uObj;
uniform float uLine;
uniform float uFog;
uniform float uNearGain;
uniform float uFalloff;
uniform float uCell;
uniform float uContour;
uniform float uPresence;
varying vec2 vP;
varying float vH;
varying float vDepth;

// Ligne anti-crénelée à largeur constante en pixels ; s'efface quand la
// fréquence dépasse la résolution (horizon, pente rasante).
float lineAA(float v, float width) {
  float w = max(fwidth(v), 1e-5);
  float d = abs(fract(v - 0.5) - 0.5) / w;
  float line = 1.0 - clamp(d / width, 0.0, 1.0);
  return line * (1.0 - smoothstep(0.35, 0.8, w));
}

void main() {
  vec2 d = vP - uObj;
  float r = length(d);
  float level = vH * uContour;
  float contour = lineAA(level, 1.05);
  float band = mod(floor(level), 7.0);
  float warm = step(3.5, band) * step(band, 4.5);
  float grid = max(lineAA(vP.x / uCell, 1.0), lineAA(vP.y / uCell, 1.0))
             * clamp(uProf.y * 1.1, 0.0, 1.0);
  float ring = lineAA(r / 0.9, 1.0) * uProf.z * exp(-r * 0.16);
  float spokes = lineAA(atan(d.y, d.x) * 14.0 / 6.2831853, 1.0)
               * uProf2.x * exp(-r * 0.10) * smoothstep(0.8, 2.0, r);
  float line = max(max(contour * (0.30 + uProf.x * 0.55), grid * 0.8), max(ring, spokes));
  float near = exp(-r * r * uFalloff);
  float fade = exp(-vDepth * uFog) * (uNearGain + (1.0 - uNearGain) * near);
  vec3 color = mix(uAccent, uWarm, warm * 0.65) * (1.0 + near * 0.9);
  gl_FragColor = vec4(color, line * fade * uLine * uPresence);
}
`;

const POINT_VERTEX = /* glsl */ `
${HEIGHT_CHUNK}
attribute vec2 aP;
uniform float uSize;
uniform float uPixelRatio;
uniform float uFalloff;
varying float vNear;
varying float vDepth;
varying float vTwinkle;
void main() {
  float h = fieldHeight(aP);
  vec4 mv = modelViewMatrix * vec4(aP, h, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
  float r = length(aP - uObj);
  vNear = exp(-r * r * uFalloff);
  vTwinkle = 0.65 + 0.35 * sin(uTime * 0.7 + aP.x * 3.1 + aP.y * 1.7);
  gl_PointSize = uSize * uPixelRatio * (13.0 / max(vDepth, 1.0)) * (0.7 + 0.9 * vNear);
}
`;

const POINT_FRAGMENT = /* glsl */ `
uniform vec3 uAccent;
uniform float uPoint;
uniform float uFog;
uniform float uNearGain;
uniform float uPresence;
varying float vNear;
varying float vDepth;
varying float vTwinkle;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.05, d);
  a *= a;
  float fade = exp(-vDepth * uFog) * (uNearGain + (1.0 - uNearGain) * vNear);
  gl_FragColor = vec4(uAccent * 1.25, a * uPoint * fade * vTwinkle * uPresence);
}
`;

export interface SheetOptions {
  width: number;
  depth: number;
  /** Décalage du centre du plan dans son repère local (axe y du plan). */
  centerY: number;
  cell: number;
  segments: number;
  line: number;
  point: number;
  fog: number;
  nearGain: number;
  falloff: number;
  amp: number;
  well: number;
  contour: number;
  pointSize: number;
}

/** Une nappe : maillage de lignes + réseau de points, déformés par la même fonction. */
export class FieldSheet {
  readonly group = new Group();
  readonly uniforms: Record<string, IUniform>;
  private readonly lines: Mesh;
  private readonly dots: Points;
  private readonly geometries: BufferGeometry[] = [];
  private readonly materials: ShaderMaterial[] = [];

  constructor(shared: SharedFieldUniforms, options: SheetOptions) {
    const common: Record<string, IUniform> = {
      uTime: shared.uTime,
      uAccent: shared.uAccent,
      uWarm: shared.uWarm,
      uProf: shared.uProf,
      uProf2: shared.uProf2,
      uPresence: shared.uPresence,
      uPixelRatio: shared.uPixelRatio,
      uObj: { value: new Vector2() },
      uObjR: { value: 1.6 },
      uWell: { value: options.well },
      uAmp: { value: options.amp },
      uFog: { value: options.fog },
      uNearGain: { value: options.nearGain },
      uFalloff: { value: options.falloff },
    };
    this.uniforms = common;

    const plane = new PlaneGeometry(
      options.width,
      options.depth,
      options.segments,
      Math.round(options.segments * (options.depth / options.width))
    );
    plane.translate(0, options.centerY, 0);
    this.geometries.push(plane);
    const lineMaterial = new ShaderMaterial({
      uniforms: {
        ...common,
        uLine: { value: options.line },
        uCell: { value: options.cell },
        uContour: { value: options.contour },
      },
      vertexShader: MESH_VERTEX,
      fragmentShader: MESH_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.materials.push(lineMaterial);
    this.lines = new Mesh(plane, lineMaterial);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = -2;

    // Réseau de points sur le même quadrillage que la grille de lignes.
    const columns = Math.floor(options.width / options.cell);
    const rows = Math.floor(options.depth / options.cell);
    const lattice = new Float32Array(columns * rows * 2);
    const origin = new Float32BufferAttribute(lattice, 2);
    let cursor = 0;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        lattice[cursor++] = (column - (columns - 1) / 2) * options.cell;
        lattice[cursor++] =
          options.centerY + (row - (rows - 1) / 2) * options.cell;
      }
    }
    const pointGeometry = new BufferGeometry();
    pointGeometry.setAttribute(
      'position',
      new BufferAttribute(new Float32Array(columns * rows * 3), 3)
    );
    pointGeometry.setAttribute('aP', origin);
    this.geometries.push(pointGeometry);
    const pointMaterial = new ShaderMaterial({
      uniforms: {
        ...common,
        uPoint: { value: options.point },
        uSize: { value: options.pointSize },
      },
      vertexShader: POINT_VERTEX,
      fragmentShader: POINT_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.materials.push(pointMaterial);
    this.dots = new Points(pointGeometry, pointMaterial);
    this.dots.frustumCulled = false;
    this.dots.renderOrder = -1;
    this.group.add(this.lines, this.dots);
  }

  setObject(x: number, y: number, radius: number): void {
    (this.uniforms.uObj.value as Vector2).set(x, y);
    this.uniforms.uObjR.value = radius;
  }

  /** Réglages par chapitre sans toucher aux géométries. */
  setGains(line: number, point: number, well: number): void {
    const lineMaterial = this.materials[0];
    const pointMaterial = this.materials[1];
    lineMaterial.uniforms.uLine.value = line;
    pointMaterial.uniforms.uPoint.value = point;
    this.uniforms.uWell.value = well;
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
  }
}

/**
 * Réseau de liens : arcs lumineux entre quelques nœuds posés autour de la
 * création (jeu de paires repris de `SignalField.ts`). Il ne s'allume que dans
 * les chapitres dont le profil porte des liens (MagNotes surtout).
 */
const LINK_NODES: ReadonlyArray<readonly [number, number]> = [
  [0.2, 0.22],
  [0.45, 0.34],
  [0.72, 0.2],
  [0.82, 0.58],
  [0.58, 0.76],
  [0.28, 0.68],
];
const LINK_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [4, 5],
  [5, 0],
  [1, 4],
];

export class LinkWeb {
  readonly lines: LineSegments;
  private readonly material: ShaderMaterial;
  private readonly arcSegments = 18;

  constructor(shared: SharedFieldUniforms) {
    const positions: number[] = [];
    const along: number[] = [];
    for (const [from, to] of LINK_PAIRS) {
      const a = LINK_NODES[from];
      const b = LINK_NODES[to];
      for (let i = 0; i < this.arcSegments; i += 1) {
        for (const t of [i / this.arcSegments, (i + 1) / this.arcSegments]) {
          // Les nœuds forment un anneau normalisé autour de la création.
          const x = (a[0] + (b[0] - a[0]) * t - 0.5) * 2;
          const z = (a[1] + (b[1] - a[1]) * t - 0.5) * 2;
          const lift = Math.sin(Math.PI * t) * 0.35;
          positions.push(x, lift, z);
          along.push(t);
        }
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('aT', new Float32BufferAttribute(along, 1));
    this.material = new ShaderMaterial({
      uniforms: {
        uTime: shared.uTime,
        uAccent: shared.uAccent,
        uWarm: shared.uWarm,
        uPresence: shared.uPresence,
        uGain: { value: 0 },
      },
      vertexShader: `attribute float aT; varying float vT;
        void main() { vT = aT; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uAccent; uniform vec3 uWarm; uniform float uGain; uniform float uPresence; varying float vT;
        void main() {
          // Une impulsion parcourt chaque lien, comme un signal entre deux nœuds.
          float pulse = pow(max(0.0, sin((vT - uTime * 0.18) * 6.2831853 * 2.0)), 6.0);
          vec3 color = mix(uAccent, uWarm, 0.25 + 0.5 * pulse);
          gl_FragColor = vec4(color, (0.22 + pulse * 0.7) * uGain * uPresence);
        }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    });
    this.lines = new LineSegments(geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.renderOrder = -1;
  }

  setGain(gain: number): void {
    this.material.uniforms.uGain.value = gain;
    this.lines.visible = gain > 0.01;
  }

  dispose(): void {
    this.lines.geometry.dispose();
    this.material.dispose();
  }
}
