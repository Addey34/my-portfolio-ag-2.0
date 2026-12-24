import { expect, test, type Page } from '@playwright/test';
import { journey, letterFormed } from './journey';

/** Pixels de la sculpture réellement dessinés : la page avec, puis sans la toile. */
async function drawnPixels(page: Page): Promise<number> {
  const story = await journey(page);
  if (!story) throw new Error('Récit indisponible');
  const { left, right } = story.box;
  const canvas = page.locator('#world-3d');
  const frame = await canvas.boundingBox();
  if (!frame) throw new Error('Toile absente');
  const clip = {
    x: Math.max(0, left),
    y: Math.max(0, frame.y),
    width: right - Math.max(0, left),
    height: Math.min(frame.height, page.viewportSize()!.height),
  };
  const shown = await page.screenshot({ clip, scale: 'css' });
  await canvas.evaluate((node: HTMLElement) => {
    node.style.opacity = '0';
  });
  const empty = await page.screenshot({ clip, scale: 'css' });
  await canvas.evaluate((node: HTMLElement) => {
    node.style.opacity = '';
  });
  return page.evaluate(
    async (sources) => {
      const [a, b] = await Promise.all(
        sources.map(async (source) => {
          const image = new Image();
          image.src = `data:image/png;base64,${source}`;
          await image.decode();
          const sheet = document.createElement('canvas');
          sheet.width = image.width;
          sheet.height = image.height;
          const context = sheet.getContext('2d')!;
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, image.width, image.height).data;
        })
      );
      let count = 0;
      for (let i = 0; i < a.length; i += 4)
        if (
          Math.abs(a[i] - b[i]) +
            Math.abs(a[i + 1] - b[i + 1]) +
            Math.abs(a[i + 2] - b[i + 2]) >
          60
        )
          count++;
      return count;
    },
    [shown, empty].map((image) => image.toString('base64'))
  );
}

test('préparer une pièce ne touche pas à celle qui est affichée', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // Le signal part juste après la pose hors écran de la pièce préparée.
  await page.addInitScript(() => {
    const widths: number[] = [];
    Reflect.set(window, '__widths', widths);
    window.addEventListener('object-exploration-ready', () => {
      const { left, right } = window.__journey!.state().box;
      widths.push(Math.round(right - left));
    });
  });
  await page.goto('/?trace#stack');
  const widths = () =>
    page.evaluate(() => Reflect.get(window, '__widths') as number[]);
  await expect
    .poll(async () => (await widths()).length, { timeout: 60_000 })
    .toBeGreaterThan(5);
  const { shown, box } = (await journey(page))!;
  expect(shown).toBe('stack');
  expect([...new Set(await widths())]).toEqual([
    Math.round(box.right - box.left),
  ]);
});

test('la scène se reconstruit après une perte du contexte graphique', async ({
  page,
}, info) => {
  test.setTimeout(150_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?trace#contact');
  await expect.poll(() => letterFormed(page), { timeout: 60_000 }).toBe(true);
  await expect(page.locator('#world-3d')).toBeVisible();
  let before = 0;
  await expect
    .poll(async () => (before = await drawnPixels(page)), { timeout: 20_000 })
    .toBeGreaterThan(3000);

  const lens = page.locator('.ag-lens[data-piece="contact"]');
  await lens.evaluate((node: HTMLElement) => node.click());
  await expect(page.locator('#ag-view .ag-surface')).toBeVisible();
  const lost = await page.evaluate(() => {
    const extension = document
      .querySelector<HTMLCanvasElement>('#world-3d')
      ?.getContext('webgl2')
      ?.getExtension('WEBGL_lose_context');
    if (!extension) return false;
    Reflect.set(window, '__restore', () => extension.restoreContext());
    extension.loseContext();
    return true;
  });
  test.skip(!lost, 'Extension WEBGL_lose_context absente de ce moteur.');

  // Pendant la perte : la vue se ferme et la page reste entièrement utilisable.
  await expect(page.locator('#ag-view[open]')).toHaveCount(0);
  await expect(page.locator('#world-3d')).toBeHidden();
  await expect(page.locator('[data-contact-primary]')).toBeVisible();
  await page.evaluate(() => Reflect.get(window, '__restore')());

  await expect(page.locator('#world-3d')).toBeVisible({ timeout: 60_000 });
  await expect.poll(() => letterFormed(page), { timeout: 60_000 }).toBe(true);
  await expect
    .poll(() => drawnPixels(page), { timeout: 20_000 })
    .toBeGreaterThan(before * 0.8);
  await page.screenshot({ path: info.outputPath('lettre-restauree.png') });
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});
