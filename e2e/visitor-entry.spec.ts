import { expect, test, type Page } from '@playwright/test';

for (const [locale, label] of [
  ['fr', 'Voir le portfolio'],
  ['en', 'View the portfolio'],
] as const) {
  test(`accès volontaire avant la 3D : ${locale}`, async ({
    page,
    isMobile,
  }, testInfo) => {
    if (isMobile && locale === 'en')
      await page.setViewportSize({ width: 360, height: 640 });
    await page.addInitScript((language) => {
      localStorage.setItem('ag-locale', language);
      addEventListener('world-settled', () => {
        document.documentElement.dataset.visitorSettled = 'true';
      });
    }, locale);
    let releaseModels: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      releaseModels = resolve;
    });
    // Retenir le module de la scène retarde la préparation de la 3D.
    await page.route(
      /\/StoryWorld3D[.-][^?]*(?:\?(?!import)[^/]*)?$/,
      async (route) => {
        await gate;
        await route.continue();
      }
    );
    const started = Date.now();
    try {
      await page.goto(locale === 'en' ? '/en/' : '/', {
        waitUntil: 'domcontentloaded',
      });
      const skip = page.getByRole('button', { name: label, exact: true });
      await expect(skip).toBeEnabled();
      await expect(skip).toBeVisible();
      const box = await skip.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      await expect(page.locator('html')).not.toHaveAttribute(
        'data-visitor-settled',
        'true'
      );
      if (isMobile) await skip.tap();
      else {
        await skip.focus();
        await page.keyboard.press('Enter');
      }
      await expect(page.locator('.hero__cta--primary')).toBeFocused();
      await expect(page.locator('#boot-loader')).toHaveCount(0);
      await page.keyboard.press('Enter');
      // L'appel principal du héros mène à la sélection de projets.
      await expect(page).toHaveURL(/#projects-intro$/);
      await expect(page.locator('#projects-intro')).toBeInViewport({
        ratio: 0.1,
      });
      await expect(page.locator('html')).not.toHaveAttribute(
        'data-visitor-settled',
        'true'
      );
      console.log(
        `${testInfo.project.name} ${locale}: sélection utilisable en ${Date.now() - started} ms, scène encore retenue`
      );
      await page.locator('.hud__btn--link[href="#contact"]').click();
      await expect(page.locator('#contact')).toBeInViewport({ ratio: 0.1 });
      releaseModels?.();
      await expect(page.locator('html')).toHaveAttribute(
        'data-visitor-settled',
        'true',
        { timeout: 30_000 }
      );
      await expect(page.locator('#contact')).toBeInViewport({ ratio: 0.1 });
      await expect(page.locator('#boot-loader')).toHaveCount(0);
    } finally {
      releaseModels?.();
    }
  });
}

/** L'application, que le premier script appelle : source en développement, fichier du build. */
const APPLICATION = /\/(src\/app\.ts|assets\/app-[^/]+\.js)/;

/** Connexion lente : l'application n'arrive qu'à l'appel de la fonction rendue. */
async function holdApplication(page: Page): Promise<() => void> {
  let release = (): void => {};
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route(APPLICATION, async (route) => {
    await gate;
    await route.continue();
  });
  return release;
}

for (const [path, name, display] of [
  ['/', 'écran d’attente déjà là', 'grid'],
  ['/#galaxy', 'chapitre lisible, sans écran d’attente', 'none'],
] as const) {
  test(`première image de ${path} : ${name}`, async ({ page }) => {
    const release = await holdApplication(page);
    await page.addInitScript(() =>
      requestAnimationFrame(() => {
        const loader = document.getElementById('boot-loader');
        document.documentElement.dataset.firstFrame = loader
          ? getComputedStyle(loader).display
          : 'absent';
      })
    );
    await page.goto(path, { waitUntil: 'commit' });
    const html = page.locator('html');
    await expect(html).toHaveAttribute('data-first-frame', display);
    await expect(html).toHaveClass(/no-js/);
    release();
    await expect(html).toHaveClass(/(^| )js( |$)/);
    await expect(html).not.toHaveAttribute('data-opening');
  });
}

test('un chapitre ouvert par son lien ne bouge pas et reste lisible au démarrage', async ({
  page,
}) => {
  const release = await holdApplication(page);
  await page.goto('/#opensource', { waitUntil: 'commit' });
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-opening', 'chapter');
  await expect(page.locator('.finding').first()).toBeInViewport();
  // `fonts.ready` attendrait `load` dans WebKit, donc l'application retenue.
  await page.waitForFunction(() =>
    [...document.fonts].every(({ status }) => status !== 'loading')
  );
  const height = () => html.evaluate((root) => root.scrollHeight);
  const before = await height();
  // Opacité la plus basse vue image par image pendant le démarrage.
  await html.evaluate((root) => {
    let faintest = 1;
    const look = () => {
      const item = document.querySelector('.finding')!;
      faintest = Math.min(faintest, Number(getComputedStyle(item).opacity));
      root.dataset.faintest = String(faintest);
      requestAnimationFrame(look);
    };
    look();
  });
  release();
  await expect(html).toHaveClass(/(^| )js( |$)/);
  await expect(html).not.toHaveAttribute('data-opening');
  await page.waitForTimeout(800);
  expect(Math.abs((await height()) - before)).toBeLessThanOrEqual(2);
  await expect(html).toHaveAttribute('data-faintest', '1');
  await expect(page.locator('#galaxy .case-open')).toBeVisible();
});

test('une lecture commencée avant l’application n’est pas ramenée au début', async ({
  page,
}) => {
  const release = await holdApplication(page);
  await page.goto('/#opensource', { waitUntil: 'commit' });
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-opening', 'chapter');
  await expect(page.locator('.finding').first()).toBeInViewport();
  const last = page.locator('.finding').last();
  const top = () => last.evaluate((item) => item.getBoundingClientRect().top);
  // Un vrai geste, puis le défilement qu'il aurait produit.
  await page.keyboard.press('ArrowDown');
  await last.evaluate((item) =>
    item.scrollIntoView({ block: 'center', behavior: 'instant' })
  );
  await page.waitForTimeout(300);
  const before = await top();
  release();
  await expect(html).toHaveClass(/(^| )js( |$)/);
  await page.waitForTimeout(1200);
  expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(2);
});

test('après 12 s d’attente, la page se lit et l’application ne la recouvre plus', async ({
  page,
}) => {
  const release = await holdApplication(page);
  await page.clock.install();
  await page.goto('/', { waitUntil: 'commit' });
  const html = page.locator('html');
  const loader = page.locator('#boot-loader');
  await expect(html).toHaveAttribute('data-opening', 'home');
  await expect(loader).toBeVisible();
  await page.clock.runFor(12_000);
  await expect(html).not.toHaveAttribute('data-opening');
  await expect(loader).toBeHidden();
  await expect(page.locator('.hero__title')).toBeVisible();
  release();
  await expect(html).toHaveClass(/(^| )js( |$)/);
  await expect(loader).toHaveCount(0);
});

test('sans la suite de l’application, le récit se lit aussitôt', async ({
  page,
}) => {
  await page.route(APPLICATION, (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveAttribute('data-opening');
  await expect(page.locator('html')).toHaveClass('no-js');
  await expect(page.locator('#boot-loader')).toBeHidden();
  // Les détails, rangés dans une fiche par l'application, se lisent sur place.
  await expect(page.locator('#galaxy .ledger')).toBeVisible();
  await expect(page.locator('#galaxy .case-open')).toBeHidden();
  // L'e-mail reçoit bien le pointeur : rien ne couvre la page.
  await page.locator('[data-contact-email]').click({ trial: true });
});

test('fermeture automatique conservée, sans déplacement du focus', async ({
  page,
}) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const contact = page.locator('.hud__btn--link[href="#contact"]');
  await contact.focus();
  await expect(page.locator('#boot-loader')).toHaveCount(0, {
    timeout: 20_000,
  });
  await expect(contact).toBeFocused();
  await expect(page.locator('.hero__cta--primary')).toBeVisible();
});

test('repli sans WebGL et mouvement réduit : aucun écran d’attente persistant', async ({
  page,
}) => {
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
  await expect(page.locator('#boot-loader')).toHaveCount(0);
  await expect(page.locator('#world-3d')).toBeHidden();
  // Le héros présente les domaines techniques et ses deux appels, sans WebGL.
  await expect(page.locator('.hero__domains li')).toHaveCount(6);
  await expect(page.locator('.hero__ctas a')).toHaveCount(2);
  const contact = page.locator('.hero__cta[href="#contact"]');
  await contact.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#contact')).toBeInViewport({ ratio: 0.1 });
});
