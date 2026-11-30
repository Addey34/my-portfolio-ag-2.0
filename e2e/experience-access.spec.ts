import { expect, test } from '@playwright/test';

test('la lettre ultra-large laisse une colonne à la sculpture', async ({
  page,
}) => {
  await page.setViewportSize({ width: 3440, height: 1440 });
  await page.goto('/#contact');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60000 });
  const paper = await page.locator('.contact__letter').boundingBox();
  if (!paper) throw new Error('Lettre absente');
  expect(paper.x + paper.width).toBeLessThan(3440 * 0.64);
});

test('les dossiers et la correspondance libèrent la colonne de navigation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 861, height: 768 });
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60000 });
  const rail = await page.locator('.rail').boundingBox();
  if (!rail) throw new Error('Rail absent');
  const plaque = await page.locator('.exhibit-plaque').boundingBox();
  if (!plaque) throw new Error('Cartel absent');
  expect(plaque.y).toBeGreaterThanOrEqual(rail.y + rail.height);
  for (const id of ['galaxy', 'ludora', 'magnotes', 'studies', 'contact']) {
    const title = page
      .locator('#' + id)
      .getByRole('heading')
      .first();
    const left = await title.evaluate((el) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      return range.getBoundingClientRect().left;
    });
    expect(left, id).toBeGreaterThanOrEqual(rail.x + rail.width);
  }
});

test.use({
  viewport: { width: 320, height: 568 },
  reducedMotion: 'reduce',
  video: 'on',
});

for (const missing of ['api', 'selector']) {
  test(`index HTML avec capacité absente (${missing})`, async ({
    page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((mode) => {
      if (mode === 'api') {
        Object.defineProperty(HTMLElement.prototype, 'showPopover', {
          value: undefined,
        });
      } else {
        const supports = CSS.supports.bind(CSS);
        CSS.supports = (...args: string[]) =>
          args[0] !== 'selector(:popover-open)' &&
          (args.length === 1 ? supports(args[0]) : supports(args[0], args[1]));
        const matches = Element.prototype.matches;
        Element.prototype.matches = function (selector) {
          if (selector === ':popover-open')
            throw new DOMException('Unsupported selector', 'SyntaxError');
          return matches.call(this, selector);
        };
      }
    }, missing);
    await page.goto('/');
    await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60000 });
    const toggle = page.locator('.rail__toggle');
    const map = page.locator('#rail-map');
    await toggle.press('Enter');
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(map).toHaveClass(/rail__map--fallback/);
    await expect(map.getByRole('link')).toHaveCount(10);
    await expect(map.locator('[aria-current]')).toBeFocused();
    await page.screenshot({ path: info.outputPath('index.png') });
    await page.keyboard.press('Escape');
    await expect(map).toBeHidden();
    await expect(toggle).toBeFocused();
    await toggle.press('Enter');
    await map.locator('[href="#studies"]').press('Enter');
    await expect(page).toHaveURL(/#studies$/);
    await expect(toggle).toBeFocused();
    await page.setViewportSize({ width: 1024, height: 768 });
    await expect(map.getByRole('link')).toHaveCount(10);
    await page.setViewportSize({ width: 640, height: 360 });
    await expect(map).toBeHidden();
    expect(errors).toEqual([]);
  });
}
