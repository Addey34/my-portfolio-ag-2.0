import { expect, test, type Page } from '@playwright/test';
import { openRail, waitForScrollEnd } from './scroll-settle';

test.use({ video: 'on' });

test('index unique : étapes lisibles, clavier, fermeture et navigation inverse', async ({
  page,
}, info) => {
  test.setTimeout(150000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60000 });
  const mobile = await page.locator('.rail__toggle').isVisible();
  await openRail(page);
  const labels = page.locator('.rail__map .rail__label');
  await expect(labels).toHaveCount(10);
  for (const label of await labels.all()) {
    await expect(label).toHaveCSS('opacity', '1');
    const box = await label.boundingBox();
    expect(box?.width).toBeGreaterThan(30);
  }
  await page.screenshot({
    path: info.outputPath('index-fr.png'),
    scale: 'css',
  });
  if (mobile) {
    await page.keyboard.press('Escape');
    await expect(page.locator('.rail__toggle')).toBeFocused();
    await expect(page.locator('.rail__toggle')).toHaveAttribute(
      'aria-expanded',
      'false'
    );
  }
  for (const id of [
    'stack',
    'projects-intro',
    'galaxy',
    'contact',
    'studies',
    'intro',
    'top',
  ]) {
    await openRail(page);
    const link = page.locator(`[data-rail="${id}"]`);
    await link.focus();
    await page.keyboard.press('Enter');
    await waitForScrollEnd(page);
    await expect(link).toHaveAttribute('aria-current', 'location');
    if (mobile)
      await expect(page.locator('.rail__toggle')).toHaveAttribute(
        'aria-expanded',
        'false'
      );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth
      )
    ).toBeLessThanOrEqual(1);
  }
  await page.locator('#lang-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await openRail(page);
  await expect(page.locator('[data-rail="intro"]')).toHaveText(/Approach/);
  await page.screenshot({
    path: info.outputPath('index-en.png'),
    scale: 'css',
  });
  if (mobile) await page.keyboard.press('Escape');
  await page.locator('#controls-open').click();
  const modes = page.locator('.controls__select');
  await modes.selectOption('fade');
  await expect(page.locator('html')).toHaveAttribute(
    'data-transition-mode',
    'fade'
  );
  await modes.selectOption('story');
  await expect(page.locator('html')).toHaveAttribute(
    'data-transition-mode',
    'story'
  );
  expect(errors).toEqual([]);
});

/** Vrai défilement : aucun remplacement de matrice ou style de la scène. */
async function wheelTo(
  page: Page,
  id: string,
  fraction: number
): Promise<void> {
  const delta = await page
    .locator('#' + id)
    .evaluate(
      (element, fraction) =>
        element.getBoundingClientRect().top - innerHeight * fraction,
      fraction
    );
  await page.mouse.wheel(0, delta);
  await waitForScrollEnd(page);
}

for (const reduced of [false, true])
  test(`raccords du récit : aller, interruption et retour${reduced ? ' en mouvement réduit' : ''}`, async ({
    page,
  }, info) => {
    test.setTimeout(180000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60000 });
    for (const [target, fraction] of [
      ['galaxy', 0.39],
      ['contact', 0.5],
    ] as const) {
      for (const [step, offset] of [
        0.95,
        fraction,
        0.95,
        fraction,
        0,
      ].entries()) {
        await wheelTo(page, target, offset);
        await expect(page.locator('canvas#world-3d')).toBeVisible();
        await page.screenshot({
          path: info.outputPath(`${target}-${step}.png`),
          scale: 'css',
        });
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth - innerWidth
          )
        ).toBeLessThanOrEqual(1);
      }
    }
    for (const id of [
      'studies',
      'magnotes',
      'ludora',
      'galaxy',
      'projects-intro',
      'freelance',
      'stack',
      'intro',
      'top',
    ])
      await wheelTo(page, id, 0);
    await expect(page.locator('[data-rail=top]')).toHaveAttribute(
      'aria-current',
      'location'
    );
    await page.goto('/#galaxy');
    await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60000 });
    await expect(page.locator('#galaxy .chapter__name')).toBeInViewport();
    expect(errors).toEqual([]);
  });
