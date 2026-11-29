/* global window, document, performance, requestAnimationFrame, queueMicrotask, WheelEvent, scrollBy, WebGL2RenderingContext */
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
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        let last = -1,
          stable = 0;
        const step = () => {
          stable = Math.abs(window.scrollY - last) < 0.5 ? stable + 1 : 0;
          last = window.scrollY;
          if (stable >= 8) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      })
  );
};
const navigate = async (page, id) => {
  if (id === 'contact') await page.locator('.hud__btn--link').click();
  else {
    const link = page.locator(`[data-rail="${id}"]`);
    const box = await link.boundingBox();
    const viewport = page.viewportSize();
    if (box && (box.x < 0 || box.x + box.width > viewport.width)) {
      await page.locator('.rail__dot[aria-current="location"]').press('Home');
      await settle(page);
    }
    await link.click();
  }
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
  await page.waitForTimeout(250);
  if (page.viewportSize().width < 980) await launch.tap();
  else await launch.click();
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
    window.__probe.gpu = [];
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
              gpuDrawMs: window.__probe.gpu.filter(
                (value) => value.at >= start
              ),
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
  if (page.viewportSize().width < 980) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y }],
    });
    for (let i = 1; i <= 8; i++) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + (distance * i) / 8, y }],
      });
      await page.waitForTimeout(30);
    }
    await page.waitForTimeout(180);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    await cdp.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + distance, y, { steps: 30 });
    await page.mouse.up();
  }
};
try {
  if (mode.startsWith('measure')) {
    const results = [];
    for (const [profile, device] of profiles) {
      if (
        process.env.EXPLORATION_PROFILE &&
        profile !== process.env.EXPLORATION_PROFILE
      )
        continue;
      if (mode === 'measure-warm' && profile !== 'desktop') continue;
      for (const [order, phase] of [
        'before',
        'after',
        'after',
        'before',
      ].entries()) {
        const page = await browser.newPage(device);
        await page.addInitScript(() => {
          window.__worldSettled = false;
          window.addEventListener('world-settled', () => {
            window.__worldSettled = true;
          });
          const probe = (window.__probe = {
            frames: [],
            calls: 0,
            triangles: 0,
            last: 0,
            textures: new Set(),
            buffers: new Set(),
            gpu: [],
            lastResourceChange: performance.now(),
          });
          const proto = WebGL2RenderingContext.prototype;
          const pending = [];
          const free = [];
          let activeQuery = false;
          let timer;
          // Intervalle GPU réel des commandes de dessin, sans gl.finish ni lecture bloquante.
          // Les clears précédant le premier dessin restent hors de cet intervalle.
          const beginGpuDraws = (gl) => {
            if (activeQuery) return;
            if (timer === undefined)
              timer = gl.getExtension('EXT_disjoint_timer_query_webgl2');
            if (!timer) return;
            for (let i = pending.length - 1; i >= 0; i--) {
              const entry = pending[i];
              if (!gl.getQueryParameter(entry.query, gl.QUERY_RESULT_AVAILABLE))
                continue;
              const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
              probe.gpu.push({
                at: entry.at,
                durationMs:
                  gl.getQueryParameter(entry.query, gl.QUERY_RESULT) / 1e6,
                disjoint,
              });
              free.push(entry.query);
              pending.splice(i, 1);
            }
            if (pending.length > 16) return;
            const query = free.pop() ?? gl.createQuery();
            const at = performance.now();
            gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
            activeQuery = true;
            queueMicrotask(() => {
              gl.endQuery(timer.TIME_ELAPSED_EXT);
              pending.push({ query, at });
              activeQuery = false;
            });
          };
          for (const [kind, collection] of [
            ['Texture', probe.textures],
            ['Buffer', probe.buffers],
          ]) {
            const create = proto['create' + kind];
            const dispose = proto['delete' + kind];
            proto['create' + kind] = function (...args) {
              probe.lastResourceChange = performance.now();
              const resource = Reflect.apply(create, this, args);
              if (resource) collection.add(resource);
              return resource;
            };
            proto['delete' + kind] = function (resource) {
              probe.lastResourceChange = performance.now();
              collection.delete(resource);
              return Reflect.apply(dispose, this, [resource]);
            };
          }
          const createProgram = proto.createProgram;
          proto.createProgram = function () {
            probe.lastResourceChange = performance.now();
            return Reflect.apply(createProgram, this, []);
          };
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
              beginGpuDraws(this);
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
        await page.waitForFunction(() => window.__worldSettled, undefined, {
          timeout: 90000,
        });
        const worldSettledMs = Date.now() - bootStart;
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
        if (mode === 'measure-warm') {
          // Le premier world-settled peut précéder l'analyse de tous les GLB différés.
          // Même parcours préparatoire A/B, puis5s sans création/libération GPU.
          await navigate(page, 'contact');
          await navigate(page, 'stack');
          await page.waitForFunction(
            () => performance.now() - window.__probe.lastResourceChange > 5000,
            undefined,
            { timeout: 90000 }
          );
        }
        const readyToSampleMs = Date.now() - bootStart;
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
          worldSettledMs,
          readyToSampleMs,
          hardware,
          phases,
        });
        await writeFile(
          `${root}/${mode === 'measure-warm' ? 'performance-warm-raw.json' : 'performance-raw.json'}`,
          JSON.stringify(
            {
              protocol:
                'Production ABBA, nouveaux contextes, même Chromium ANGLE D3D11 ; caches GPU non purgés. Fenêtres2200ms ; rAF distinct du GPU et de INP. Clears GL bruts conservés : pour cube/lettre stables sans ombres portées, calls>0 décrit le passage principal ; aux raccords/retours, des passages supplémentaires d’ombres peuvent aussi être non vides, ne pas les compter comme des images. EXT_disjoint_timer_query_webgl2 : intervalle GPU du premier dessin à la fin du callback, terminé par microtask ; clears antérieurs exclus, attente éventuelle entre soumissions incluse, résultats disponibles lus sans blocage, disjoint conservé et exclu des statistiques valides. Ce n’est ni un temps GPU global ni une mesure de GPU occupé exclusivement. Sondes identiques A/B, hors produit. Collectes précoces et pics défavorables conservés.',
              browser: browser.version(),
              sampling:
                mode === 'measure-warm'
                  ? 'Desktop préparé : même parcours Stack→Contact→Stack, puis5s sans ressource/programme GPU créé/libéré avant l’échantillon ; des allocations peuvent reprendre au raccord suivant. Nouveau contexte pour chaque passe ABBA, aucune stabilité globale revendiquée.'
                  : 'Première traversée après premier world-settled : ce signal ne garantit pas que tous les GLB différés soient analysés. Pics de chargement conservés, aucun régime stabilisé certifié.',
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
        if (
          process.env.EXPLORATION_PROOF_PHASE &&
          phase !== process.env.EXPLORATION_PROOF_PHASE
        )
          continue;
        const folder =
          phase === 'after' && process.env.EXPLORATION_PROOF_PHASE === 'after'
            ? 'after-final'
            : phase;
        const dir = `${root}/visual/${folder}/${profile}`;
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
        if (phase === 'after') {
          await page.locator('#lang-toggle').click();
          await open(page, 'contact');
          if (
            (await page.locator('#inspection-title').textContent()) !==
            'Open correspondence'
          )
            throw new Error('La correspondance doit être traduite en anglais.');
          await page.locator('[data-explore-amount]').focus();
          await page.keyboard.press('End');
          await page.waitForFunction(
            () =>
              JSON.parse(
                document.querySelector('canvas').dataset.explorationPose
              ).paperVisible
          );
          await page.screenshot({
            path: `${dir}/contact-english-open.png`,
            scale: 'css',
          });
          await page.locator('#lang-toggle').click();
          await page.waitForFunction(() => {
            const p = JSON.parse(
              document.querySelector('canvas').dataset.explorationPose
            );
            return (
              p.weight === 0 && !p.paperVisible && Math.abs(p.hinge) < 0.0001
            );
          });
          await page.screenshot({
            path: `${dir}/contact-locale-return.png`,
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
