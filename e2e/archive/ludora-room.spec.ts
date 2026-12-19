import { expect, test, type Page } from '@playwright/test';

/**
 * PORT-3D-LUDORA-001 — la « salle des règles » du parcours modulaire : un jeu par graine, un cartel par langue,
 * des raccords réversibles avec Galaxy et MagNotes, et un contenu lisible sans WebGL.
 */
const GAMES = [
  { seed: 0, fr: 'Puissance 4', en: 'Connect 4' },
  { seed: 1, fr: 'Nim', en: 'Nim' },
  { seed: 3, fr: 'Lights Out', en: 'Lights Out' },
] as const;

const url = (seed: number, lang: 'fr' | 'en' = 'fr'): string =>
  `${lang === 'en' ? '/en/' : '/'}?parcours=horloge&stack=modulaire&heure=10:09:30&seed=${seed}`;

async function boot(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90_000 });
  await page.addStyleTag({
    content:
      'html,body{scroll-snap-type:none!important;scroll-behavior:auto!important}',
  });
  await expect(page.locator('#world-3d')).toHaveCount(1);
}

/**
 * Défilement progressif (Lenis lit les évènements de défilement) jusqu'au haut d'un chapitre. La cible est
 * remesurée à chaque passe : les images différées déplacent la page pendant le trajet.
 */
async function scrollToChapter(
  page: Page,
  id: string,
  offset = 0
): Promise<void> {
  await page.evaluate(
    async ([chapter, off]) => {
      const node = document.getElementById(chapter as string);
      if (!node) throw new Error(`chapitre introuvable : ${String(chapter)}`);
      const aim = (): number =>
        node.getBoundingClientRect().top +
        scrollY +
        (off as number) * innerHeight;
      const from = scrollY;
      const first = aim();
      for (let i = 1; i <= 12; i += 1) {
        window.scrollTo({
          top: from + ((first - from) * i) / 12,
          behavior: 'instant',
        });
        await new Promise((resolve) => setTimeout(resolve, 70));
      }
      for (let pass = 0; pass < 6 && Math.abs(aim() - scrollY) > 4; pass += 1) {
        window.scrollTo({ top: aim(), behavior: 'instant' });
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
    },
    [id, offset]
  );
}

const formed = (page: Page): Promise<boolean> =>
  page.evaluate(() => document.documentElement.hasAttribute('data-lud-formed'));

for (const game of GAMES) {
  test(`salle des règles : ${game.fr} (graine ${game.seed}), cartel FR et EN`, async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await boot(page, url(game.seed));
    await scrollToChapter(page, 'ludora');
    await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);
    const plaque = page.locator('.exhibit-plaque');
    await expect(plaque.locator('.exhibit-plaque__name')).toHaveText(
      'Salle des règles'
    );
    await expect(plaque.locator('.exhibit-plaque__note')).toContainText(
      game.fr
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth
      )
    ).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);

    await boot(page, url(game.seed, 'en'));
    await scrollToChapter(page, 'ludora');
    await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);
    await expect(plaque.locator('.exhibit-plaque__name')).toHaveText(
      'Rules room'
    );
    await expect(plaque.locator('.exhibit-plaque__note')).toContainText(
      game.en
    );
  });
}

test('raccords : Galaxy → Ludora → MagNotes, puis retour, sans état résiduel', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url(0));
  await scrollToChapter(page, 'galaxy', 0.3);
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          document.documentElement.hasAttribute('data-gal-formed')
        ),
      {
        timeout: 20_000,
      }
    )
    .toBe(true);
  expect(await formed(page)).toBe(false);

  await scrollToChapter(page, 'ludora');
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);

  await scrollToChapter(page, 'magnotes');
  await expect(page.locator('#world-3d')).toHaveCount(1);
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(false);

  // Retour : la salle se reforme, puis Galaxy retrouve sa table.
  await scrollToChapter(page, 'ludora');
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);
  await scrollToChapter(page, 'galaxy', 0.3);
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(false);
  await expect(page.locator('.exhibit-plaque__name')).toHaveText(
    'Table d’échelle'
  );
  expect(errors).toEqual([]);
});

test('sans WebGL et en mouvement réduit : le chapitre Ludora reste lisible', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      type: string,
      ...args: unknown[]
    ) {
      return type.includes('webgl')
        ? null
        : Reflect.apply(original, this, [type, ...args]);
    } as typeof original;
  });
  await page.goto(url(0));
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90_000 });
  await page.locator('#ludora').scrollIntoViewIfNeeded();
  await expect(page.locator('#ludora .chapter__name').first()).toBeVisible();
  await expect(page.locator('#ludora .chapter__exhibit')).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  ).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
