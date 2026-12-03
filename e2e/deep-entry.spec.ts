import { expect, test } from '@playwright/test';

test('l’accès direct et le changement de cible précèdent les ressources graphiques', async ({
  page,
}) => {
  const models: string[] = [];
  let release = (): void => {};
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/models\/[^/]+\.glb(?:\.gz)?$/, async (route) => {
    models.push(
      new URL(route.request().url()).pathname
        .split('/')
        .pop()!
        .replace(/\.gz$/, '')
    );
    await gate;
    await route.continue();
  });
  try {
    await page.goto('/#galaxy', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#boot-loader')).toHaveCount(0);
    await expect.poll(() => models.includes('galaxy_astrolabe.glb')).toBe(true);
    expect(models).not.toContain('clock.glb');
    await page.locator('.hud__btn--link[href="#contact"]').click();
    await expect.poll(() => models.includes('contact_letter.glb')).toBe(true);
    await expect(page.locator('#contact')).toBeInViewport();
    await expect(page.locator('[data-explore=contact]')).toBeDisabled();
    release();
    await expect(page.locator('[data-explore=contact]')).toBeEnabled({
      timeout: 35000,
    });
    await expect(page.locator('#contact')).toBeInViewport();
  } finally {
    release();
  }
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
    if (
      /\/models\/|\/StoryWorld3D[.-]|studio-cubeuv[^/]*\.bin/.test(
        request.url()
      )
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
  await expect
    .poll(() => graphics.some((url) => url.includes('contact_letter.glb')))
    .toBe(true);
  await expect(page.locator('[data-explore=contact]')).toBeEnabled({
    timeout: 35000,
  });
});

test('en économie de données, la lettre se prépare sans télécharger les autres pièces', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true },
    })
  );
  const files: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('/models/')) files.push(r.url().split('/').pop()!);
  });
  await page.goto('/#contact');
  await expect(page.locator('[data-explore=contact]')).toBeEnabled({
    timeout: 35000,
  });
  const suffix = files.some((name) => name.endsWith('.gz')) ? '.gz' : '';
  expect(files.sort()).toEqual([
    'contact_letter.glb' + suffix,
    'lamp.glb' + suffix,
  ]);
});
