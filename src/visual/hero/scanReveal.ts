import {
  Color,
  DoubleSide,
  MeshDepthMaterial,
  RGBADepthPacking,
  Vector3,
  type MeshPhysicalMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three';

/**
 * Révélation par plan de coupe : le volume apparaît tranche après tranche, la
 * section est éclairée par une fine ligne d'énergie. L'effet numérique est
 * l'acte de fabrication de l'objet, pas un habillage. Le plan se déplace dans
 * le repère objet (les géométries sont centrées dans le groupe du concept).
 */
export interface ScanUniforms {
  uScanCut: { value: number };
  uScanDir: { value: Vector3 };
  uScanEdge: { value: Color };
  uScanGlow: { value: number };
  uScanWidth: { value: number };
}

export function createScanUniforms(edge: string): ScanUniforms {
  return {
    uScanCut: { value: 99 },
    uScanDir: { value: new Vector3(-0.22, 1, 0.06).normalize() },
    uScanEdge: { value: new Color(edge) },
    uScanGlow: { value: 1 },
    uScanWidth: { value: 0.16 },
  };
}

const VERTEX_DECLARATION = 'varying vec3 vScanPos;\nvoid main() {';
const FRAGMENT_DECLARATION = `uniform float uScanCut;
uniform vec3 uScanDir;
uniform vec3 uScanEdge;
uniform float uScanGlow;
uniform float uScanWidth;
varying vec3 vScanPos;
void main() {`;

function patchVertex(shader: WebGLProgramParametersWithUniforms): void {
  shader.vertexShader = shader.vertexShader
    .replace('void main() {', VERTEX_DECLARATION)
    .replace(
      '#include <project_vertex>',
      '#include <project_vertex>\n  vScanPos = transformed;'
    );
}

function bindUniforms(
  shader: WebGLProgramParametersWithUniforms,
  uniforms: ScanUniforms
): void {
  Object.assign(shader.uniforms, uniforms);
}

/** Habille une matière d'affichage : coupe, section lumineuse et ligne d'énergie. */
export function applyScan(
  material: MeshPhysicalMaterial,
  uniforms: ScanUniforms
): void {
  material.side = DoubleSide;
  material.onBeforeCompile = (shader) => {
    bindUniforms(shader, uniforms);
    patchVertex(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', FRAGMENT_DECLARATION)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
  float scanDepth = dot(vScanPos, uScanDir) - uScanCut;
  if (scanDepth > 0.0) discard;`
      )
      .replace(
        '#include <opaque_fragment>',
        `float scanLine = pow(1.0 - clamp(-scanDepth / uScanWidth, 0.0, 1.0), 3.0);
  outgoingLight += uScanEdge * scanLine * uScanGlow * 1.6;
  // Le dos des faces coupées montre la section : un aplat d'énergie, pas du vide.
  if (!gl_FrontFacing) outgoingLight = uScanEdge * (0.08 + 0.5 * scanLine) * uScanGlow;
  #include <opaque_fragment>`
      );
  };
  material.customProgramCacheKey = () => 'hero-scan-display';
}

/** Matière de profondeur : l'ombre portée suit la coupe, pas le volume entier. */
export function createScanDepthMaterial(
  uniforms: ScanUniforms
): MeshDepthMaterial {
  const material = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  material.side = DoubleSide;
  material.onBeforeCompile = (shader) => {
    bindUniforms(shader, uniforms);
    patchVertex(shader);
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', FRAGMENT_DECLARATION)
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
  if (dot(vScanPos, uScanDir) - uScanCut > 0.0) discard;`
      );
  };
  material.customProgramCacheKey = () => 'hero-scan-depth';
  return material;
}
