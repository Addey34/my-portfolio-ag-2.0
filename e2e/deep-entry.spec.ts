import { expect, test } from '@playwright/test';
import { journey } from './journey';

test('un lien profond prépare d’abord sa propre sculpture, puis suit un changement de cible', async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.goto('/?trace#galaxy');
  // Pas d'écran d'attente sur un lien profond : le texte est là tout de suite,
  // la sculpture le rejoint quand elle est prête.
  await expect(page.locator('#galaxy')).toBeInViewport();
  await expect
    .poll(async () => (await journey(page))?.ready[0], { timeout: 60_000 })
    .toBe('galaxy');
  await page.locator('.hud__btn--link[href="#contact"]').click();
  await expect(page.locator('.ag-lens[data-piece="contact"]')).toBeEnabled({
    timeout: 35_000,
  });
  await expect(page.locator('#contact')).toBeInViewport();
});

test('un déplacement sans geste pendant l’arrivée n’est pas annulé', async ({
  page,
}) => {
  // Recherche dans la page, lecteur d'écran : aucun geste ne prévient le site.
  // La fin du chargement tombe juste après et fait remesurer la page.
  await page.addInitScript(() => {
    const leave = () => {
      if (!document.documentElement.classList.contains('js')) {
        requestAnimationFrame(leave);
        return;
      }
      document.getElementById('top')!.scrollIntoView();
      dispatchEvent(new Event('load'));
      document.documentElement.dataset.left = 'true';
    };
    requestAnimationFrame(leave);
  });
  await page.goto('/#studies');
  await expect(page.locator('html')).toHaveAttribute('data-left', 'true');
  await page.waitForTimeout(1200);
  await expect(page.locator('#top')).toBeInViewport();
  await expect(page.locator('#studies')).not.toBeInViewport();
});

test('l’accueil ne bouge pas pendant que la page s’installe', async ({
  page,
}) => {
  await page.addInitScript(() => {
    addEventListener(
      'scroll',
      () => {
        document.documentElement.dataset.moved = String(scrollY);
      },
      { passive: true }
    );
  });
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toHaveCount(0, {
    timeout: 60_000,
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-moved', /[1-9]/);
});

test('le décor désactivé conserve les ressources jusqu’à sa réactivation volontaire', async ({
  page,
}) => {
  const graphics: string[] = [];
  await page.addInitScript(() =>
    localStorage.setItem(
      'ag-controls',
      JSON.stringify({ bg: false, ambiance: true, mouse: true })
    )
  );
  page.on('request', (request) => {
    // `?import` : module de Vite en développement qui ne renvoie qu'une URL.
    if (
      /\/models\/|\/StoryWorld3D[.-]|studio-cubeuv[^/]*\.bin/.test(
        request.url()
      ) &&
      !/[?&]import\b/.test(request.url())
    )
      graphics.push(request.url());
  });
  await page.goto('/en/#contact');
  await expect(page.locator('#world-3d')).toHaveAttribute('data-paused', '');
  await expect(page.locator('#contact')).toBeInViewport();
  await page.locator('#controls-open').click();
  const toggle = page.locator('[role=switch][data-i18n-aria="controls.bg"]');
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  expect(graphics).toEqual([]);
  await toggle.click();
  // Réactivé volontairement, le décor reprend et la lettre redevient explorable.
  await expect(page.locator('#world-3d')).not.toHaveAttribute(
    'data-paused',
    ''
  );
  await expect(page.locator('.ag-lens[data-piece="contact"]')).toBeEnabled({
    timeout: 35000,
  });
});

test('en économie de données, seule la sculpture affichée est préparée', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true },
    })
  );
  await page.goto('/?trace#contact');
  await expect(page.locator('.ag-lens[data-piece="contact"]')).toBeEnabled({
    timeout: 35_000,
  });
  await page.waitForTimeout(3000);
  expect((await journey(page))?.ready).toEqual(['contact']);
});
