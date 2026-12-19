import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { waitForScrollEnd } from '../scroll-settle';

interface LetterPose {
  weight: number;
  hinge: number;
  paperVisible: boolean;
}

// La zone centrale exclut légende, cadre et panneau HTML : seul le papier 3D
// peut y produire une surface claire. Aucun changement CSS avant sa capture.
async function sculpturePixels(page: Page, info: TestInfo, name: string) {
  const stage = await page.locator('.inspection-stage').boundingBox();
  if (!stage) throw new Error('Fenêtre sculpturale absente');
  const png = await page.screenshot({
    path: info.outputPath(`${name}.png`),
    scale: 'css',
  });
  const metrics = await page.evaluate(
    async ({ source, stage }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${source}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Lecture PNG indisponible');
      ctx.drawImage(image, 0, 0);
      const roi = {
        x: Math.ceil(stage.x + stage.width * 0.3),
        y: Math.ceil(stage.y + 44),
        width: Math.floor(stage.width * 0.4),
        height: Math.floor(stage.height - 52),
      };
      const pixels = ctx.getImageData(roi.x, roi.y, roi.width, roi.height).data;
      let paper = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 120 && pixels[i + 1] > 90 && pixels[i + 2] < pixels[i])
          paper++;
      }
      return { roi, paper, area: roi.width * roi.height };
    },
    { source: png.toString('base64'), stage }
  );
  await info.attach(`${name}-pixels`, {
    body: JSON.stringify(metrics, null, 2),
    contentType: 'application/json',
  });
  return metrics;
}

test.use({ video: 'on' });
for (const mode of ['normal', 'reduced'] as const) {
  test(`papier réellement composé après redimensionnements : ${mode}`, async ({
    page,
    isMobile,
  }, info) => {
    test.setTimeout(180000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (mode === 'reduced')
      await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60000 });
    const launch = page.locator('[data-explore="contact"]');
    const close = page.locator('[data-explore-close]');
    const pose = () =>
      page
        .locator('#world-3d')
        .evaluate(
          (el) =>
            JSON.parse(
              (el as HTMLElement).dataset.explorationPose ?? '{}'
            ) as LetterPose
        );
    const open = async () => {
      await page.locator('.hud__btn--link').click();
      await waitForScrollEnd(page);
      await expect(launch).toBeEnabled({ timeout: 40000 });
      if (isMobile) await launch.tap();
      else {
        await launch.focus();
        await page.keyboard.press('Enter');
      }
      await expect.poll(async () => (await pose()).weight).toBe(1);
      await page.locator('[data-explore-amount]').focus();
      await page.keyboard.press('End');
      await expect.poll(async () => (await pose()).hinge).toBeGreaterThan(2.5);
      await page.waitForTimeout(1200);
    };
    await open();
    // La référence est photographiée sans modifier ses couches de composition.
    await page.screenshot({
      path: info.outputPath('initial.png'),
      scale: 'css',
    });
    await close.click();
    await open();
    for (const [index, size] of [
      { width: 360, height: 640 },
      { width: 640, height: 360 },
      { width: 360, height: 640 },
      { width: 640, height: 360 },
    ].entries()) {
      await page.setViewportSize(size);
      await expect(page.locator('.inspection-panel')).toBeHidden();
      await open();
      const pixels = await sculpturePixels(
        page,
        info,
        `letter-${index}-${size.width}x${size.height}`
      );
      expect(
        pixels.paper,
        'Le papier 3D doit être visible dans la capture composée, hors HTML'
      ).toBeGreaterThan(100);
      expect(pixels.paper / pixels.area).toBeGreaterThan(0.02);
      await close.click();
      await expect(launch).toBeFocused();
      await expect.poll(async () => (await pose()).paperVisible).toBe(false);
      await page.screenshot({
        path: info.outputPath(`narrative-${index}.png`),
        scale: 'css',
      });
      await expect(page.locator('#contact')).toBeInViewport();
      await open();
    }
    // Contrôle négatif : le panneau reste inchangé, mais cacher uniquement le
    // canvas doit faire échouer exactement le même contrôle de surface claire.
    await page.locator('#world-3d').evaluate((el) => {
      el.style.visibility = 'hidden';
    });
    const absent = await sculpturePixels(page, info, 'negative-canvas-hidden');
    expect(absent.paper).toBeLessThanOrEqual(100);
    await page.locator('#world-3d').evaluate((el) => {
      el.style.visibility = '';
    });
    await page.keyboard.press('Escape');
    await expect(launch).toBeFocused();
    expect(await page.locator('canvas').count()).toBe(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth
      )
    ).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}
