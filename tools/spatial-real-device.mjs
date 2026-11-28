/* global window, WheelEvent, document, innerWidth */
// Qualification distante sans publication : les octets du build sont servis par le routage Playwright.
import { createRequire } from 'node:module';
import { URL } from 'node:url';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const require = createRequire(import.meta.url);
const {
  chromium,
  webkit,
} = require('../../../e2e-ios/node_modules/@playwright/test');
process.loadEnvFile('../../.env');
const root = resolve('dist');
const output = 'test-results/spatial-006/real-device';
await mkdir(output, { recursive: true });
const types = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};
const results = [];
for (const device of [
  {
    name: 'Samsung Galaxy S23',
    os: '13.0',
    browser: 'chrome',
    engine: chromium,
  },
  { name: 'iPhone 15 Pro Max', os: '17', browser: 'safari', engine: webkit },
]) {
  let browser;
  const result = {
    device: device.name,
    os: device.os,
    source: 'build local routé, aucun déploiement',
  };
  try {
    const caps = {
      browser: device.browser,
      device: device.name,
      os_version: device.os,
      real_mobile: true,
      'browserstack.username': process.env.BROWSERSTACK_USERNAME,
      'browserstack.accessKey': process.env.BROWSERSTACK_ACCESS_KEY,
      'browserstack.playwrightVersion': '1.63.0',
      'client.playwrightVersion': '1.63.0',
      project: 'Portfolio 2.0',
      build: 'PORT-EXCELLENCE-006-local',
      name: 'Sculptures et commandes réelles',
    };
    browser = await device.engine.connect({
      wsEndpoint: `wss://cdp.browserstack.com/playwright?caps=${encodeURIComponent(JSON.stringify(caps))}`,
      timeout: 45000,
    });
    const page = await browser.newPage();
    await page.route('https://spatial-006.test/**', async (route) => {
      const pathname = decodeURIComponent(
        new URL(route.request().url()).pathname
      );
      const file = resolve(
        root,
        '.' + (pathname.endsWith('/') ? pathname + 'index.html' : pathname)
      );
      if (!file.startsWith(root + sep)) return route.abort();
      try {
        await route.fulfill({
          body: await readFile(file),
          contentType: types[extname(file)] ?? 'application/octet-stream',
        });
      } catch {
        await route.fulfill({ status: 404, body: '' });
      }
    });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto('https://spatial-006.test/');
    await page
      .locator('#boot-loader')
      .waitFor({ state: 'hidden', timeout: 60000 });
    result.renderer = await page.locator('#world-3d').evaluate((canvas) => {
      const gl = canvas.getContext('webgl2');
      const ext = gl?.getExtension('WEBGL_debug_renderer_info');
      return ext
        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : 'indisponible';
    });
    await page.locator('[data-rail="studies"]').click();
    await page.waitForTimeout(2800);
    for (const [id, control] of [
      ['aigen-execution-lab', '.execution__submit'],
      ['siteguardian-resilience-lab', 'button[data-probe="failure"]'],
    ]) {
      const panel = page.locator('#' + id);
      for (const node of [panel.locator('summary'), panel.locator(control)]) {
        await node.evaluate((element) =>
          window.dispatchEvent(
            new WheelEvent('wheel', {
              deltaY: element.getBoundingClientRect().top - 330,
              bubbles: true,
              cancelable: true,
            })
          )
        );
        await page.waitForTimeout(1600);
        await node.tap();
      }
      await page.waitForTimeout(600);
      await page.screenshot({ path: `${output}/${device.name}-${id}.png` });
      const model = await page
        .locator('#world-3d')
        .getAttribute('data-sculpture');
      if (!model?.includes(id.startsWith('aigen') ? 'aigen' : 'siteguardian'))
        throw new Error('Projection sculpturale absente');
      await panel
        .locator('summary')
        .evaluate((element) =>
          window.dispatchEvent(
            new WheelEvent('wheel', {
              deltaY: element.getBoundingClientRect().top - 330,
              bubbles: true,
              cancelable: true,
            })
          )
        );
      await page.waitForTimeout(1600);
      await panel.locator('summary').tap();
    }
    result.errors = errors;
    result.overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth
    );
    result.status = errors.length || result.overflow > 1 ? 'failed' : 'passed';
  } catch (error) {
    let message = error.message
      .split('Call log:')[0]
      .replace(/wss:\/\/\S+/g, '[endpoint masqué]');
    for (const value of [
      process.env.BROWSERSTACK_USERNAME,
      process.env.BROWSERSTACK_ACCESS_KEY,
    ])
      if (value)
        message = message
          .replaceAll(value, '[masqué]')
          .replaceAll(encodeURIComponent(value), '[masqué]');
    result.status = 'unverified';
    result.reason = message.slice(0, 1400);
  } finally {
    await browser?.close().catch(() => {});
  }
  results.push(result);
  console.log(JSON.stringify(result));
  await writeFile(`${output}/result.json`, JSON.stringify(results, null, 2));
}
