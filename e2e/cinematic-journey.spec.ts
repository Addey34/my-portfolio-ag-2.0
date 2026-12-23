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
  await expect(labels).toHaveCount(11);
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
    'opensource',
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
    if (id === 'projects-intro')
      await expect(page.locator('#inspection-panel')).toBeHidden();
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
    if (id === 'stack') {
      // Le « + » de la baie ouvre la vue 3D.
      const launch = page.locator('.ag-lens[data-piece="stack"]');
      await expect(launch).toBeEnabled({ timeout: 40000 });
      await launch.click();
      await expect(page.locator('#inspection-panel')).toBeVisible();
    }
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

/** Défilement observé, sans remplacer de matrice ou style de la scène. */
async function wheelTo(
  page: Page,
  id: string,
  fraction: number,
  webkitInput: boolean
): Promise<void> {
  const distance = () =>
    page
      .locator('#' + id)
      .evaluate(
        (element, fraction) =>
          element.getBoundingClientRect().top - innerHeight * fraction,
        fraction
      );
  {
    const delta = await distance();
    if (Math.abs(delta) < 12) return;
    // WebKit mobile interdit mouse.wheel : utiliser le chemin Lenis existant,
    // sans prétendre qualifier un geste tactile iOS natif.
    if (webkitInput)
      await page.evaluate((delta) => {
        if (document.documentElement.classList.contains('lenis'))
          window.dispatchEvent(
            new WheelEvent('wheel', {
              deltaY: delta,
              bubbles: true,
              cancelable: true,
            })
          );
        else scrollBy(0, delta);
      }, delta);
    // Le protocole Chromium mobile exprime ici sa molette en pixels physiques
    // (5965,9 demandés → 2272 CSS observés à DPR 2,625 dans la trace).
    else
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
  // Une position immobile pendant huit rAF n'établit pas l'arrivée de Lenis.
  // Près d'un point d'accroche, la page ne s'y repose que 180 ms avant de se
  // caler : l'arrivée se guette de près.
  await expect
    .poll(async () => Math.abs(await distance()), {
      message: `Position réelle de #${id}`,
      timeout: 10000,
      intervals: [50],
    })
    .toBeLessThan(20);
  await waitForScrollEnd(page);
}

for (const reduced of [false, true])
  test(`raccords du récit : aller, interruption et retour${reduced ? ' en mouvement réduit' : ''}`, async ({
    page,
    browserName,
    isMobile,
  }, info) => {
    test.setTimeout(180000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60000 });
    for (const [target, fraction] of [
      ['galaxy', 0.39],
      ['contact', isMobile ? 0.35 : 0.5],
    ] as const) {
      for (const [step, offset] of [
        0.95,
        fraction,
        0.95,
        fraction,
        0,
      ].entries()) {
        await wheelTo(
          page,
          target,
          offset,
          browserName === 'webkit' && isMobile
        );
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
      'opensource',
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
      await wheelTo(page, id, 0, browserName === 'webkit' && isMobile);
    await expect(page.locator('[data-rail=top]')).toHaveAttribute(
      'aria-current',
      'location'
    );
    // Une entrée profonde est un nouveau document, pas un changement de hash
    // pendant que Lenis finit encore une impulsion de molette.
    await page.goto('about:blank');
    await page.goto('/#galaxy');
    await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60000 });
    await expect(page.locator('#galaxy .chapter__name')).toBeInViewport();
    expect(errors).toEqual([]);
  });
