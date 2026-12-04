import { expect, type Locator, type Page } from '@playwright/test';

/** Un vrai toucher, après contrôle du point dans la bande de lecture. */
export async function tapInReadingBand(
  page: Page,
  node: Locator
): Promise<void> {
  await expect(node).toBeEnabled();
  await expect
    .poll(() =>
      node.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return element.contains(
          document.elementFromPoint(x + width / 2, y + height / 2)
        );
      })
    )
    .toBe(true);
  const rect = await node.boundingBox();
  if (!rect) throw new Error('Commande sans géométrie');
  await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
}

/** Ouvre l'index tactile avant de choisir un lien, comme un visiteur. */
export async function openRail(page: Page): Promise<void> {
  const toggle = page.locator('.rail__toggle');
  if (
    (await toggle.isVisible()) &&
    !(await page
      .locator('.rail__map')
      .evaluate((el) => el.matches(':popover-open')))
  ) {
    await toggle.click();
    await page.waitForFunction(
      () =>
        document
          .querySelector('.rail__toggle')
          ?.getAttribute('aria-expanded') === 'true'
    );
  }
}

/**
 * La position doit rester stable sur plusieurs relevés. Les relevés côté test
 * continuent si WebKit suspend les images de l'onglet pendant une capture.
 */
export async function waitForScrollEnd(page: Page): Promise<void> {
  let last = Number.NaN;
  let stable = 0;
  await expect
    .poll(
      async () => {
        const { y, moving } = await page.evaluate(() => ({
          y: window.scrollY,
          moving: document.documentElement.classList.contains('lenis-smooth'),
        }));
        stable = !moving && Math.abs(y - last) < 0.5 ? stable + 1 : 0;
        last = y;
        return stable;
      },
      { intervals: [50] }
    )
    .toBeGreaterThanOrEqual(3);
}
