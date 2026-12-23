/* global window, document, performance, requestAnimationFrame, PerformanceObserver, WebGL2RenderingContext, addEventListener, scrollTo, scrollY */
// Mesures reproductibles sur un build : entrée, puis cadence 3D chapitre par chapitre.
// Usage : pnpm build && pnpm preview, puis node tools/measure.mjs [url] [répétitions]
// Les valeurs dépendent de la machine : comparer deux builds sur le même poste, à la suite.
import { chromium, devices } from '@playwright/test';
import { URL } from 'node:url';

const url = new URL('/?trace', process.argv[2] ?? 'http://localhost:4173').href;
const repeats = Number(process.argv[3] ?? 3);
const gpu = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
const desktop = { viewport: { width: 1440, height: 900 } };
const phone = devices['Pixel 7'];
const median = (values) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

/** Observateurs posés avant la page : entrée, décalages, tâches longues. */
function watchEntry() {
  const seen = { fcp: 0, lcp: 0, cls: 0, tasks: [], ready: 0 };
  window.__entry = seen;
  const watch = (type, take) =>
    new PerformanceObserver((list) => list.getEntries().forEach(take)).observe({
      type,
      buffered: true,
    });
  watch('paint', (entry) => {
    if (entry.name === 'first-contentful-paint') seen.fcp = entry.startTime;
  });
  watch('largest-contentful-paint', (entry) => (seen.lcp = entry.startTime));
  watch('layout-shift', (entry) => {
    if (!entry.hadRecentInput) seen.cls += entry.value;
  });
  watch('longtask', (entry) =>
    seen.tasks.push([entry.startTime, entry.duration])
  );
  addEventListener('world-settled', () => (seen.ready ||= performance.now()));
}

/** Compte les images réellement dessinées et les battements de l'écran. */
function watchFrames() {
  const seen = { drawn: 0, ticks: 0, hit: false };
  window.__frames = seen;
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced']) {
    const draw = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...args) {
      seen.hit = true;
      return draw.apply(this, args);
    };
  }
  const beat = () => {
    seen.ticks += 1;
    if (seen.hit) seen.drawn += 1;
    seen.hit = false;
    requestAnimationFrame(beat);
  };
  requestAnimationFrame(beat);
}

async function entry(name, options, throttled) {
  const runs = [];
  for (let run = 0; run < repeats; run += 1) {
    const browser = await chromium.launch({ args: gpu });
    const context = await browser.newContext(options);
    const page = await context.newPage();
    if (throttled) {
      const session = await context.newCDPSession(page);
      await session.send('Network.enable');
      await session.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: 150,
        downloadThroughput: (1.6 * 1024 * 1024) / 8,
        uploadThroughput: (750 * 1024) / 8,
      });
      await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    }
    await page.addInitScript(watchEntry);
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__entry.ready, null, {
      timeout: 30_000,
    });
    await page.waitForTimeout(700);
    runs.push(await page.evaluate(() => window.__entry));
    await browser.close();
  }
  const blocked = ({ tasks, fcp }) =>
    tasks.reduce(
      (sum, [start, length]) =>
        sum + (start >= fcp ? Math.max(0, length - 50) : 0),
      0
    );
  const of = (read) => median(runs.map(read));
  console.log(
    `${name} : FCP ${of((r) => r.fcp).toFixed(0)} ms, LCP ${of((r) => r.lcp).toFixed(0)} ms, CLS ${of((r) => r.cls).toFixed(3)}, blocage ${of(blocked).toFixed(0)} ms, scène prête ${of((r) => r.ready).toFixed(0)} ms`
  );
}

async function cadence(name, options) {
  const browser = await chromium.launch({ args: gpu });
  const page = await (await browser.newContext(options)).newPage();
  await page.addInitScript(watchFrames);
  await page.goto(url, { waitUntil: 'load' });
  await page.locator('#boot-loader').waitFor({ state: 'detached' });
  const rate = async (action) => {
    await page.evaluate(() =>
      Object.assign(window.__frames, {
        drawn: 0,
        ticks: 0,
        from: performance.now(),
      })
    );
    await action();
    return page.evaluate(() => {
      const { drawn, ticks, from } = window.__frames;
      const seconds = (performance.now() - from) / 1000;
      return `${Math.round(drawn / seconds)}/${Math.round(ticks / seconds)}`;
    });
  };
  const chapters = await page
    .locator('[data-rail]')
    .evaluateAll((nodes) => nodes.map((node) => node.dataset.rail));
  const rest = [];
  for (const id of chapters) {
    await page.evaluate((target) => {
      const { top } = document.getElementById(target).getBoundingClientRect();
      scrollTo(0, top + scrollY);
    }, id);
    // Fondu de couleur, puis quatre secondes de pleine cadence : le repos vient après.
    await page.waitForTimeout(6800);
    rest.push(`${id} ${await rate(() => page.waitForTimeout(800))}`);
  }
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(600);
  const moving = await rate(async () => {
    for (let step = 0; step < 50; step += 1) {
      if (options.isMobile)
        await page.evaluate(() => scrollTo(0, scrollY + 90));
      else await page.mouse.wheel(0, 120);
      await page.waitForTimeout(30);
    }
  });
  const stats = await page.evaluate(() => window.__journey?.stats());
  console.log(
    `${name}, images dessinées / battements par seconde\n  au repos : ${rest.join(', ')}\n  en défilant : ${moving}\n  dernier rendu : ${stats?.calls} appels, ${stats?.triangles} triangles, densité ${stats?.pixelRatio.toFixed(2)}, palier ${stats?.level}`
  );
  await browser.close();
}

await entry('Pixel 7 émulé, processeur ÷ 4, 4G lente', phone, true);
await entry('Ordinateur 1440 × 900', desktop, false);
await Promise.all([
  cadence('Pixel 7 émulé', phone),
  cadence('Ordinateur 1440 × 900', desktop),
]);
