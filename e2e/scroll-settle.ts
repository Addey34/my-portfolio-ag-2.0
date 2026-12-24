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

/** L'application démarre après la première image, parfois après `load`. */
export async function appStarted(page: Page): Promise<void> {
  await expect(page.locator('html')).toHaveClass(/(^| )js( |$)/, {
    timeout: 30_000,
  });
}

/** Ouvre l'index tactile avant de choisir un lien, comme un visiteur. */
export async function openRail(page: Page): Promise<void> {
  await appStarted(page);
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
export async function waitForScrollEnd(
  page: Page,
  timeout?: number
): Promise<void> {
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
      { intervals: [50], timeout }
    )
    .toBeGreaterThanOrEqual(3);
}

/**
 * Amène un bloc dans la bande de lecture, comme un visiteur qui avance : une
 * touche neutre met fin à l'arrivée maintenue, puis on essaie le bloc sous la
 * barre du haut, au-dessus de la barre de sections, puis au centre. L'aimant
 * des chapitres (ScrollChoreographer) peut recaler une position proche d'un
 * début de chapitre : on garde la première position où le bloc reste dégagé.
 * Si les bandes 3D s'installent pendant l'essai, le premier placement est rejoué.
 */
export async function readBelowHud(page: Page, node: Locator): Promise<void> {
  await page.keyboard.press('Shift');
  for (const place of ['top', 'bottom', 'center', 'top'] as const) {
    await node.evaluate((element, where) => {
      const rect = element.getBoundingClientRect();
      const rail = document.querySelector('.rail')?.getBoundingClientRect();
      const floor = rail && rail.top > innerHeight / 2 ? rail.top : innerHeight;
      const goal =
        where === 'top'
          ? 96
          : where === 'bottom'
            ? floor - 16 - rect.height
            : (innerHeight - rect.height) / 2;
      window.scrollTo({
        top: rect.top + window.scrollY - goal,
        behavior: 'instant',
      });
    }, place);
    await waitForScrollEnd(page);
    // L'aimant décide après 180 ms d'immobilité : laisser passer cette fenêtre.
    await page.waitForTimeout(400);
    await waitForScrollEnd(page);
    const clear = await node.evaluate((element) => {
      const rect = element.getBoundingClientRect();
      const rail = document.querySelector('.rail')?.getBoundingClientRect();
      const floor = rail && rail.top > innerHeight / 2 ? rail.top : innerHeight;
      return (
        rect.top >= 80 &&
        rect.bottom <= floor &&
        element.contains(
          document.elementFromPoint(
            rect.x + rect.width / 2,
            rect.y + rect.height / 2
          )
        )
      );
    });
    if (clear) return;
  }
}
