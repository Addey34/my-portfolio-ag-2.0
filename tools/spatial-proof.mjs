/* global window, WheelEvent, document, scrollBy */
import { chromium, devices } from '@playwright/test';
import { mkdir } from 'node:fs/promises';

const phase = process.argv[2] ?? 'after';
const url =
  process.env.E2E_BASE_URL ??
  (phase === 'before' ? 'http://127.0.0.1:43136' : 'http://127.0.0.1:43135');
const root = `test-results/spatial-006/${phase}`;
await mkdir(root, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11'] });
for (const [name, device] of [
  ['desktop', { viewport: { width: 1440, height: 900 } }],
  ['mobile', devices['Pixel 7']],
]) {
  if (process.env.SPATIAL_PROFILE && process.env.SPATIAL_PROFILE !== name)
    continue;
  const page = await browser.newPage({
    ...device,
    recordVideo: {
      dir: root,
      size:
        name === 'desktop'
          ? { width: 1440, height: 900 }
          : { width: 412, height: 839 },
    },
  });
  await page.goto(url);
  await page
    .locator('#boot-loader')
    .waitFor({ state: 'hidden', timeout: 90000 });
  const shot = (label) =>
    page.screenshot({ path: `${root}/${name}-${label}.png`, scale: 'css' });
  await shot('hero');
  for (const id of [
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
    await page.locator(`[data-rail="${id}"]`).click();
    await page.waitForTimeout(3200);
    await shot(id);
  }
  if (process.env.SPATIAL_QUICK) {
    await page.close();
    continue;
  }
  for (const [chapter, id, control] of [
    ['galaxy', 'galaxy-observatory', '[data-scale="100"]'],
    ['ludora', 'ludora-sync-lab', '[data-peer="A"] [data-action="take"]'],
    ['magnotes', 'magnotes-knowledge-lab', '[data-move="right"]'],
    ['studies', 'aigen-execution-lab', '.execution__submit'],
    ['studies', 'siteguardian-resilience-lab', 'button[data-probe="failure"]'],
  ]) {
    await page.locator(`[data-rail="${chapter}"]`).click();
    await page.waitForTimeout(3200);
    const panel = page.locator('#' + id);
    await panel.locator('summary').click();
    const button = panel.locator(control);
    await button.waitFor();
    await button.evaluate((element) => {
      const delta = element.getBoundingClientRect().top - 330;
      window.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: delta,
          bubbles: true,
          cancelable: true,
        })
      );
      if (!document.documentElement.classList.contains('lenis'))
        scrollBy(0, delta);
    });
    await page.waitForTimeout(2200);
    await shot(id + '-idle');
    await button.click();
    await page.waitForTimeout(id.includes('aigen') ? 1200 : 180);
    await shot(id + '-active');
    if (id.includes('siteguardian')) {
      await button.click();
      await button.click();
      await shot(id + '-incident');
      await panel.locator('button[data-probe="success"]').click();
      await shot(id + '-recovering');
      await button.click();
      await shot(id + '-relapse');
    }
    await panel.locator('summary').evaluate((element) => {
      window.dispatchEvent(
        new WheelEvent('wheel', {
          deltaY: element.getBoundingClientRect().top - 330,
          bubbles: true,
          cancelable: true,
        })
      );
    });
    await page.waitForTimeout(1800);
    await panel.locator('summary').click();
  }
  const video = page.video();
  await page.close();
  await video.saveAs(`${root}/${name}-story.webm`);
  console.log(`${phase}/${name}: récit et cinq instruments capturés`);
}
await browser.close();
