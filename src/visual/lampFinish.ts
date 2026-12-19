import type {
  MeshStandardMaterial,
  WebGLProgramParametersWithUniforms,
} from 'three';

/** Rôle optique d'une matière de la suspension. */
export type LampFinishRole = 'reflector' | 'brass' | 'metal';

/** Position du filament dans le repère local de la suspension. */
const FILAMENT_Y = -1.378;

/**
 * Épaule de luminance : au-delà du genou, le canal dominant s'infléchit vers
 * 1 sans jamais l'atteindre et la teinte est conservée. Local à la suspension :
 * aucun tone mapping global, les autres œuvres ne sont pas touchées.
 */
const shoulder = /* glsl */ `
  vec3 lampShoulder(vec3 c) {
    float m = max(max(c.r, c.g), c.b);
    const float knee = 0.56;
    const float ceiling = 0.93;
    if (m <= knee) return c;
    float t = (m - knee) / (1.0 - knee);
    return c * ((knee + (ceiling - knee) * tanh(t)) / m);
  }
`;

/**
 * Le réflecteur épouse presque une sphère centrée sur la source : l'éclairement
 * ponctuel y est quasi uniforme. Le lobe d'émission d'un filament vertical est
 * maximal à l'horizontale et faible vers la calotte ; la lumière directe est
 * aussi ramenée de l'orange saturé vers un ivoire chaud.
 */
const reflectorGrade = /* glsl */ `
  vec3 toFilament = vLampLocal - vec3(0.0, ${FILAMENT_Y.toFixed(3)}, 0.0);
  float axial = toFilament.y / max(length(toFilament), 1e-4);
  float lobe = mix(uLobe.x, uLobe.y, 1.0 - smoothstep(0.06, 0.74, axial));
  float directLuma = dot(reflectedLight.directDiffuse, vec3(0.2126, 0.7152, 0.0722));
  vec3 ivoryLight = vec3(1.0, 0.9, 0.74) * (directLuma / 0.91);
  reflectedLight.directDiffuse = mix(ivoryLight, reflectedLight.directDiffuse, uWarmth) * lobe;
`;

/** Part de la lumière directe conservée par le laiton, très proche de la source. */
const BRASS_DIRECT = 0.52;

export interface ReflectorGrade {
  /** Lobe minimal (calotte) et maximal (parois latérales). */
  lobe: [number, number];
  /** 0 → ivoire neutre chaud, 1 → couleur brute de la lumière. */
  warmth: number;
}

/**
 * Applique l'épaule locale, et pour le réflecteur le lobe du filament, sans
 * ajouter ni lumière ni passe de rendu.
 */
export function applyLampFinish(
  material: MeshStandardMaterial,
  role: LampFinishRole,
  grade: ReflectorGrade = { lobe: [0.22, 1.0], warmth: 0.5 }
): void {
  material.onBeforeCompile = (shader: WebGLProgramParametersWithUniforms) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vLampLocal;'
      )
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvLampLocal = position;'
      );
    let fragment = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>\n${shoulder}${
        role === 'reflector'
          ? 'varying vec3 vLampLocal;\nuniform vec2 uLobe;\nuniform float uWarmth;\n'
          : ''
      }`
    );
    if (role === 'brass') {
      fragment = fragment.replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
  reflectedLight.directDiffuse *= ${BRASS_DIRECT.toFixed(2)};
  float brassLuma = dot(reflectedLight.directSpecular, vec3(0.2126, 0.7152, 0.0722));
  reflectedLight.directSpecular = mix(vec3(1.0, 0.92, 0.8) * (brassLuma / 0.94), reflectedLight.directSpecular, 0.72) * ${BRASS_DIRECT.toFixed(2)};`
      );
    }
    if (role === 'reflector') {
      shader.uniforms.uLobe = { value: grade.lobe };
      shader.uniforms.uWarmth = { value: grade.warmth };
      fragment = fragment.replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>\n${reflectorGrade}`
      );
    }
    shader.fragmentShader = fragment.replace(
      '#include <opaque_fragment>',
      'outgoingLight = lampShoulder(outgoingLight);\n#include <opaque_fragment>'
    );
  };
  material.customProgramCacheKey = () => `lamp-finish-${role}`;
  material.needsUpdate = true;
}
