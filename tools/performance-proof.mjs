/* global document, window, performance, navigator, PerformanceObserver, requestAnimationFrame, WebGL2RenderingContext, HTMLCanvasElement, MutationObserver, addEventListener, scrollY, innerHeight, devicePixelRatio, queueMicrotask, WheelEvent, scrollBy */
import { chromium, devices } from '@playwright/test';
import { Buffer } from 'node:buffer';
import { mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { cpus, totalmem, freemem } from 'node:os';
import { execFileSync } from 'node:child_process';

// Sondes hors produit, identiques A/B ; aucune purge des caches shaders/GPU.
const mode = process.argv[2] ?? 'pilot';
const profile = process.env.PERF_PROFILE ?? 'android';
const run =
  process.env.PERF_RUN ?? new Date().toISOString().replaceAll(':', '-');
const directory = process.env.PERF_DIRECTORY ?? 'test-results/performance-010';
const cinematic = process.env.PERF_JOURNEY === 'cinematic';
const root = `${directory}/${mode}-${profile}-${run}`;
await mkdir(directory, { recursive: true });
await mkdir(root);
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] });
const urls = {
  A: process.env.PERF_REFERENCE_URL ?? 'http://127.0.0.1:43140',
  B: process.env.PERF_CANDIDATE_URL ?? 'http://127.0.0.1:43141',
};
const diagnostic = mode.startsWith('pilot');
const order =
  process.env.PERF_ORDER?.split(',') ??
  (mode === 'compare'
    ? ['A', 'B', 'B', 'A', 'A', 'B', 'B', 'A']
    : [process.env.PERF_VARIANT ?? 'A']);
const results = [];
const sourceSHA = {
  reference: execFileSync('git', ['-C', '../..', 'rev-parse', 'HEAD'], {
    encoding: 'utf8',
  }).trim(),
  candidate: execFileSync('git', ['rev-parse', 'HEAD'], {
    encoding: 'utf8',
  }).trim(),
};
const builds = {};
for (const [variant, directory] of [
  ['A', '../../dist'],
  ['B', 'dist'],
]) {
  builds[variant] = [];
  for (const name of [
    'index.html',
    'en/index.html',
    ...(await readdir(directory + '/assets'))
      .filter((name) => /\.(css|js)$/.test(name))
      .map((name) => 'assets/' + name),
  ]) {
    const bytes = await readFile(directory + '/' + name);
    builds[variant].push({
      name,
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    });
  }
}
let activePage;
const gpuLoad = () => {
  try {
    return execFileSync(
      'nvidia-smi',
      [
        '--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu',
        '--format=csv,noheader,nounits',
      ],
      { encoding: 'utf8' }
    ).trim();
  } catch {
    return 'nvidia-smi unavailable';
  }
};
const cpuLoad = () => cpus().map((cpu) => cpu.times);
try {
  for (const [index, variant] of order.entries()) {
    const systemBefore = {
      cpu: cpuLoad(),
      free: freemem(),
      total: totalmem(),
      gpu: gpuLoad(),
    };
    const context = await browser.newContext(
      profile === 'desktop'
        ? { viewport: { width: 1440, height: 900 } }
        : devices['Pixel 7']
    );
    const page = await context.newPage();
    activePage = page;
    if (diagnostic) {
      const instrumentWorld = (World) => {
        const record = (name, at, details) => {
          const data = window.__performance010;
          (data.phases ??= []).push({ name, at, ...details });
        };
        const createReflection = World.prototype.createMetalReflection;
        World.prototype.createMetalReflection = function (renderer) {
          const render = renderer.render;
          const passes = { capture: [], filtering: [] };
          const start = performance.now();
          renderer.render = function (...args) {
            const at = performance.now();
            try {
              return Reflect.apply(render, this, args);
            } finally {
              passes[args[1]?.isPerspectiveCamera ? 'capture' : 'filtering'].push(
                performance.now() - at
              );
            }
          };
          try {
            return createReflection.call(this, renderer);
          } finally {
            renderer.render = render;
            record('PMREM', start, {
              cost: performance.now() - start,
              passes,
            });
          }
        };
        for (const name of [
          'prepareRenderables',
          'primePipelines',
          'markReady',
        ]) {
          const original = World.prototype[name];
          World.prototype[name] = function (...args) {
            const renderer = this.renderer;
            if (renderer && !renderer.__diagnostic010) {
              renderer.__diagnostic010 = true;
              for (const method of ['compileAsync', 'initTexture']) {
                const original = renderer[method];
                renderer[method] = function (...args) {
                  const at = performance.now();
                  const result = Reflect.apply(original, this, args);
                  record(method, at, {
                    cost: performance.now() - at,
                    objects: args[0]?.children?.length,
                  });
                  if (result?.then)
                    return result.finally(() =>
                      record(method + ':done', performance.now(), {
                        started: at,
                      })
                    );
                  return result;
                };
              }
            }
            const at = performance.now();
            const result = Reflect.apply(original, this, args);
            record(name, at, {
              cost: performance.now() - at,
              key: typeof args[0] === 'string' ? args[0] : undefined,
              objects:
                name === 'prepareRenderables'
                  ? args[2]?.length
                  : args[0]?.length,
            });
            return result;
          };
        }
      };
      await page.route('**/assets/StoryWorld3D-*.js', async (route) => {
        const response = await route.fetch();
        const source = await response.text();
        const alias = source.match(/export\{(\w+) as StoryWorld3D\}/)?.[1];
        if (!alias) throw Error('Export StoryWorld3D non identifié');
        await route.fulfill({
          response,
          body:
            source + '\n(' + instrumentWorld.toString() + ')(' + alias + ');',
        });
      });
    }
    const session = await context.newCDPSession(page);
    const cpuRate = Number(process.env.PERF_CPU_RATE ?? 1);
    if (cpuRate > 1)
      await session.send('Emulation.setCPUThrottlingRate', { rate: cpuRate });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(
      ({ diagnostic }) => {
        const data = (window.__performance010 = {
          frames: [],
          tasks: [],
          shifts: [],
          lcp: [],
          events: [],
          resources: [],
          gl: [],
          programs: [],
          gpu: [],
          lastResourceChange: 0,
          resourcesReady: null,
          availability: {},
          actions: [],
          firstDraw: null,
          visibleScene: null,
          settled: [],
          ready: [],
          loader: null,
          html: null,
          hardware: null,
        });
        const observe = (type, callback) => {
          if (!PerformanceObserver.supportedEntryTypes.includes(type)) return;
          new PerformanceObserver((list) =>
            list.getEntries().forEach(callback)
          ).observe({ type, buffered: true });
        };
        observe('longtask', (entry) => data.tasks.push(entry.toJSON()));
        observe('largest-contentful-paint', (entry) =>
          data.lcp.push({
            ...entry.toJSON(),
            node: entry.element?.outerHTML?.slice(0, 240),
          })
        );
        observe('layout-shift', (entry) =>
          data.shifts.push({
            at: entry.startTime,
            value: entry.value,
            recent: entry.hadRecentInput,
            sources: entry.sources.map((source) => ({
              node: source.node?.outerHTML?.slice(0, 240),
              before: source.previousRect.toJSON(),
              after: source.currentRect.toJSON(),
            })),
          })
        );
        observe('resource', (entry) => data.resources.push(entry.toJSON()));
        if (PerformanceObserver.supportedEntryTypes.includes('event'))
          new PerformanceObserver((list) =>
            list
              .getEntries()
              .forEach((entry) => data.events.push(entry.toJSON()))
          ).observe({ type: 'event', buffered: true, durationThreshold: 16 });
        addEventListener('world-resources-ready', () => {
          data.resourcesReady = performance.now();
        });
        addEventListener('world-ready', () =>
          data.ready.push(performance.now())
        );
        addEventListener('world-settled', () =>
          data.settled.push(performance.now())
        );
        addEventListener('DOMContentLoaded', () => {
          data.html = {
            at: performance.now(),
            hero: document
              .querySelector('.hero__cta--primary')
              ?.getBoundingClientRect()
              .toJSON(),
          };
          const loader = document.querySelector('#boot-loader');
          if (loader)
            new MutationObserver(() => {
              if (!data.loader && loader.classList.contains('is-done'))
                data.loader = performance.now();
            }).observe(loader, {
              attributes: true,
              attributeFilter: ['class'],
            });
          if (loader?.parentNode) {
            const removed = new MutationObserver(() => {
              if (!loader.isConnected) {
                data.loaderRemoved = performance.now();
                removed.disconnect();
              }
            });
            removed.observe(loader.parentNode, { childList: true });
          }
        });
        let gl,
          timer,
          queryActive = false;
        const pending = [],
          free = [];
        let last;
        const frame = (now) => {
          if (last) data.frames.push([now, now - last]);
          last = now;
          if (data.visibleScene === null && data.ready.length) {
            const canvas = document.querySelector('#world-3d');
            if (
              canvas &&
              window.getComputedStyle(canvas).visibility !== 'hidden'
            )
              data.visibleScene = now;
          }
          for (const kind of ['stack', 'contact']) {
            if (!data.availability[kind]) {
              const button = document.querySelector(
                '[data-explore=' + kind + ']'
              );
              if (button && !button.disabled) data.availability[kind] = now;
            }
          }
          if (gl && timer)
            for (let index = pending.length - 1; index >= 0; index--) {
              const entry = pending[index];
              if (!gl.getQueryParameter(entry.query, gl.QUERY_RESULT_AVAILABLE))
                continue;
              data.gpu.push({
                at: entry.at,
                phase: entry.phase,
                ms: gl.getQueryParameter(entry.query, gl.QUERY_RESULT) / 1e6,
                disjoint: gl.getParameter(timer.GPU_DISJOINT_EXT),
              });
              free.push(entry.query);
              pending.splice(index, 1);
            }
          requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
        const proto = WebGL2RenderingContext.prototype;
        for (const name of [
          'createTexture',
          'deleteTexture',
          'createBuffer',
          'deleteBuffer',
          'createProgram',
          'deleteProgram',
        ]) {
          const original = proto[name];
          proto[name] = function (...args) {
            data.lastResourceChange = performance.now();
            if (name === 'createProgram')
              (data.programs ??= []).push({
                at: data.lastResourceChange,
                phase: data.actions.at(-1)?.name ?? 'startup',
              });
            return Reflect.apply(original, this, args);
          };
        }
        const render = proto.drawElements;
        const begin = (context) => {
          if (
            !data.measureGpu ||
            queryActive ||
            data.measureGpu.count >= 8 ||
            pending.length >= 12
          )
            return;
          const sampleAt = performance.now();
          if (sampleAt - data.measureGpu.lastAt < data.measureGpu.interval)
            return;
          data.measureGpu.lastAt = sampleAt;
          gl = context;
          timer ??= gl.getExtension('EXT_disjoint_timer_query_webgl2');
          if (!timer) return;
          const query = free.pop() ?? gl.createQuery();
          gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
          queryActive = true;
          const entry = {
            query,
            at: performance.now(),
            phase: data.measureGpu.phase,
          };
          data.measureGpu.count++;
          queueMicrotask(() => {
            gl.endQuery(timer.TIME_ELAPSED_EXT);
            pending.push(entry);
            queryActive = false;
          });
        };
        proto.drawElements = function (...args) {
          if (!data.firstDraw) data.firstDraw = performance.now();
          begin(this);
          return Reflect.apply(render, this, args);
        };
        const get = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function (...args) {
          const gl = Reflect.apply(get, this, args);
          if (gl && args[0] === 'webgl2' && !data.hardware) {
            const ext = gl.getExtension('WEBGL_debug_renderer_info');
            data.hardware = {
              renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
              vendor: ext && gl.getParameter(ext.UNMASKED_VENDOR_WEBGL),
              version: gl.getParameter(gl.VERSION),
              timer: !!gl.getExtension('EXT_disjoint_timer_query_webgl2'),
              parallelCompile: !!gl.getExtension('KHR_parallel_shader_compile'),
            };
          }
          return gl;
        };
        Error.stackTraceLimit = 25;
        const programs = new Map();
        const shaderText = new Map();
        const shaders = new Map(),
          attached = new Map();
        if (diagnostic) {
          const shaderSource = proto.shaderSource,
            attachShader = proto.attachShader;
          proto.shaderSource = function (shader, source) {
            shaderText.set(shader, source);
            shaders.set(
              shader,
              source.split('\n').filter((line) => line.startsWith('#define '))
            );
            return Reflect.apply(shaderSource, this, [shader, source]);
          };
          proto.attachShader = function (program, shader) {
            const list = attached.get(program) ?? [];
            list.push(shader);
            attached.set(program, list);
            return Reflect.apply(attachShader, this, [program, shader]);
          };
        }
        if (diagnostic)
          for (const name of [
            'texImage2D',
            'texSubImage2D',
            'bufferData',
            'linkProgram',
            'compileShader',
            'getProgramParameter',
            'drawElements',
            'drawArrays',
            'drawElementsInstanced',
          ]) {
            const original = proto[name];
            proto[name] = function (...args) {
              const at = performance.now();
              const result = Reflect.apply(original, this, args);
              const duration = performance.now() - at;
              if (name === 'linkProgram' || name === 'getProgramParameter') {
                if (!programs.has(args[0]))
                  programs.set(args[0], programs.size + 1);
                data.programs.push({
                  name,
                  at,
                  duration,
                  program: programs.get(args[0]),
                  parameter: args[1],
                  result,
                  definitions:
                    name === 'linkProgram'
                      ? attached
                          .get(args[0])
                          ?.map((shader) => shaders.get(shader))
                      : undefined,
                  sources:
                    name === 'linkProgram'
                      ? attached
                          .get(args[0])
                          ?.map((shader) => shaderText.get(shader))
                      : undefined,
                });
              }
              if (duration > 4)
                data.gl.push({ name, at, duration, stack: new Error().stack });
              return result;
            };
          }
      },
      { diagnostic }
    );
    let traceFinished;
    if (diagnostic) {
      await session.send('Profiler.enable');
      await session.send('Profiler.setSamplingInterval', { interval: 1000 });
      await session.send('Profiler.start');
      traceFinished = new Promise((resolve) =>
        session.once('Tracing.tracingComplete', resolve)
      );
      await session.send('Tracing.start', {
        categories: 'devtools.timeline,v8,blink.user_timing',
        transferMode: 'ReturnAsStream',
        streamCompression: 'gzip',
      });
    }
    const mark = (name) =>
      page.evaluate((name) => {
        const data = window.__performance010;
        data.measureGpu =
          /^(prepared-stack-contact|letter-active|cube-active|selection-galaxy|studies-contact)$/.test(
            name
          )
            ? {
                phase: name,
                count: 0,
                lastAt: 0,
                interval: /^(selection-galaxy|studies-contact)$/.test(name)
                  ? 150
                  : 0,
              }
            : null;
        data.actions.push({
          name,
          at: performance.now(),
          y: scrollY,
        });
      }, name);
    const settle = async () => {
      await page.evaluate(
        () =>
          new Promise((resolve) => {
            const start = performance.now();
            let last = -1,
              stable = 0;
            const tick = () => {
              const y = scrollY;
              stable = Math.abs(y - last) < 0.5 ? stable + 1 : 0;
              last = y;
              if (stable >= 8 || performance.now() - start > 8000) resolve();
              else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          })
      );
    };
    const navigate = async (id) => {
      if (cinematic) {
        // Même geste de molette A/B, indépendant de la composition du rail.
        {
          const delta = await page
            .locator('#' + id)
            .evaluate((el) => el.getBoundingClientRect().top);
          if (Math.abs(delta) < 12) return;
          await page.mouse.wheel(
            0,
            delta *
              (await page.evaluate(() =>
                document.documentElement.classList.contains('lenis')
                  ? devicePixelRatio
                  : 1
              ))
          );
        }
        await page.waitForFunction(
          (id) =>
            Math.abs(document.getElementById(id).getBoundingClientRect().top) <
            20,
          id,
          { timeout: 10000 }
        );
        await settle();
        return;
      }
      if (id !== 'contact') {
        const bounds = await page.locator(`[data-rail="${id}"]`).boundingBox();
        if (
          bounds &&
          ((await page.evaluate(() => scrollY)) > 5000 ||
            bounds.x < 0 ||
            bounds.x + bounds.width > page.viewportSize().width)
        ) {
          // Le rail mobile masque les destinations lointaines ; le monogramme
          // fournit le retour narratif réel, contrairement à la touche Home.
          await page.locator('.wordmark').click();
          await settle();
        }
      }
      const toggle = page.locator('.rail__toggle');
      if (id !== 'contact' && (await toggle.isVisible())) {
        await toggle.click();
        await page.waitForFunction(() =>
          document.querySelector('.rail__map')?.matches(':popover-open')
        );
      }
      await page
        .locator(id === 'contact' ? '.hud__btn--link' : `[data-rail="${id}"]`)
        .click();
      await settle();
    };
    // Le viewport est stabilisé avant navigation : son redimensionnement initial
    // ne doit pas exclure artificiellement les premiers décalages de la CLS.
    await page.waitForTimeout(600);
    await page.goto(urls[variant], { waitUntil: 'domcontentloaded' });
    if (process.env.PERF_SCENARIO === 'early') {
      await page.locator('[data-boot-skip]').click();
    }
    await page
      .locator('#boot-loader')
      .waitFor({ state: 'hidden', timeout: 60000 });
    if (process.env.PERF_SCENARIO !== 'early')
      await page.waitForFunction(
        () => window.__performance010.settled.length > 0,
        undefined,
        { timeout: 60000 }
      );
    if (diagnostic)
      await page.screenshot({ path: `${root}/${index}-${variant}-hero.png` });
    await mark('first-scroll');
    await navigate('stack');
    await mark('stack-idle');
    await page.waitForTimeout(2200);
    await mark('first-stack-contact');
    await navigate('contact');
    await page.waitForTimeout(2200);
    await mark('first-traversal-end');
    await page.screenshot({ path: `${root}/${index}-${variant}-contact.png` });
    await navigate('stack');
    await navigate('contact');
    await page.waitForFunction(
      () =>
        performance.now() - window.__performance010.lastResourceChange > 5000,
      undefined,
      { timeout: 60000 }
    );
    await navigate('stack');
    await mark('prepared-stack-contact');
    await navigate('contact');
    await page.waitForTimeout(2200);
    await mark('prepared-end');
    if (cinematic) {
      for (const [from, target, start] of [
        ['projects-intro', 'galaxy', 0.6],
        ['studies', 'contact', 0.82],
      ]) {
        await navigate(from);
        const sweep = async (fraction) => {
          const delta = await page
            .locator('#' + target)
            .evaluate(
              (el, fraction) =>
                el.getBoundingClientRect().top - innerHeight * fraction,
              fraction
            );
          await page.mouse.wheel(
            0,
            delta *
              (await page.evaluate(() =>
                document.documentElement.classList.contains('lenis')
                  ? devicePixelRatio
                  : 1
              ))
          );
          await page.waitForTimeout(120);
        };
        await sweep(start);
        await settle();
        const phase =
          target === 'galaxy' ? 'selection-galaxy' : 'studies-contact';
        await mark(phase);
        for (const direction of [1, -1, 1])
          for (let step = 1; step <= 8; step++)
            await sweep(
              start -
                (start - 0.18) * (direction === 1 ? step / 8 : 1 - step / 8)
            );
        await settle();
        await mark(phase + '-end');
      }
    }
    if (!diagnostic)
      for (const kind of ['contact', 'stack']) {
        if (kind === 'stack') await navigate('stack');
        const launch = page.locator('[data-explore=' + kind + ']');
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
        await settle();
        await page.waitForTimeout(250);
        await launch.waitFor({ state: 'visible' });
        if (profile === 'desktop') await launch.click();
        else await launch.tap();
        await page.waitForFunction(
          (kind) =>
            JSON.parse(
              document.querySelector('canvas').dataset.explorationPose ?? '{}'
            ).kind === kind,
          kind
        );
        await mark(kind === 'contact' ? 'letter-active' : 'cube-active');
        await page.locator('[data-explore-amount]').focus();
        await page.keyboard.press('End');
        await page.locator('[data-explore-turn]').focus();
        await page.keyboard.press('End');
        await page.waitForTimeout(2200);
        await mark(kind === 'contact' ? 'letter-end' : 'cube-end');
        await page.locator('[data-explore-close]').click();
      }
    const data = await page.evaluate(() => ({
      ...window.__performance010,
      canvas: [
        document.querySelector('canvas')?.width,
        document.querySelector('canvas')?.height,
      ],
      navigation: performance.getEntriesByType('navigation')[0].toJSON(),
      ua: navigator.userAgent,
      timeOrigin: performance.timeOrigin,
    }));
    if (
      !data.hardware?.renderer ||
      /SwiftShader|llvmpipe|software/i.test(data.hardware.renderer)
    )
      throw Error('GPU matériel non établi');
    if (diagnostic) {
      const cpu = await session.send('Profiler.stop');
      await writeFile(
        `${root}/${index}-${variant}.cpuprofile`,
        JSON.stringify(cpu.profile)
      );
      await session.send('Tracing.end');
      const { stream } = await traceFinished;
      const chunks = [];
      while (true) {
        const chunk = await session.send('IO.read', { handle: stream });
        chunks.push(
          Buffer.from(chunk.data, chunk.base64Encoded ? 'base64' : 'utf8')
        );
        if (chunk.eof) break;
      }
      await session.send('IO.close', { handle: stream });
      await writeFile(
        `${root}/${index}-${variant}.trace.json.gz`,
        Buffer.concat(chunks)
      );
    }
    results.push({
      index,
      variant,
      profile,
      cpuRate,
      recordedUTC: new Date().toISOString(),
      browser: browser.version(),
      systemBefore,
      systemAfter: { cpu: cpuLoad(), free: freemem(), gpu: gpuLoad() },
      errors,
      data,
    });
    await writeFile(
      `${root}/raw.json`,
      JSON.stringify(
        {
          protocol: `Builds production exacts ; contextes neufs sans cache HTTP partagé ; même processus Chromium ANGLE D3D11, caches shaders/GPU non purgés. Pilot avec trace/sondes GL, compare sans trace/sondes lentes. Ordre ${order.join('')}. rAF distinct de GPU/INP. Pas de données terrain CWV.`,
          results,
          builds,
          sourceSHA,
          order,
          urls,
          journey: cinematic ? 'cinematic' : 'resources-010',
          inputProtocol: cinematic
            ? 'Molette Chromium ; facteur DPR seulement sur le chemin Lenis, arrivée à la destination CSS observée avant la phase suivante. Identique A/B ; aucune simulation de geste tactile natif.'
            : 'Navigation HTML et contrôles du protocole 010.',
          scenario: process.env.PERF_SCENARIO ?? 'first-after-loader',
          gpuScope:
            'Intervalle de commandes depuis le premier drawElements du callback à sa microtask finale ; clears antérieurs exclus, attente entre soumissions incluse, disjoint exclu des statistiques. Ce n’est pas un temps GPU total ni une occupation GPU exclusive.',
        },
        null,
        2
      )
    );
    console.log(
      `${index} ${variant} ${profile}: loader=${Math.round(data.loader)}ms, settled=${data.settled.map(Math.round)}, max=${Math.max(...data.frames.map((x) => x[1])).toFixed(1)}ms, ${data.hardware.renderer}`
    );
    await context.close();
  }
} catch (error) {
  const partial =
    activePage && !activePage.isClosed()
      ? await activePage
          .evaluate(() => window.__performance010)
          .catch(() => null)
      : null;
  await writeFile(
    root + '/interrupted.json',
    JSON.stringify({ error: String(error), partial, results, builds }, null, 2)
  );
  throw error;
} finally {
  await browser.close();
}
