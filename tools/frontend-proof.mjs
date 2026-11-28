/* global window, performance, requestAnimationFrame, WheelEvent */
import { chromium, webkit, devices } from '@playwright/test';
import { mkdir, writeFile, readdir, readFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';

// Captures comparables sur builds de production ; mesures ciblées, aucun service distant.
const mode = process.argv[2] ?? 'after';
const root = 'test-results/frontend-007';
await mkdir(root, { recursive: true });
const urls = {
  before: 'http://127.0.0.1:43136',
  after: 'http://127.0.0.1:43135',
};
const settle = (page) =>
  page.evaluate(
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
const navigate = async (page, id) => {
  await page
    .locator(id === 'contact' ? '.hud__btn--link' : `[data-rail="${id}"]`)
    .click();
  await settle(page);
};
const frameSample = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const values = [];
        let previous = performance.now();
        const start = previous;
        const step = (now) => {
          values.push(now - previous);
          previous = now;
          if (now - start < 1400) requestAnimationFrame(step);
          else {
            values.sort((a, b) => a - b);
            resolve({
              p95: values[Math.floor(values.length * 0.95)],
              max: Math.max(...values),
              frames: values.length,
            });
          }
        };
        requestAnimationFrame(step);
      })
  );
const results = [];
const bundles = [];
if (mode === 'perf') {
  for (const [phase, directory] of [
    ['before', '../../dist/assets'],
    ['after', 'dist/assets'],
  ]) {
    for (const name of (await readdir(directory)).filter((name) =>
      /^index-.*\.(css|js)$/.test(name)
    )) {
      const bytes = await readFile(`${directory}/${name}`);
      bundles.push({
        phase,
        name,
        bytes: bytes.length,
        gzip: gzipSync(bytes).length,
      });
    }
  }
}
for (const [profile, engine, options] of [
  ['desktop', chromium, { viewport: { width: 1440, height: 900 } }],
  ['android', chromium, devices['Pixel 7']],
  ['iphone', webkit, devices['iPhone 13']],
]) {
  if (mode === 'perf' && profile === 'iphone') continue;
  const browser = await engine.launch(
    engine === chromium ? { args: ['--use-angle=d3d11'] } : {}
  );
  for (const phase of mode === 'perf'
    ? ['before', 'after', 'after', 'before']
    : [mode === 'refresh' ? 'after' : mode]) {
    const folder = `${root}/${phase}`;
    await mkdir(folder, { recursive: true });
    const page = await browser.newPage({ ...options, locale: 'fr-FR' });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const start = Date.now();
    await page.goto(urls[phase]);
    await page
      .locator('#boot-loader')
      .waitFor({ state: 'hidden', timeout: 90000 });
    const readyMs = Date.now() - start;
    const renderer = await page.locator('canvas').evaluate((canvas) => {
      const gl = canvas.getContext('webgl2');
      if (!gl) return 'unavailable';
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return ext
        ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
        : 'unidentified';
    });
    if (
      mode === 'perf' &&
      /SwiftShader|unavailable|unidentified/i.test(renderer)
    )
      throw new Error(renderer);
    const measurements = [];
    if (mode !== 'perf')
      await page.screenshot({
        path: `${folder}/${profile}-hero.png`,
        scale: 'css',
      });
    for (const id of mode === 'perf'
      ? ['intro', 'stack', 'freelance', 'contact']
      : mode === 'refresh'
        ? ['intro']
        : [
            'intro',
            'stack',
            'freelance',
            'projects-intro',
            'galaxy',
            'ludora',
            'magnotes',
            'studies',
            'contact',
          ]) {
      const sampling = mode === 'perf' ? frameSample(page) : null;
      await navigate(page, id);
      if (sampling) measurements.push({ id, ...(await sampling) });
      else {
        await page.waitForTimeout(550);
        await page.screenshot({
          path: `${folder}/${profile}-${id}.png`,
          scale: 'css',
        });
      }
    }
    if (mode === 'after') {
      await page.close();
      // Chaque vidéo démarre sur la section utile et dure quelques secondes.
      for (const scene of ['stack', 'freelance']) {
        const context = await browser.newContext({
          ...options,
          locale: 'fr-FR',
          recordVideo: {
            dir: folder,
            size:
              profile === 'desktop'
                ? { width: 1440, height: 900 }
                : { width: 412, height: 839 },
          },
        });
        const clip = await context.newPage();
        await clip.goto(urls[phase] + '/#' + scene);
        await clip
          .locator('#boot-loader')
          .waitFor({ state: 'hidden', timeout: 90000 });
        await settle(clip);
        if (scene === 'stack') {
          const button = clip.locator('.stack-lens button').nth(1);
          await button.evaluate((element) =>
            window.dispatchEvent(
              new WheelEvent('wheel', {
                deltaY: element.getBoundingClientRect().top - 300,
                bubbles: true,
                cancelable: true,
              })
            )
          );
          await settle(clip);
          for (const index of [1, 3, 0]) {
            await clip.locator('.stack-lens button').nth(index).click();
            await clip.waitForTimeout(700);
          }
          await clip.screenshot({
            path: `${folder}/${profile}-stack-interaction.png`,
            scale: 'css',
          });
        } else {
          const action = clip.locator('.offer-card__cta').first();
          await action.evaluate((element) =>
            window.dispatchEvent(
              new WheelEvent('wheel', {
                deltaY: element.getBoundingClientRect().top - 300,
                bubbles: true,
                cancelable: true,
              })
            )
          );
          await settle(clip);
          await action.click();
          await settle(clip);
          await clip.waitForTimeout(550);
          await clip.screenshot({
            path: `${folder}/${profile}-contact-context.png`,
            scale: 'css',
          });
          await clip.locator('#lang-toggle').click();
          await clip.waitForTimeout(900);
          await clip.locator('[data-clear-service]').click();
          await clip.waitForTimeout(700);
        }
        const video = clip.video();
        await context.close();
        await video.saveAs(`${folder}/${profile}-${scene}-interaction.webm`);
      }
    }
    results.push({ profile, phase, readyMs, renderer, measurements, errors });
    if (!page.isClosed()) await page.close();
    await writeFile(
      `${root}/${mode}.json`,
      JSON.stringify(
        {
          protocol:
            mode === 'perf'
              ? 'ABBA par profil, builds production, ANGLE D3D11 matériel, rAF navigateur pendant quatre sauts ; ni temps GPU ni INP.'
              : 'Même machine, builds production, navigation réelle et poses animées non synchronisées pixel à pixel.',
          results,
          ...(mode === 'perf' ? { bundles } : {}),
        },
        null,
        2
      )
    );
    console.log(JSON.stringify(results.at(-1)));
  }
  await browser.close();
}
