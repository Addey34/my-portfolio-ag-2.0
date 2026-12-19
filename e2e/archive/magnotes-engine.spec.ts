import { expect, test, type Page } from '@playwright/test';

/**
 * PORT-3D-MAGNOTES-001 — le « moteur de projections » du parcours modulaire : un cartel par langue, des raccords
 * réversibles avec la salle des règles (les trois jeux) et avec les études, un atelier qui pilote la sculpture,
 * et un contenu lisible sans WebGL.
 */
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

/** Défilement progressif jusqu'au haut d'un chapitre ; la cible est remesurée (les images différées déplacent la page). */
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

const attr = (page: Page, name: string): Promise<boolean> =>
  page.evaluate((n) => document.documentElement.hasAttribute(n), name);
const engineFormed = (page: Page): Promise<boolean> =>
  attr(page, 'data-mag-formed');
const roomFormed = (page: Page): Promise<boolean> =>
  attr(page, 'data-lud-formed');
const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('moteur de projections : cartel FR et EN, sans débordement', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url(0));
  await scrollToChapter(page, 'magnotes');
  await expect.poll(() => engineFormed(page), { timeout: 20_000 }).toBe(true);
  const plaque = page.locator('.exhibit-plaque');
  await expect(plaque.locator('.exhibit-plaque__name')).toHaveText(
    'Moteur de projections'
  );
  await expect(plaque.locator('.exhibit-plaque__note')).toContainText(
    'Un modèle, trois lectures'
  );
  expect(await overflow(page)).toBeLessThanOrEqual(1);

  await boot(page, url(0, 'en'));
  await scrollToChapter(page, 'magnotes');
  await expect.poll(() => engineFormed(page), { timeout: 20_000 }).toBe(true);
  await expect(plaque.locator('.exhibit-plaque__name')).toHaveText(
    'Projection engine'
  );
  await expect(plaque.locator('.exhibit-plaque__note')).toContainText(
    'One model, three readings'
  );
  expect(errors).toEqual([]);
});

for (const seed of [0, 1, 3]) {
  test(`raccord : salle des règles (graine ${seed}) → moteur → études, puis retour`, async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await boot(page, url(seed));
    await scrollToChapter(page, 'ludora');
    await expect.poll(() => roomFormed(page), { timeout: 20_000 }).toBe(true);
    expect(await engineFormed(page)).toBe(false);

    await scrollToChapter(page, 'magnotes');
    await expect.poll(() => engineFormed(page), { timeout: 20_000 }).toBe(true);
    await expect.poll(() => roomFormed(page), { timeout: 20_000 }).toBe(false);

    // Sortie vers les études : le moteur se range, aucun attribut résiduel.
    await scrollToChapter(page, 'studies');
    await expect
      .poll(() => engineFormed(page), { timeout: 20_000 })
      .toBe(false);
    await expect(page.locator('#world-3d')).toHaveCount(1);

    // Retour : le moteur se remonte, puis la salle des règles.
    await scrollToChapter(page, 'magnotes');
    await expect.poll(() => engineFormed(page), { timeout: 20_000 }).toBe(true);
    await scrollToChapter(page, 'ludora');
    await expect.poll(() => roomFormed(page), { timeout: 20_000 }).toBe(true);
    await expect
      .poll(() => engineFormed(page), { timeout: 20_000 })
      .toBe(false);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test('accès direct et sauts rapides : l’état suit la position, sans résidu', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url(0));
  const jumps = ['magnotes', 'galaxy', 'studies', 'ludora', 'magnotes', 'top'];
  for (const id of jumps.slice(0, 5)) {
    await scrollToChapter(page, id);
    if (id === 'magnotes')
      await expect
        .poll(() => engineFormed(page), { timeout: 20_000 })
        .toBe(true);
    if (id === 'galaxy' || id === 'studies')
      await expect
        .poll(() => engineFormed(page), { timeout: 20_000 })
        .toBe(false);
    if (id === 'ludora')
      await expect.poll(() => roomFormed(page), { timeout: 20_000 }).toBe(true);
  }
  expect(await engineFormed(page)).toBe(true);
  expect(await roomFormed(page)).toBe(false);
  expect(errors).toEqual([]);
});

test('atelier : choisir une lecture et modifier une fiche pilote la sculpture', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url(0));
  await scrollToChapter(page, 'magnotes');
  await expect.poll(() => engineFormed(page), { timeout: 20_000 }).toBe(true);
  await page.locator('#magnotes details summary').first().click();
  const proj = (): Promise<number> =>
    page.evaluate(() => {
      const world = window.__fondation?.hero?.state?.();
      return typeof world?.proj === 'number' ? world.proj : -1;
    });
  for (const [id, goal] of [
    ['knowledge-view-kanban', 1],
    ['knowledge-view-timeline', 2],
    ['knowledge-view-graph', 0],
  ] as const) {
    await page.locator(`#${id}`).click();
    await expect
      .poll(async () => Math.abs((await proj()) - goal), { timeout: 15_000 })
      .toBeLessThan(0.02);
  }
  // Une modification de l'atelier ne casse ni la sculpture ni la page.
  await page.locator('#knowledge-status').selectOption('working');
  await page.locator('#knowledge-due').selectOption('6');
  await page.locator('[data-move="right"]').click();
  expect(await engineFormed(page)).toBe(true);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('sans WebGL et en mouvement réduit : le chapitre MagNotes reste lisible', async ({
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
  await page.locator('#magnotes').scrollIntoViewIfNeeded();
  await expect(page.locator('#magnotes .chapter__name').first()).toBeVisible();
  await expect(page.locator('#magnotes .chapter__exhibit')).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
