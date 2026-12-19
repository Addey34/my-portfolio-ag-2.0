import {
  Color,
  Matrix4,
  Vector3 as Vec3,
  type IUniform,
  type MeshStandardMaterial,
  type WebGLProgramParametersWithUniforms,
} from 'three';

/**
 * Balayage de construction : un plan de lumière monte à travers l'ouvrage
 * pendant chaque transformation et révèle les arêtes des modules qu'il croise.
 * Calculé dans le repère de l'ouvrage, donc indépendant de sa position à
 * l'écran. Le même programme sert les modules et le mur de cubes instancié.
 */
export const SCAN_COLOR = new Color('#7fb8ff');

export function createScanUniforms(): Record<string, IUniform> {
  return {
    uGroupInverse: { value: new Matrix4() },
    uScanY: { value: -10 },
    uScanAmount: { value: 0 },
    uScanColor: { value: new Vec3(SCAN_COLOR.r, SCAN_COLOR.g, SCAN_COLOR.b) },
  };
}

export function patchScan(
  material: MeshStandardMaterial,
  uniforms: Record<string, IUniform>
): void {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        `uniform mat4 uGroupInverse;
varying float vScanY;
varying vec2 vPanel;
void main() {`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vPanel = uv;
        vec4 scanLocal = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
        scanLocal = instanceMatrix * scanLocal;
        #endif
        vScanY = (uGroupInverse * modelMatrix * scanLocal).y;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'void main() {',
        `uniform float uScanY;
uniform float uScanAmount;
uniform vec3 uScanColor;
varying float vScanY;
varying vec2 vPanel;
void main() {`
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float scanBand = 1.0 - smoothstep(0.0, 0.26, abs(vScanY - uScanY));
        // Reflet d'une boîte à lumière verticale dans le métal.
        vec3 ray = reflect(-normalize(vViewPosition), normal);
        float strip = 1.0 - smoothstep(0.03, 0.32, abs(ray.x + 0.27 * ray.y - 0.32));
        totalEmissiveRadiance += strip * diffuseColor.rgb * 0.36;
        #ifdef USE_INSTANCING
          // Filet biseauté sur les faces des boîtes, borné en pixels.
          vec2 widthUV = clamp(fwidth(vPanel) * 1.45, vec2(0.0001), vec2(0.075));
          vec2 lip = 1.0 - smoothstep(vec2(0.0), widthUV, min(vPanel, 1.0 - vPanel));
          float edge = max(lip.x, lip.y);
          totalEmissiveRadiance += edge * (0.075 + diffuseColor.rgb * 0.32);
        #endif
        totalEmissiveRadiance += uScanColor * scanBand * uScanAmount;`
      );
  };
  material.customProgramCacheKey = () => 'journey-scan';
}
