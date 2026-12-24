import { expect, test } from '@playwright/test';

test('volets latéraux au clavier et retour au bouton après redimensionnement', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop-chromium');
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto('/');
  await expect(page.locator('.chapter .chapter__name')).toHaveText([
    'Galaxy',
    'Ludora',
    'MagNotes',
  ]);
  await expect(
    page.locator('#siteguardian, [href="#siteguardian"]')
  ).toHaveCount(0);
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  await expect(page.locator('.case-open')).toHaveCount(4);
  for (const id of ['galaxy', 'ludora', 'magnotes', 'imagegeneratorlocal']) {
    const section = page.locator('#' + id);
    const trigger = section.locator('.case-open');
    await trigger.focus();
    await page.keyboard.press('Enter');
    await expect(
      section.locator('dialog .ledger__row--evidence')
    ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.locator('.case-open')).toHaveCount(4);
  await page.locator('#imagegeneratorlocal .case-open').press('Enter');
  await expect(page.locator('#imagegeneratorlocal .ledger')).toBeVisible();
});

test('dossiers bilingues : décisions, preuves, limites et détails accessibles', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('.chapter .chapter__name')).toHaveText([
    'Galaxy',
    'Ludora',
    'MagNotes',
  ]);
  await expect(
    page.locator('#siteguardian, [href="#siteguardian"]')
  ).toHaveCount(0);
  await page
    .locator('#boot-loader')
    .waitFor({ state: 'hidden', timeout: 30_000 });
  for (const [id, name] of [['imagegeneratorlocal', 'AIGen']] as const) {
    const article = page.locator(`#${id}`);
    await expect(article).toHaveAccessibleName(name);
    await expect(article.locator('.technical')).toHaveCount(0);
    const trigger = article.locator('.case-open');
    await trigger.press('Enter');
    await expect(article.locator('.study__limit')).toBeVisible();
    await expect(article.locator('.ledger__row')).toHaveCount(4);
    await expect(article.locator('.ledger__row--evidence')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    const link = article.locator('.study__links a');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  }
  await expect(
    page.locator('#imagegeneratorlocal .study__highlight')
  ).toContainText('sans compte');
  await page.locator('#lang-toggle').click();
  await expect(page.locator('#imagegeneratorlocal .case-open')).toContainText(
    'View details'
  );
  await expect(
    page.locator('#imagegeneratorlocal .study__limit')
  ).toContainText('public service');
  await expect(page.locator('#imagegeneratorlocal .study__links a')).toHaveText(
    'Open AIGen (in French)'
  );
  await page
    .locator('#contact')
    .evaluate((node) =>
      node.scrollIntoView({ block: 'center', behavior: 'instant' })
    );
  await expect(page.locator('[data-rail="contact"]')).toHaveAttribute(
    'aria-current',
    'location'
  );
});

test('petit écran sans WebGL : liens et fiches utilisables sans collision avec le rail', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      type: string,
      ...args: unknown[]
    ) {
      if (type.includes('webgl')) return null;
      return Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.goto('/');
  await expect(page.locator('.chapter .chapter__name')).toHaveText([
    'Galaxy',
    'Ludora',
    'MagNotes',
  ]);
  await expect(
    page.locator('#siteguardian, [href="#siteguardian"]')
  ).toHaveCount(0);
  await page
    .locator('#boot-loader')
    .waitFor({ state: 'hidden', timeout: 30_000 });
  for (const locale of ['fr', 'en']) {
    if (locale === 'en') await page.locator('#lang-toggle').click();
    for (const id of ['imagegeneratorlocal']) {
      const article = page.locator(`#${id}`);
      for (const control of [article.locator('.study__links a')]) {
        await control.evaluate((node) =>
          node.scrollIntoView({ block: 'center', behavior: 'instant' })
        );
        await expect
          .poll(() =>
            control.evaluate((node) => {
              const r = node.getBoundingClientRect();
              return node.contains(
                document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
              );
            })
          )
          .toBe(true);
        const box = await control.boundingBox();
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
      await expect(page.locator('[data-rail="studies"]')).toHaveAttribute(
        'aria-current',
        'location'
      );
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth
      )
    ).toBeLessThanOrEqual(1);
  }
});

test('libellé de capture MagNotes : contraste WCAG AA en FR et EN', async ({
  page,
}) => {
  await page.goto('/');
  await page
    .locator('#boot-loader')
    .waitFor({ state: 'hidden', timeout: 30_000 });
  const badge = page.locator('#magnotes .chapter__exhibit-badge');
  for (const locale of ['fr', 'en']) {
    if (locale === 'en') await page.locator('#lang-toggle').click();
    const ratio = await badge.evaluate((node) => {
      const channels = (css: string) => css.match(/[\d.]+/g)!.slice(0, 3);
      const luminance = (css: string) => {
        const [r, g, b] = channels(css).map((value) => {
          const v = Number(value) / 255;
          return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const text = luminance(getComputedStyle(node).color);
      const frame = luminance(
        getComputedStyle(node.closest('.chapter__exhibit')!).backgroundColor
      );
      return (Math.max(text, frame) + 0.05) / (Math.min(text, frame) + 0.05);
    });
    expect(ratio).toBeGreaterThanOrEqual(4.5);
  }
});
