import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

/** Transport sans perte des modèles actifs ; les URLs publiques d'origine restent valides. */
export function modelAssets(): Plugin {
  const moduleId = 'virtual:packed-models';
  let production = false;
  return {
    name: 'modeles-versionnes',
    configResolved(config) {
      production = config.command === 'build';
    },
    resolveId(id) {
      return id === moduleId ? '\0' + id : undefined;
    },
    async load(id) {
      if (id !== '\0' + moduleId) return;
      const urls: Record<string, string> = {};
      if (production) {
        const directory = resolve('public/models');
        for (const name of (await readdir(directory)).sort()) {
          if (
            !name.endsWith('.glb') ||
            name === 'ag_breakup.glb' ||
            name === 'stack_iris.glb'
          )
            continue;
          const path = resolve(directory, name);
          this.addWatchFile(path);
          const source = gzipSync(await readFile(path), { level: 9 });
          const hash = createHash('sha256')
            .update(source)
            .digest('hex')
            .slice(0, 20);
          const fileName = `assets/${hash}/models/${name}.gz`;
          this.emitFile({ type: 'asset', fileName, source });
          urls['/models/' + name] = '/' + fileName;
        }
      }
      return 'export default ' + JSON.stringify(urls);
    },
  };
}
