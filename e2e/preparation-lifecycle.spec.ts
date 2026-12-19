import { expect, test, type Page, type Route } from '@playwright/test';
import { waitForScrollEnd } from './scroll-settle';

const LEGACY_GLB =
  'Modèles .glb du parcours historique (horloge, pendentif, lettre) : le parcours modulaire publié construit ses sculptures en code et n’en télécharge aucun.';

async function visiblePaper(page: Page) {
  const bounds = await page.locator('.inspection-stage').boundingBox();
  if (!bounds) throw Error('Vitrine absente');
  const image = await page.screenshot({ scale: 'css' });
  return page.evaluate(
    async ({ source, bounds }) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw Error('Lecture PNG indisponible');
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(
        Math.ceil(bounds.x + bounds.width * 0.3),
        Math.ceil(bounds.y + 44),
        Math.floor(bounds.width * 0.4),
        Math.floor(bounds.height - 52)
      ).data;
      let count = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i] > 120 && pixels[i + 1] > 90 && pixels[i + 2] < pixels[i])
          count++;
      return count;
    },
    { source: image.toString('base64'), bounds }
  );
}

test('HTML anticipé, ressource tardive, navigation profonde et récupération GPU', async ({
  page,
  isMobile,
}, info) => {
  test.skip(true, LEGACY_GLB);
  test.setTimeout(150000);
  let held: Route | undefined;
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/models/contact_letter.glb{,.gz}', (route) => {
    held = route;
  });
  await page.goto('/#contact', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#boot-loader')).toHaveCount(0);
  await expect(page.locator('[data-contact-primary]')).toBeInViewport();
  await expect(page.locator('#boot-loader')).toBeHidden();
  await page.locator('.hud__btn--link').click();
  await waitForScrollEnd(page);
  await expect(page.locator('[data-contact-primary]')).toBeVisible();
  for (const label of ['Approche', 'Galaxy']) {
    await page.locator('#palette-open').click();
    await page.locator('.palette__input').fill(label);
    await page.locator('.palette__item').first().click();
    await page.waitForTimeout(250);
  }
  await page.locator('.hud__btn--link').click();
  await waitForScrollEnd(page);
  const launch = page.locator('[data-explore=contact]');
  await expect(launch).toBeDisabled();
  await expect.poll(() => Boolean(held)).toBe(true);
  await held!.continue();
  const open = async () => {
    await expect(launch).toBeEnabled({ timeout: 40000 });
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
    await waitForScrollEnd(page);
    await page.waitForTimeout(250);
    await expect(launch).toBeEnabled({ timeout: 40000 });
    if (isMobile) await launch.tap();
    else {
      await page.keyboard.press('Tab');
      await launch.focus();
      await expect(launch).toBeFocused();
      await page.keyboard.press('Enter');
    }
    await expect(page.locator('.inspection-panel')).toBeVisible();
    await page.locator('[data-explore-amount]').focus();
    await page.keyboard.press('End');
    await page.waitForTimeout(1500);
    expect(await visiblePaper(page)).toBeGreaterThan(100);
  };
  await open();
  await page.screenshot({
    path: info.outputPath('late-letter-visible.png'),
    scale: 'css',
  });
  const contextLoss = await page.evaluate(() => {
    const gl = document
      .querySelector<HTMLCanvasElement>('#world-3d')
      ?.getContext('webgl2');
    const extension = gl?.getExtension('WEBGL_lose_context');
    if (!extension) return false;
    Reflect.set(window, '__restore010', () => extension.restoreContext());
    extension.loseContext();
    return true;
  });
  if (contextLoss) {
    await expect(page.locator('.inspection-panel')).toBeHidden();
    await page.waitForTimeout(300);
    await page.evaluate(() => Reflect.get(window, '__restore010')());
    await open();
    await page.screenshot({
      path: info.outputPath('restored-letter-visible.png'),
      scale: 'css',
    });
  }
  await info.attach('context-recovery', {
    body: JSON.stringify({ contextLoss }),
    contentType: 'application/json',
  });
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  ).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
