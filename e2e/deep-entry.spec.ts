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

for (const [name, shift] of [
  ['un déplacement sans geste pendant l’arrivée n’est pas annulé', 0],
  ['… même si une police décale la page au même instant', 40],
] as const)
  test(name, async ({ page, browserName }) => {
    // Recherche dans la page, lecteur d'écran : aucun geste ne prévient le site.
    // La fin du chargement tombe juste après et fait remesurer la page.
    await page.addInitScript((height) => {
      const leave = () => {
        const { dataset, classList } = document.documentElement;
        if (!classList.contains('js')) {
          requestAnimationFrame(leave);
          return;
        }
        if (height)
          document.getElementById('intro')!.style.marginBottom = `${height}px`;
        document.getElementById('top')!.scrollIntoView();
        const scrollTo = window.scrollTo.bind(window) as (
          ...to: unknown[]
        ) => void;
        window.scrollTo = (...to: unknown[]) => {
          scrollTo(...to);
          if (scrollY > innerHeight) dataset.returned = String(scrollY);
        };
        dispatchEvent(new Event('load'));
        dataset.left = 'true';
      };
      requestAnimationFrame(leave);
    }, shift);
    await page.goto('/#studies');
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-left', 'true');
    await page.waitForTimeout(1200);
    // Le site ne ramène personne au chapitre de l'adresse…
    await expect(html).not.toHaveAttribute('data-returned', /./);
    // … mais WebKit le fait parfois de lui-même, sans aucun script.
    if (browserName === 'webkit') return;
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
