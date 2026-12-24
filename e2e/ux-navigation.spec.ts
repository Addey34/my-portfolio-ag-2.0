import { expect, test } from '@playwright/test';
import { openRail, waitForScrollEnd } from './scroll-settle';

for (const [width, height] of [
  [360, 800],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1440, 900],
] as const) {
  test.describe(`navigation lisible ${width}×${height}`, () => {
    test.use({ viewport: { width, height }, reducedMotion: 'reduce' });

    test('contenu et commandes restent atteignables', async ({
      page,
      isMobile,
    }) => {
      test.setTimeout(90_000);
      await page.goto('/');
      await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
      const rail = page.locator('.rail');
      if (width <= 980) {
        const box = await rail.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.height).toBeLessThanOrEqual(57);
      }

      for (const selector of [
        '.stack-family:last-child',
        '.offer-card:nth-child(2)',
        '.study:first-child',
        '.contact__form-toggle',
      ]) {
        const target = page.locator(selector).first();
        await expect(target).toBeVisible();
        await target.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await expect
          .poll(async () =>
            target.evaluate((el) => {
              const rect = el.getBoundingClientRect();
              const x = rect.left + rect.width / 2;
              const y = rect.top + rect.height / 2;
              const hit = document.elementFromPoint(x, y);
              return (
                y > 0 &&
                y < innerHeight &&
                !!hit &&
                (el === hit || el.contains(hit))
              );
            })
          )
          .toBe(true);
      }

      await page.evaluate(() => window.scrollTo(0, 0));
      const chapter = page.locator('.rail__dot[data-rail="stack"]');
      await openRail(page);
      if (isMobile && width <= 980) {
        await chapter.tap();
      } else {
        await chapter.click();
      }
      await expect.poll(() => new URL(page.url()).hash).toBe('#stack');
      await expect(page.locator('#stack')).toBeInViewport();
      await page.locator('#lang-toggle').click();
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(
        page.locator('.rail__dot[data-rail="studies"]')
      ).toHaveAttribute('aria-label', /AIGen/);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth
        )
      ).toBeLessThanOrEqual(1);
    });
  });
}

test('barre de navigation, sommaire et raccourcis', async ({
  page,
  isMobile,
}) => {
  test.setTimeout(90000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  const activate = async (selector: string) => {
    const control = page.locator(selector);
    if (isMobile) await control.tap();
    else await control.click();
  };
  const map = page.locator('#rail-map');
  if (isMobile) {
    for (const visible of [true, false, true]) {
      await activate('.rail__toggle');
      await expect(map).toBeVisible({ visible });
    }
    await activate('[data-rail="galaxy"]');
    await expect(map).toBeHidden();
    await expect(page).toHaveURL(/#galaxy$/);
    await activate('.rail__toggle');
  }
  await page.locator('[data-rail="top"]').focus();
  await page.keyboard.press('ArrowDown');
  await expect(
    page.locator(isMobile ? '[data-rail="stack"]' : '[data-rail="intro"]')
  ).toBeFocused();
  // Les projets forment un groupe sous Projets ; la flèche suit la grille réelle.
  await expect(page.locator('.rail__dot--sub')).toHaveCount(4);
  await page.locator('[data-rail="projects-intro"]').focus();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('[data-rail="galaxy"]')).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.locator('[data-rail="contact"]')).toBeFocused();
  if (isMobile) {
    await page.keyboard.press('Escape');
    await expect(map).toBeHidden();
    await expect(page.locator('.rail__toggle')).toBeFocused();
  }
  await activate('#controls-open');
  await expect(page.locator('#visual-controls')).toBeVisible();
  await page.keyboard.press('Control+k');
  await expect(page.locator('#visual-controls')).toBeHidden();
  await expect(page.locator('.palette__input')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#controls-open')).toBeFocused();
  await activate('.hud__btn--link');
  await expect(page).toHaveURL(/#contact$/);
  await activate('.wordmark');
  await expect(page).toHaveURL(/#top$/);
  await activate('#lang-toggle');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.rail')).toHaveAccessibleName(/navigation/i);
});

test('le CV et les profils sont à portée de la navigation', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  const compact = await page.locator('.rail__toggle').isVisible();
  await openRail(page);
  const foot = page.locator('.rail__foot');
  await expect(foot).toBeVisible({ visible: compact });
  const resume = compact
    ? foot.locator('a').first()
    : page.locator('.hud__btn--cv');
  await expect(resume).toBeVisible();
  await expect(resume).toHaveAccessibleName(/CV \(PDF/);
  await expect(resume).toHaveAttribute('href', '/cv/adrian-guichard-cv-fr.pdf');
  if (compact) {
    await expect(foot.locator('a')).toHaveText([
      'Mon CV (PDF)',
      'GitHub',
      'LinkedIn',
    ]);
    // Le texte de la page ne transparaît pas sous le sommaire.
    await expect(page.locator('#rail-map')).toHaveCSS(
      'background-color',
      /^rgb\(/
    );
    await page.keyboard.press('Escape');
  }
  await page.locator('#lang-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await openRail(page);
  await expect(resume).toHaveAccessibleName(/résumé \(PDF/);
  await expect(resume).toHaveAttribute('href', '/cv/adrian-guichard-cv-en.pdf');
});

test('la navigation précède le récit et n’affiche qu’une progression', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  // Ordre du document, donc de la touche Tab : en-tête, navigation, contenu.
  expect(
    await page.evaluate(() =>
      [...document.querySelectorAll('body > header, .rail, main')].map(
        (element) => element.localName
      )
    )
  ).toEqual(['header', 'nav', 'main']);
  const compact = await page.locator('.rail__toggle').isVisible();
  await expect(page.locator('.scroll-progress')).toBeVisible({
    visible: !compact,
  });
  const bar = page.locator(
    compact ? '.rail__progress' : '.scroll-progress__bar'
  );
  const reached = () =>
    bar.evaluate((node) => new DOMMatrix(getComputedStyle(node).transform).a);
  expect(await reached()).toBeLessThan(0.05);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect.poll(reached).toBeGreaterThan(0.95);
});

test('un lien interne emmène aussi le focus à destination', async ({
  page,
  browserName,
}) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  const press = async (selector: string) => {
    await page.locator(selector).first().focus();
    await page.keyboard.press('Enter');
  };
  const rail = async () => {
    await openRail(page);
    await press('[data-rail="ludora"]');
  };
  const palette = async () => {
    await page.keyboard.press('Control+k');
    await page.keyboard.type('magnotes');
    await page.keyboard.press('Enter');
  };
  for (const [go, id] of [
    [() => press('.hero__cta--primary'), 'projects-intro'],
    [() => press('.hud__btn--link[href="#contact"]'), 'contact'],
    [rail, 'ludora'],
    [palette, 'magnotes'],
    [() => press('.wordmark'), 'top'],
  ] as const) {
    await go();
    const title = page.locator(`#${id}`).locator('h1, h2, h3').first();
    await expect(title, id).toBeFocused();
    await waitForScrollEnd(page);
    await expect(title, id).toBeInViewport();
    // Tab continue dans le chapitre ; Safari n'y mène que par Option+Tab.
    if (browserName !== 'chromium') continue;
    await page.keyboard.press('Tab');
    expect(
      await page.evaluate(
        (chapter) =>
          document.getElementById(chapter)!.contains(document.activeElement),
        id
      ),
      id
    ).toBe(true);
  }
});

test('l’aimantation des chapitres ne sort jamais le focus de l’écran', async ({
  page,
  isMobile,
}) => {
  test.setTimeout(120_000);
  // Sur ce format, plusieurs liens de bas de carte tombent dans la zone d'aimantation.
  if (!isMobile) await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  // Une première touche : le navigateur sait que la visite se fait au clavier.
  await page.keyboard.press('Tab');
  for (const link of await page
    .locator('.approach-route, .offer-card a, .chapter__exhibit')
    .all()) {
    await link.focus();
    await waitForScrollEnd(page);
    // L'aimantation se décide après 180 ms d'immobilité.
    await page.waitForTimeout(300);
    await waitForScrollEnd(page);
    await expect(link).toBeFocused();
    await expect(link).toBeInViewport({ ratio: 0.95 });
  }
});

test('palette : trouve sans accent et par technologie', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  await page.locator('#palette-open').click();
  const input = page.locator('.palette__input');
  const items = page.locator('.palette__item');
  await input.fill('competences');
  await expect(items).toHaveText([/^Compétences/]);
  // Une technologie mène aux compétences et aux projets qui l'emploient.
  await input.fill('mongodb');
  await expect(items).toHaveText(['Compétences MongoDB', 'MagNotes MongoDB']);
  await input.fill('cobol');
  await expect(items).toHaveCount(0);
  await expect(page.locator('.palette__empty')).toHaveText('Aucun résultat.');
  await input.fill('nakama');
  await items.filter({ hasText: 'Ludora' }).click();
  await expect(page).toHaveURL(/#ludora$/);
  await expect(page.locator('.palette')).toBeHidden();
});

test('colophon : contact, palette, fermeture et retour du focus', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  await expect(page.locator('.hud__btn--github').first()).toHaveAttribute(
    'href',
    'https://github.com/Addey34'
  );
  const dialog = page.locator('#colophon');
  const trigger = page.locator('[data-colophon-open]');
  await trigger.evaluate((node: HTMLElement) => node.focus());
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.colophon__list li')).toHaveCount(7);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
  // L'alias façon terminal ouvre le même colophon depuis la palette.
  await page.keyboard.press('Control+k');
  await page.locator('.palette__input').fill('cat readme');
  await expect(page.locator('.palette__item')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(dialog).toBeVisible();
  await dialog.locator('[data-colophon-close]').click();
  await expect(dialog).toBeHidden();
  await page.locator('#lang-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(trigger).toHaveText('How this site is built');
});
