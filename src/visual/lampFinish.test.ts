import { describe, expect, it } from 'vitest';
import { MeshStandardMaterial } from 'three';
import type { WebGLProgramParametersWithUniforms } from 'three';
import { applyLampFinish } from '@/visual/lampFinish';

/** Faux programme réduit aux seuls points d'ancrage que le chargeur modifie. */
const compile = (
  role: Parameters<typeof applyLampFinish>[1]
): WebGLProgramParametersWithUniforms => {
  const material = new MeshStandardMaterial();
  applyLampFinish(material, role);
  const shader = {
    uniforms: {},
    vertexShader: '#include <common>\n#include <begin_vertex>',
    fragmentShader:
      '#include <common>\n#include <aomap_fragment>\n#include <opaque_fragment>',
  } as unknown as WebGLProgramParametersWithUniforms;
  material.onBeforeCompile(shader, null as never);
  return shader;
};

describe('applyLampFinish', () => {
  it("ajoute l'épaule locale avant la sortie, quel que soit le rôle", () => {
    for (const role of ['reflector', 'brass', 'metal'] as const) {
      const { fragmentShader } = compile(role);
      expect(fragmentShader).toContain('lampShoulder(outgoingLight)');
      expect(
        fragmentShader.indexOf('lampShoulder(outgoingLight)')
      ).toBeLessThan(fragmentShader.indexOf('#include <opaque_fragment>'));
    }
  });

  it("ne donne le lobe du filament qu'au réflecteur", () => {
    const reflector = compile('reflector');
    expect(reflector.fragmentShader).toContain('uLobe');
    expect(reflector.uniforms).toHaveProperty('uLobe');
    for (const role of ['brass', 'metal'] as const) {
      const other = compile(role);
      expect(other.fragmentShader).not.toContain('uLobe');
      expect(other.uniforms).not.toHaveProperty('uLobe');
    }
  });

  it('atténue la lumière directe du laiton seulement', () => {
    expect(compile('brass').fragmentShader).toContain('directSpecular');
    expect(compile('metal').fragmentShader).not.toContain('directSpecular');
  });

  it('sépare les programmes par rôle', () => {
    const keys = (['reflector', 'brass', 'metal'] as const).map((role) => {
      const material = new MeshStandardMaterial();
      applyLampFinish(material, role);
      return material.customProgramCacheKey();
    });
    expect(new Set(keys).size).toBe(3);
  });
});
