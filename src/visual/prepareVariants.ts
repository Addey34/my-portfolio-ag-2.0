import {
  Group,
  type Camera,
  type Material,
  type Object3D,
  type Scene,
  type WebGLRenderer,
  type WebGLRenderTarget,
} from 'three';

type Compiler = Pick<WebGLRenderer, 'getRenderTarget' | 'compileAsync'> & {
  setRenderTarget: (
    target: ReturnType<WebGLRenderer['getRenderTarget']>
  ) => void;
};

/** Le verre de la lampe dessine aussi les objets opaques en espace linéaire.
 * Préparer uniquement la sortie écran ne prépare donc pas leur premier dessin.
 * Les états transitoires sont restaurés AVANT chaque await, jamais après. */
export async function prepareVariants(
  renderer: Compiler,
  camera: Camera,
  scene: Scene,
  objects: Object3D[],
  linearTarget: WebGLRenderTarget,
  fading: Material[],
  valid: () => boolean
): Promise<void> {
  const view = new Group();
  view.children = objects;
  const mixed = fading.some(
    (material) => material.transparent !== fading[0].transparent
  );
  // Un état homogène courant est déjà l'une des deux variantes : ne pas le
  // préparer deux fois. Le mélange courant reste utile pendant un fondu.
  const variants = !fading.length
    ? [undefined]
    : mixed
      ? [undefined, true, false]
      : [fading[0].transparent, !fading[0].transparent];
  for (const transparent of variants) {
    for (const target of [null, linearTarget]) {
      if (!valid()) return;
      const previousTarget = renderer.getRenderTarget();
      const previous = fading.map((material) => material.transparent);
      let compiled: ReturnType<WebGLRenderer['compileAsync']>;
      try {
        if (transparent !== undefined)
          fading.forEach((material) => {
            if (material.transparent !== transparent) {
              material.transparent = transparent;
              material.needsUpdate = true;
            }
          });
        renderer.setRenderTarget(target);
        compiled = renderer.compileAsync(view, camera, scene);
      } finally {
        renderer.setRenderTarget(previousTarget);
        fading.forEach((material, index) => {
          if (material.transparent !== previous[index]) {
            material.transparent = previous[index];
            material.needsUpdate = true;
          }
        });
      }
      await compiled;
    }
  }
}
