/* global window, document, performance, requestAnimationFrame, WheelEvent, scrollBy, WebGL2RenderingContext */
import { chromium, devices } from '@playwright/test';
import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

// Deux builds de production, même navigateur/GPU, ordre ABBA ; aucun cache GPU purgé.
const mode = process.argv[2] ?? 'proof';
const root = 'test-results/exploration-008';
const urls = {
  before: 'http://127.0.0.1:43138',
  after: 'http://127.0.0.1:43139',
};
await mkdir(root, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] });
const profiles = [
  ['desktop', { viewport: { width: 1440, height: 900 } }],
  ['android', devices['Pixel 7']],
];
const settle = async (page) => {
  await page.waitForTimeout(2200);
};
const navigate = async (page, id) => {
  await page.locator(`[data-rail="${id}"]`).click();
  await settle(page);
};
const open = async (page, kind) => {
  const launch = page.locator(`[data-explore="${kind}"]`);
  await launch.evaluate((el) => {
    const top = el.getBoundingClientRect().top - 300;
    if (document.documentElement.classList.contains('lenis'))
      window.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: top,
          bubbles: true,
          cancelable: true,
        })
      );
    else scrollBy(0, top);
  });
  await settle(page);
  await launch.click();
  await page.waitForFunction((kind) => {
    const pose = JSON.parse(
      document.querySelector('canvas').dataset.explorationPose ?? '{}'
    );
    return pose.kind === kind && pose.weight === 1;
  }, kind);
};
const getPose = (page) =>
  page.locator('canvas').evaluate((c) => JSON.parse(c.dataset.explorationPose));
const sample = async (page, action) => {
  await page.evaluate(() => {
    window.__probe.frames = [];
  });
  const sampling = page.evaluate(
    () =>
      new Promise((resolve) => {
        const raw = [];
        const start = performance.now();
        let last = start;
        const step = (now) => {
          raw.push(now - last);
          last = now;
          if (now - start < 2200) requestAnimationFrame(step);
          else
            resolve({
              rafMs: raw,
              renders: window.__probe.frames,
              resources: {
                textures: window.__probe.textures.size,
                buffers: window.__probe.buffers.size,
              },
              actualPose:
                document.querySelector('canvas').dataset.explorationPose,
              actualRenderer:
                document.querySelector('canvas').dataset.explorationRender,
            });
        };
        requestAnimationFrame(step);
      })
  );
  if (action) await action();
  return sampling;
};
const drag = async (page, kind, distance) => {
  const value = await getPose(page);
  const [x, y] = value.parts[kind === 'stack' ? value.selected : 0].screen;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + distance, y, { steps: 30 });
  await page.mouse.up();
};
try {
  if (mode === 'measure') {
    const results = [];
    for (const [profile, device] of profiles) {
      for (const [order, phase] of [
        'before',
        'after',
        'after',
        'before',
      ].entries()) {
        const page = await browser.newPage(device);
        await page.addInitScript(() => {
          const probe = (window.__probe = {
            frames: [],
            calls: 0,
            triangles: 0,
            last: 0,
            textures: new Set(),
            buffers: new Set(),
          });
          const proto = WebGL2RenderingContext.prototype;
          for (const [kind, collection] of [
            ['Texture', probe.textures],
            ['Buffer', probe.buffers],
          ]) {
            const create = proto['create' + kind];
            const dispose = proto['delete' + kind];
            proto['create' + kind] = function (...args) {
              const resource = Reflect.apply(create, this, args);
              if (resource) collection.add(resource);
              return resource;
            };
            proto['delete' + kind] = function (resource) {
              collection.delete(resource);
              return Reflect.apply(dispose, this, [resource]);
            };
          }
          const clear = proto.clear;
          proto.clear = function (mask) {
            if (mask & this.COLOR_BUFFER_BIT) {
              const now = performance.now();
              if (probe.last)
                probe.frames.push({
                  time: now,
                  interval: now - probe.last,
                  calls: probe.calls,
                  triangles: probe.triangles,
                });
              probe.calls = 0;
              probe.triangles = 0;
              probe.last = now;
            }
            return Reflect.apply(clear, this, [mask]);
          };
          for (const name of [
            'drawElements',
            'drawArrays',
            'drawElementsInstanced',
            'drawArraysInstanced',
          ]) {
            const original = proto[name];
            proto[name] = function (...args) {
              probe.calls++;
              const count = args[name.startsWith('drawElements') ? 1 : 2];
              const instances = name.endsWith('Instanced')
                ? args[name.startsWith('drawElements') ? 4 : 3]
                : 1;
              if (args[0] === this.TRIANGLES)
                probe.triangles += (count / 3) * instances;
              return Reflect.apply(original, this, args);
            };
          }
        });
        const bootStart = Date.now();
        await page.goto(urls[phase]);
        await page
          .locator('#boot-loader')
          .waitFor({ state: 'hidden', timeout: 90000 });
        const bootLoaderHiddenMs = Date.now() - bootStart;
        const hardware = await page.locator('canvas').evaluate((c) => {
          const gl = c.getContext('webgl2');
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          return {
            renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
            vendor: ext && gl.getParameter(ext.UNMASKED_VENDOR_WEBGL),
            width: c.width,
            height: c.height,
            timerExtension: !!gl.getExtension(
              'EXT_disjoint_timer_query_webgl2'
            ),
          };
        });
        const phases = {};
        if (
          !hardware.renderer ||
          /SwiftShader|llvmpipe|software/i.test(hardware.renderer)
        )
          throw new Error('Le protocole exige un GPU matériel identifié.');
        await navigate(page, 'stack');
        phases.stackIdle = await sample(page);
        phases.stackToContact = await sample(page, () =>
          navigate(page, 'contact')
        );
        phases.contactIdle = await sample(page);
        if (phase === 'after') {
          await open(page, 'contact');
          phases.letterGesture = await sample(page, () =>
            drag(page, 'contact', 155)
          );
          phases.letterReturn = await sample(page, () =>
            page.locator('[data-explore-close]').click()
          );
          await navigate(page, 'stack');
          await open(page, 'stack');
          await page.locator('[data-explore-amount]').focus();
          await page.keyboard.press('End');
          await page.waitForFunction(
            () =>
              JSON.parse(
                document.querySelector('canvas').dataset.explorationPose
              ).parts[0].position[2] > 1
          );
          phases.cubeGesture = await sample(page, () =>
            drag(page, 'stack', 90)
          );
          phases.cubeReturn = await sample(page, () =>
            page.locator('[data-explore-close]').click()
          );
        }
        results.push({
          profile,
          phase,
          order,
          bootLoaderHiddenMs,
          hardware,
          phases,
        });
        await writeFile(
          `${root}/performance-raw.json`,
          JSON.stringify(
            {
              protocol:
                'Production ABBA, nouveaux contextes, même Chromium ANGLE D3D11 ; caches GPU non purgés. Fenêtres 2200ms ; rAF et cadence des clear WebGL distincts du temps GPU et de INP. Compteurs GL instrumentés identiquement A/B ; probes hors code applicatif. Première arrivée et régime chaud conservés ; pas de temps GPU revendiqué.',
              browser: browser.version(),
              results,
            },
            null,
            2
          )
        );
        await page.close();
        console.log(`${profile} ${order} ${phase} mesuré`);
      }
    }
    const bundles = {};
    for (const [phase, dir] of [
      ['before', '../../dist/assets'],
      ['after', 'dist/assets'],
    ]) {
      bundles[phase] = [];
      for (const name of await readdir(dir))
        if (/\.(js|css)$/.test(name)) {
          const bytes = await readFile(`${dir}/${name}`);
          bundles[phase].push({
            name,
            bytes: bytes.length,
            gzip: gzipSync(bytes).length,
          });
        }
    }
    await writeFile(
      `${root}/bundle-raw.json`,
      JSON.stringify(bundles, null, 2)
    );
  } else {
    for (const [profile, device] of profiles)
      for (const phase of ['before', 'after']) {
        const dir = `${root}/visual/${phase}/${profile}`;
        await mkdir(dir, { recursive: true });
        const page = await browser.newPage({
          ...device,
          recordVideo: { dir, size: device.viewport },
        });
        const video = page.video();
        await page.goto(urls[phase]);
        await page
          .locator('#boot-loader')
          .waitFor({ state: 'hidden', timeout: 90000 });
        for (const kind of ['stack', 'contact']) {
          await navigate(page, kind);
          await page.screenshot({
            path: `${dir}/${kind}-narrative.png`,
            scale: 'css',
          });
          if (phase === 'before') continue;
          await open(page, kind);
          await page.screenshot({
            path: `${dir}/${kind}-assembled.png`,
            scale: 'css',
          });
          if (kind === 'stack') {
            await page.locator('[data-explore-amount]').focus();
            await page.keyboard.press('End');
            await page.waitForTimeout(400);
            await drag(page, kind, 140);
          } else await drag(page, kind, 155);
          await page.waitForTimeout(500);
          await page.screenshot({
            path: `${dir}/${kind}-explored.png`,
            scale: 'css',
          });
          await writeFile(
            `${dir}/${kind}-rendered-pose.json`,
            JSON.stringify(await getPose(page), null, 2)
          );
          await page.locator('[data-explore-close]').click();
          await page.waitForTimeout(800);
          await page.screenshot({
            path: `${dir}/${kind}-returned.png`,
            scale: 'css',
          });
        }
        await page.close();
        await video.saveAs(`${dir}/interactions.webm`);
        console.log(`${profile} ${phase} capturé`);
      }
  }
} finally {
  await browser.close();
}
