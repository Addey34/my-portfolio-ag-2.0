import { expect, test, type Page } from '@playwright/test';

/**
 * PORT-3D-SITEGUARDIAN-001 — le « portique de vérification » du parcours modulaire : un cartel par langue, des
 * raccords réversibles avec l'atelier de calcul d'AIGen et avec Contact, la sculpture qui relit le laboratoire de
 * résilience, et un contenu lisible sans WebGL ni mouvement. Données fictives : la sculpture n'est pas un audit.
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

/** Défilement progressif jusqu'au haut d'un élément ; la cible est remesurée (les images différées déplacent la page). */
async function scrollTo(page: Page, id: string, offset = 0): Promise<void> {
  await page.evaluate(
    async ([chapter, off]) => {
      const node = document.getElementById(chapter as string);
      if (!node) throw new Error(`élément introuvable : ${String(chapter)}`);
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
const gantry = (page: Page): Promise<boolean> => attr(page, 'data-sg-formed');
/** Depuis PORT-3D-CONTACT-001 le portique ne se replie plus : sa matière devient le monogramme de Contact. */
const folded = (page: Page): Promise<boolean> =>
  attr(page, 'data-contact-formed');
const workshop = (page: Page): Promise<boolean> =>
  attr(page, 'data-aigen-formed');
const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const worldState = (page: Page) =>
  page.evaluate(() => window.__fondation?.hero?.state?.());

test('portique de vérification : cartel FR et EN, données fictives annoncées, sans débordement', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url(0));
  await scrollTo(page, 'siteguardian', 0.1);
  await expect.poll(() => gantry(page), { timeout: 20_000 }).toBe(true);
  const plaque = page.locator('.exhibit-plaque');
  await expect(plaque.locator('.exhibit-plaque__name')).toHaveText(
    'Portique de vérification'
  );
  await expect(plaque.locator('.exhibit-plaque__note')).toContainText(
    'une démonstration, pas un audit'
  );
  expect(await overflow(page)).toBeLessThanOrEqual(1);

  await boot(page, url(0, 'en'));
  await scrollTo(page, 'siteguardian', 0.1);
  await expect.poll(() => gantry(page), { timeout: 20_000 }).toBe(true);
  await expect(plaque.locator('.exhibit-plaque__name')).toHaveText(
    'Verification gantry'
  );
  await expect(plaque.locator('.exhibit-plaque__note')).toContainText(
    'a demonstration, not an audit'
  );
  expect(errors).toEqual([]);
});

for (const seed of [0, 3]) {
  test(`raccords (graine ${seed}) : atelier → portique → Contact, puis retour`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await boot(page, url(seed));
    await scrollTo(page, 'imagegeneratorlocal', 0.2);
    await expect.poll(() => workshop(page), { timeout: 20_000 }).toBe(true);
    expect(await gantry(page)).toBe(false);

    // AIGen → SiteGuardian : l'atelier devient le portique de vérification.
    await scrollTo(page, 'siteguardian', 0.1);
    await expect.poll(() => gantry(page), { timeout: 20_000 }).toBe(true);
    await expect.poll(() => workshop(page), { timeout: 20_000 }).toBe(false);
    expect(await folded(page)).toBe(false);

    // SiteGuardian → Contact : le portique se transforme en monogramme AG.
    await scrollTo(page, 'contact');
    await expect.poll(() => folded(page), { timeout: 20_000 }).toBe(true);
    await expect.poll(() => gantry(page), { timeout: 20_000 }).toBe(false);

    // Retour : le portique se remonte, puis l'atelier de calcul.
    await scrollTo(page, 'siteguardian', 0.1);
    await expect.poll(() => gantry(page), { timeout: 20_000 }).toBe(true);
    expect(await folded(page)).toBe(false);
    await scrollTo(page, 'imagegeneratorlocal', 0.2);
    await expect.poll(() => workshop(page), { timeout: 20_000 }).toBe(true);
    await expect.poll(() => gantry(page), { timeout: 20_000 }).toBe(false);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}

test('accès direct à Contact, sauts rapides et inversions en plein raccord : l’état suit la position, sans résidu', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url(0));
  // Accès direct à Contact depuis le haut de page : aucun portique ne reste monté.
  await scrollTo(page, 'contact');
  await expect.poll(() => folded(page), { timeout: 20_000 }).toBe(true);
  expect(await gantry(page)).toBe(false);
  await expect
    .poll(async () => (await worldState(page))?.dep5, { timeout: 10_000 })
    .toBe(1);

  // Saut inverse : le portique se reforme sans attendre.
  await scrollTo(page, 'siteguardian', 0.1);
  await expect.poll(() => gantry(page), { timeout: 20_000 }).toBe(true);
  expect((await worldState(page))?.dep5 ?? 1).toBeLessThan(0.01);

  const steps: [string, number, 'atelier' | 'portique' | 'rien'][] = [
    ['galaxy', 0, 'rien'],
    ['siteguardian', 0.1, 'portique'],
    ['magnotes', 0, 'rien'],
    ['imagegeneratorlocal', 0.2, 'atelier'],
    ['siteguardian', 0.1, 'portique'],
  ];
  for (const [id, off, expected] of steps) {
    await scrollTo(page, id, off);
    await expect
      .poll(() => gantry(page), { timeout: 20_000 })
      .toBe(expected === 'portique');
    await expect
      .poll(() => workshop(page), { timeout: 20_000 })
      .toBe(expected === 'atelier');
  }

  // Inversion en plein raccord vers Contact : on s'arrête au milieu, on repart en sens inverse, on revient.
  await scrollTo(page, 'contact', -0.45);
  // L'état suit la position une image plus tard : on attend la lecture, on ne la suppose pas instantanée.
  await expect
    .poll(async () => (await worldState(page))?.dep5 ?? -1, { timeout: 10_000 })
    .toBeGreaterThan(0.25);
  expect((await worldState(page))?.dep5 ?? 2).toBeLessThan(0.9);
  await scrollTo(page, 'siteguardian', 0.1);
  await expect.poll(() => gantry(page), { timeout: 20_000 }).toBe(true);
  expect((await worldState(page))?.dep5 ?? 1).toBeLessThan(0.01);
  await scrollTo(page, 'contact', -0.45);
  await scrollTo(page, 'contact');
  await expect.poll(() => folded(page), { timeout: 20_000 }).toBe(true);
  expect(errors).toEqual([]);
});

test('laboratoire de résilience : la sculpture relit l’état du service et rend la main à sa démonstration', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'desktop-chromium',
    'interaction couverte en profil studio (la lecture des états est la même ailleurs)'
  );
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url(0));
  await scrollTo(page, 'siteguardian', 0.1);
  await expect.poll(() => gantry(page), { timeout: 20_000 }).toBe(true);
  // Sans sonde : cycle de démonstration, rien n'est piloté.
  expect((await worldState(page))?.diag?.driven).toBe(false);

  const lab = page.locator('#siteguardian-resilience-lab');
  await lab.locator('summary').click();
  const root = lab.locator('.resilience__instrument');
  await expect(root).toBeVisible();
  await root.locator('button[data-probe="failure"]').click();
  await expect
    .poll(async () => (await worldState(page))?.diag, { timeout: 10_000 })
    .toMatchObject({ driven: true, s: 1, n: 1, active: false });
  await root.locator('button[data-probe="failure"]').click();
  await root.locator('button[data-probe="failure"]').click();
  // Trois échecs : incident confirmé, un seul ; la sculpture le montre sans le rejouer.
  await expect
    .poll(async () => (await worldState(page))?.diag, { timeout: 10_000 })
    .toMatchObject({ driven: true, s: 2, n: 3, active: true });
  await root.locator('button[data-probe="success"]').click();
  await expect
    .poll(async () => (await worldState(page))?.diag?.s, { timeout: 10_000 })
    .toBe(3);
  // Un incident reconnu n'est pas résolu : l'incident reste actif tant que trois sondes saines ne se suivent pas.
  expect((await worldState(page))?.diag?.active).toBe(true);
  for (let i = 0; i < 2; i += 1)
    await root.locator('button[data-probe="success"]').click();
  await expect
    .poll(async () => (await worldState(page))?.diag, { timeout: 10_000 })
    .toMatchObject({ s: 0, active: false });

  // Réinitialiser le laboratoire rend la main à la démonstration.
  await root.locator('.resilience__reset').click();
  await expect
    .poll(async () => (await worldState(page))?.diag?.driven, {
      timeout: 10_000,
    })
    .toBe(false);
  // Les commandes du laboratoire font défiler la page : on revient à la carte, le portique se reforme.
  await scrollTo(page, 'siteguardian', 0.1);
  await expect.poll(() => gantry(page), { timeout: 20_000 }).toBe(true);
  expect(errors).toEqual([]);
});

test('mouvement réduit avec WebGL : le portique se montre composé, sans transformation vue', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page, url(0));
  await scrollTo(page, 'siteguardian', 0.1);
  await expect.poll(() => gantry(page), { timeout: 20_000 }).toBe(true);
  const s = await worldState(page);
  expect(s?.dep4).toBe(1);
  expect(s?.dep5).toBe(0);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('sans WebGL et en mouvement réduit : l’étude SiteGuardian reste lisible', async ({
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
  await page.locator('#siteguardian').scrollIntoViewIfNeeded();
  await expect(page.locator('#siteguardian .study__name')).toBeVisible();
  await expect(page.locator('#siteguardian .study__flow')).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
