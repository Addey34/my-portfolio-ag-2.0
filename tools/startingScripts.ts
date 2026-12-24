import type { Rollup } from 'vite';

/**
 * Le premier script appelle l'application, puis la scène 3D. Les fichiers de
 * l'une se téléchargent en même temps que lui ; ceux de l'autre lui sont
 * seulement nommés, car le visiteur peut avoir coupé le décor. Tous passent
 * après les styles et les polices.
 *
 * Vite réécrit la balise de ce script : elle retrouve ici l'attribut qui le fait
 * passer avant la première image.
 */
export function startingScripts(
  html: string,
  bundle: Rollup.OutputBundle = {}
): string {
  const chunks = Object.values(bundle).filter((file) => file.type === 'chunk');
  /** Fichiers qu'un module demande et que la page ne nomme pas encore. */
  const needs = (source: string, page: string): string[] => {
    const found = new Set<string>();
    const follow = (name: string): void => {
      const chunk = chunks.find((file) => file.fileName === name);
      if (!chunk || found.has(name)) return;
      found.add(name);
      chunk.imports.forEach(follow);
    };
    for (const chunk of chunks)
      if (chunk.moduleIds.some((id) => id.endsWith(source)))
        follow(chunk.fileName);
    if (!found.size) throw new Error(`Script absent du build : ${source}`);
    return [...found].filter((name) => !page.includes(name));
  };
  const links = needs('/src/app.ts', html)
    .map(
      (name) =>
        `<link rel="modulepreload" crossorigin fetchpriority="low" href="/${name}">`
    )
    .join('');
  const page = html.replace('</head>', `${links}</head>`);
  const scene = needs('/src/visual/StoryWorld3D.ts', page);
  return page.replace(
    /<script[^>]* type="module"[^>]*(?=><\/script>)/,
    `$& blocking="render" data-scene="${scene.map((name) => `/${name}`).join(' ')}"`
  );
}
