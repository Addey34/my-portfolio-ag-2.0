/* global fetch */
import { chromium } from '@playwright/test';
import { preview } from 'vite';
import { gzipSync } from 'node:zlib';
import { writeFile } from 'node:fs/promises';

// Exécuter après le build : le studio procédural du produit reste la source de l’atlas.
const server = await preview({
  configFile: false,
  preview: { host: '127.0.0.1', port: 0 },
});
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.route('**/studio-cubeuv-*.bin', (route) => route.abort());
  await page.route('**/assets/StoryWorld3D-*.js', async (route) => {
    const response = await route.fetch();
    const source = await response.text();
    const binding = source.match(/export\{(\w+) as StoryWorld3D\}/)?.[1];
    if (!binding) throw Error('Export StoryWorld3D introuvable dans le build.');
    function installReadback(World) {
      const create = World.prototype.createMetalReflection;
      World.prototype.createMetalReflection = function (renderer) {
        const target = create.call(this, renderer);
        const pixels = new Uint16Array(target.width * target.height * 4);
        renderer.readRenderTargetPixels(
          target,
          0,
          0,
          target.width,
          target.height,
          pixels
        );
        if (
          target.width !== 384 ||
          target.height !== 512 ||
          !pixels.some(Boolean)
        )
          throw Error('Format du studio inattendu ou lecture vide.');
        void fetch('/__studio-readback', { method: 'POST', body: pixels });
        return target;
      };
    }
    await route.fulfill({
      response,
      body: source + '\n(' + installReadback.toString() + ')(' + binding + ');',
    });
  });
  await page.route('**/__studio-readback', (route) =>
    route.fulfill({ status: 204 })
  );
  const [request] = await Promise.all([
    page.waitForRequest('**/__studio-readback'),
    page.goto(server.resolvedUrls.local[0]),
  ]);
  const bytes = request.postDataBuffer();
  if (bytes?.length !== 384 * 512 * 8)
    throw Error('Lecture CubeUV incomplète.');
  await writeFile(
    process.argv[2] ?? 'src/assets/studio-cubeuv.bin',
    gzipSync(bytes, { level: 9 })
  );
} finally {
  await browser?.close();
  await server.close();
}
