import { expect, test } from '@playwright/test';
import { waitForScrollEnd } from './scroll-settle';

test.use({ reducedMotion: 'reduce', video: 'on' });

for (const kind of ['galaxy', 'ludora', 'magnotes']) {
  test(`examen spatial de ${kind}`, async ({ page, isMobile }, info) => {
    test.setTimeout(120000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && /shader|webgl/i.test(message.text()))
        errors.push(message.text());
    });
    await page.addInitScript(() => {
      window.addEventListener(
        'world-resources-ready',
        () => {
          document.documentElement.dataset.proofResourcesReady = 'true';
        },
        { once: true }
      );
    });
    await page.goto('/#' + kind);
    await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60000 });
    await expect(page.locator('html')).toHaveAttribute(
      'data-proof-resources-ready',
      'true',
      { timeout: 60000 }
    );
    await waitForScrollEnd(page);
    const launch = page.locator(`[data-explore="${kind}"]`);
    await expect(launch).toBeEnabled({ timeout: 60000 });
    await page.screenshot({
      path: info.outputPath('narrative.png'),
      scale: 'css',
    });
    if (isMobile) await launch.tap();
    else {
      await launch.evaluate((el) => el.focus({ preventScroll: true }));
      await page.keyboard.press('Enter');
    }
    const stage = page.locator('.inspection-stage');
    await expect(stage).toBeVisible();
    const bounds = await stage.boundingBox();
    if (!bounds) throw Error('Fenêtre absente');
    const pose = async () =>
      JSON.parse(
        (await page
          .locator('#world-3d')
          .getAttribute('data-exploration-pose')) ?? '{}'
      ) as {
        kind: string;
        weight: number;
        selected: number;
        parts: { screen: [number, number] }[];
      };
    await expect.poll(async () => (await pose()).weight).toBe(1);
    const inspection = await page.screenshot({
      path: info.outputPath('inspection.png'),
      scale: 'css',
    });
    const amount = page.locator('[data-explore-amount]');
    await amount.press('End');
    await expect(amount).toHaveValue('100');
    const select = page.locator('[data-explore-part="1"]');
    await select.press('Enter');
    await expect(select).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(async () => (await pose()).selected).toBe(1);
    const changed = await page.screenshot({
      path: info.outputPath('manipulated.png'),
      scale: 'css',
    });
    const world = page.locator('#world-3d');
    await world.evaluate((el) => (el.style.visibility = 'hidden'));
    const hidden = await page.screenshot({
      path: info.outputPath('canvas-hidden.png'),
      scale: 'css',
    });
    await world.evaluate((el) => (el.style.visibility = ''));
    const pixels = await page.evaluate(
      async ({ sources, rect }) => {
        const [before, after, negative] = await Promise.all(
          sources.map(async (source) => {
            const img = new Image();
            img.src = 'data:image/png;base64,' + source;
            await img.decode();
            return img;
          })
        );
        const canvas = document.createElement('canvas');
        canvas.width = after.width;
        canvas.height = after.height;
        const ctx = canvas.getContext('2d')!;
        const read = (img: HTMLImageElement) => {
          ctx.drawImage(img, 0, 0);
          return ctx.getImageData(
            rect.x + 15,
            rect.y + 46,
            Math.floor(rect.width - 30),
            Math.floor(rect.height - 66)
          ).data;
        };
        const original = read(before),
          modified = read(after),
          absent = read(negative);
        const diff = (a: Uint8ClampedArray, b: Uint8ClampedArray, i: number) =>
          Math.max(
            Math.abs(a[i] - b[i]),
            Math.abs(a[i + 1] - b[i + 1]),
            Math.abs(a[i + 2] - b[i + 2])
          );
        let visible = 0,
          moved = 0;
        for (let i = 0; i < modified.length; i += 4) {
          if (diff(modified, absent, i) > 32) visible++;
          if (
            diff(modified, original, i) > 32 &&
            Math.max(diff(modified, absent, i), diff(original, absent, i)) > 32
          )
            moved++;
        }
        return { visible, moved };
      },
      {
        sources: [inspection, changed, hidden].map((x) => x.toString('base64')),
        rect: bounds,
      }
    );
    await info.attach('pixels', {
      body: JSON.stringify(pixels),
      contentType: 'application/json',
    });
    expect(pixels.visible).toBeGreaterThan(80);
    expect(pixels.moved).toBeGreaterThan(80);
    await page.locator('[data-explore-reset]').press('Enter');
    await expect(amount).toHaveValue('0');
    await expect.poll(async () => (await pose()).selected).toBe(0);
    const { parts } = await pose();
    const target = kind === 'galaxy' ? undefined : parts[1]?.screen;
    const samples = target
      ? [
          [target[0], target[1]],
          ...[-12, 0, 12].flatMap((dx) =>
            [-12, 0, 12].map((dy) => [target[0] + dx, target[1] + dy])
          ),
        ]
      : [];
    for (let y = 0.3; y <= 0.92; y += 0.07)
      for (let x = 0.24; x <= 0.8; x += 0.06)
        samples.push([
          bounds.x + bounds.width * x,
          bounds.y + bounds.height * y,
        ]);
    let hit: [number, number] | undefined;
    for (const [x, y] of samples) {
      if (
        x <= bounds.x ||
        x >= bounds.x + bounds.width ||
        y <= bounds.y ||
        y >= bounds.y + bounds.height
      )
        continue;
      if (isMobile) {
        await page.touchscreen.tap(x, y);
      } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
      }
      const selected = await page
        .locator('[data-explore-part="0"]')
        .getAttribute('aria-pressed');
      if (selected === 'false') {
        hit = [x, y];
        if (!isMobile) await page.mouse.move(x + 55, y, { steps: 5 });
      }
      if (!isMobile) await page.mouse.up();
      if (hit) {
        break;
      }
    }
    expect(
      hit,
      'Une maille secondaire reçoit la sélection réelle'
    ).toBeDefined();
    if (hit && !isMobile) {
      await expect(amount).not.toHaveValue('0');
      await page.screenshot({
        path: info.outputPath('pointer-drag.png'),
        scale: 'css',
      });
    }
    await page.keyboard.press('Escape');
    await expect(stage).toBeHidden();
    await expect(launch).toBeFocused();
    await page.screenshot({
      path: info.outputPath('restored.png'),
      scale: 'css',
    });
    expect(errors).toEqual([]);
  });
}
