import { expect, test as base } from '@playwright/test';
import { journey, letterFormed } from './journey';
import { appStarted, openRail, waitForScrollEnd } from './scroll-settle';
import { SKILL_FAMILIES } from '../src/content/skills';

/**
 * Les parcours mesurent des positions 3D : l'écran d'attente, qui couvre la page
 * quelques secondes, est retiré dès son apparition (sauf pour son propre test).
 */
const test = base.extend<{ keepLoader: boolean }>({
  keepLoader: [false, { option: true }],
  page: async ({ page, keepLoader }, use) => {
    if (!keepLoader) {
      await page.addInitScript(() => {
        new MutationObserver(() => {
          document.getElementById('boot-loader')?.remove();
        }).observe(document, { childList: true, subtree: true });
      });
    }
    await use(page);
  },
});

const sections = [
  'top',
  'intro',
  'stack',
  'freelance',
  'projects-intro',
  'galaxy',
  'ludora',
  'magnotes',
  'studies',
  'opensource',
  'contact',
];

test('le contenu essentiel reste disponible sans JavaScript', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(baseURL!);
  for (const name of ['Galaxy', 'Ludora', 'MagNotes']) {
    await expect(
      page.getByRole('heading', { name, exact: true })
    ).toBeVisible();
  }
  await expect(
    page.getByRole('link', { name: 'contact@adrianguichard.dev' })
  ).toHaveAttribute('href', 'mailto:contact@adrianguichard.dev');
  await expect(
    page.locator(
      '#galaxy .chapter__links a[href^="https://galaxy.adrianguichard.dev/fr/?tour="]'
    )
  ).toBeVisible();
  await context.close();
});

test('le contenu essentiel reste disponible si le module principal ne charge pas', async ({
  page,
}) => {
  await page.route('**/src/main.ts', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#galaxy')).toContainText('Galaxy');
  await expect(page.locator('#ludora')).toContainText('Ludora');
  await expect(page.locator('#magnotes')).toContainText('MagNotes');
  await expect(page.locator('[data-contact-email]')).toHaveAttribute(
    'href',
    'mailto:contact@adrianguichard.dev'
  );
});

test('le contenu statique revient si le démarrage échoue', async ({ page }) => {
  await page.addInitScript(() => {
    // Le catalogue est désormais prérendu. Échouer pendant sa liaison aux boutons.
    const original = HTMLButtonElement.prototype.addEventListener;
    HTMLButtonElement.prototype.addEventListener = function (
      type: string,
      listener: EventListenerOrEventListenerObject,
      options?: boolean | AddEventListenerOptions
    ) {
      if (type === 'click' && this.matches('.case-open')) {
        HTMLButtonElement.prototype.addEventListener = original;
        this.ownerDocument.documentElement.dataset.catalogFailure = 'true';
        throw new Error('Échec de démarrage simulé');
      }
      return Reflect.apply(original, this, [type, listener, options]);
    };
  });
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute(
    'data-catalog-failure',
    'true'
  );
  await expect(page.locator('html')).toHaveClass(/no-js/);
  await expect(page.locator('#galaxy')).toContainText('Galaxy');
  await expect(page.locator('[data-contact-email]')).toHaveAttribute(
    'href',
    'mailto:contact@adrianguichard.dev'
  );
});

test('les réglages retiennent le focus et le rendent au bouton', async ({
  page,
}) => {
  await page.goto('/');
  const trigger = page.locator('#controls-open');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Réglages visuels' });
  const first = dialog.getByRole('switch').first();
  const last = dialog.locator('select');
  await expect(first).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(first).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(
    page.locator('.offer-card[tabindex], .ledger__row[tabindex]')
  ).toHaveCount(0);
});

test('Galaxy distingue ses échelles et donne accès à la méthodologie en FR et EN', async ({
  page,
}, testInfo) => {
  await page.goto('/#galaxy');
  // Le masque d'entrée verrouille le défilement jusqu'à sa fermeture.
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90_000 });
  await expect(page.locator('#galaxy .ledger__row--decision')).toContainText(
    'Le mode Éducatif rapproche les planètes'
  );
  const methodology = page
    .locator('#galaxy .chapter__links a')
    .filter({ hasText: 'Méthodologie' });
  await expect(methodology).toHaveAttribute(
    'href',
    'https://galaxy.adrianguichard.dev/fr/methodology/'
  );
  // Le défilement d'arrivée vers #galaxy peut encore courir : on réessaie.
  await expect(async () => {
    await methodology.scrollIntoViewIfNeeded();
    await waitForScrollEnd(page);
    await expect(methodology).toBeInViewport({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await expect(methodology).toBeVisible();
  await expect
    .poll(async () =>
      Number(
        await page
          .locator('#galaxy .chapter__panel-shell')
          .evaluate((element) => getComputedStyle(element).opacity)
      )
    )
    .toBeGreaterThan(0.9);
  await expect(methodology).toBeInViewport();
  // En dernier : pendant une capture, WebKit revient à l'ancre de l'adresse.
  await page.screenshot({
    path: testInfo.outputPath('galaxy-methodologie-fr.png'),
  });
  await page.locator('#lang-toggle').click();
  await expect(page.locator('#galaxy .ledger__row--decision')).toContainText(
    'Educational mode brings planets closer'
  );
  await expect(
    page.locator('#galaxy .chapter__links a').filter({ hasText: 'Methodology' })
  ).toHaveAttribute('href', 'https://galaxy.adrianguichard.dev/methodology/');
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(1);
});

test('les aperçus des produits sont visibles, accessibles et traduits', async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/');
  for (const id of ['galaxy', 'ludora', 'magnotes']) {
    const exhibit = page.locator(`#${id} .chapter__exhibit`);
    await exhibit.scrollIntoViewIfNeeded();
    const image = exhibit.locator('img');
    await expect(image).toBeVisible();
    await expect
      .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
      .toBeGreaterThan(0);
    await page.screenshot({ path: testInfo.outputPath(`preview-${id}.png`) });
  }
  await page.locator('#lang-toggle').click();
  await expect(page.locator('#galaxy .chapter__exhibit img')).toHaveAttribute(
    'alt',
    'Saturn and its rings in Galaxy, next to the planet’s data sheet.'
  );
  await expect(page.locator('#galaxy .chapter__exhibit-badge')).toHaveText(
    'Preview'
  );
  await expect(page.locator('#galaxy .chapter__exhibit')).toHaveAttribute(
    'href',
    'https://galaxy.adrianguichard.dev/?tour=cassini-saturn-titan'
  );
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(1);
});

test('le contact garde le lien GitHub sans charger de statistiques', async ({
  page,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).hostname === 'api.github.com')
      requests.push(request.url());
  });
  await page.goto('/#contact');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  await expect(
    page.locator('#contact a[href="https://github.com/Addey34"]')
  ).toHaveCount(1);
  await expect(page.locator('[data-github-profile]')).toHaveCount(0);
  expect(requests).toEqual([]);
});

test('stacks visibles et reliées aux projets en FR et EN', async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await page.goto('/#stack');
  await appStarted(page);
  const stacks = page.locator('#stack .stack-node');
  await expect(stacks).toHaveCount(
    SKILL_FAMILIES.reduce((sum, family) => sum + family.skills.length, 0)
  );
  await expect(stacks.filter({ hasText: 'WebXR' })).toHaveCount(1);
  await expect(stacks.first()).toBeVisible();
  await expect(page.locator('#stack .stack-family__proof a')).toHaveCount(
    SKILL_FAMILIES.reduce((sum, family) => sum + family.proofs.length, 0)
  );
  await expect(page.locator('#stack .stack__title')).toHaveText(
    'De l’interface à la mise en ligne'
  );
  await page.locator('#stack .stack-graph').scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath('stacks-fr.png') });
  // Centrer le bloc évite qu'il reste sous la barre de navigation du bas.
  const proof = page.locator(
    '#stack .stack-family[data-layer="realtime"] .stack-family__proof'
  );
  const centerProof = async (): Promise<void> => {
    await proof.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await waitForScrollEnd(page);
    await expect(proof).toBeInViewport();
  };
  await centerProof();
  await page.screenshot({ path: testInfo.outputPath('stacks-proofs-fr.png') });

  await page.locator('#lang-toggle').click();
  await expect(page.locator('#stack .stack__title')).toHaveText(
    'From interface to deployment'
  );
  await expect(
    page.locator('#stack .stack-family[data-layer="deploy"]')
  ).toContainText('Testing and deployment');
  await page.screenshot({ path: testInfo.outputPath('stacks-en.png') });
  await centerProof();
  await proof.locator('a').first().click();
  await expect(page.locator('#galaxy')).toBeInViewport({ ratio: 0.01 });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(1);
});

test('parcours responsive complet et contrôles', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.locator('.scene-lab')).toHaveCount(0);
  await expect(page.locator('#magnotes')).toBeAttached();
  await expect(page.locator('.rail__dot[data-rail="top"]')).toBeAttached();

  for (const section of sections) {
    await page.evaluate((id) => {
      if (id !== 'intro') {
        const link = document.querySelector<HTMLAnchorElement>(
          `.rail__dot[data-rail="${id}"]`
        );
        if (!link) throw new Error(`Lien ${id} introuvable`);
        link.click();
        return;
      }
      const element = document.getElementById(id);
      if (!element) throw new Error(`Section ${id} introuvable`);
      window.scrollTo(0, element.getBoundingClientRect().top + window.scrollY);
    }, section);
    await expect(page.locator(`#${section}`)).toBeInViewport({ ratio: 0.01 });
    await page.waitForTimeout(250);
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    );
    expect(
      overflow,
      `Débordement horizontal dans #${section}`
    ).toBeLessThanOrEqual(1);
    if (
      section === 'galaxy' ||
      section === 'ludora' ||
      section === 'magnotes'
    ) {
      await page.screenshot({ path: testInfo.outputPath(`${section}.png`) });
    }
  }

  await page.locator('#lang-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.locator('#controls-open').click();
  await expect(page.locator('.controls')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.controls')).toBeHidden();
  expect(errors).toEqual([]);
});

test('le rail attend la validation du clic avant de changer de chapitre', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  const target = page.locator('.rail__dot[data-rail="stack"]');
  await openRail(page);
  await expect(target).toBeVisible();
  const rect = await target.boundingBox();
  if (!rect) throw new Error('Chapitre Stacks inaccessible');
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(350);
  expect(new URL(page.url()).hash).toBe('');
  await page.mouse.up();
  await expect.poll(() => new URL(page.url()).hash).toBe('#stack');
});

test('le rail reste utilisable au toucher', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Contrôle réservé aux profils tactiles.');
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  await openRail(page);
  await page.locator('.rail__dot[data-rail="stack"]').tap();
  await expect.poll(() => new URL(page.url()).hash).toBe('#stack');
  await expect(page.locator('#stack')).toBeInViewport();
});

test('le rail marque les étapes traversées et suit le retour', async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  const current = page.locator('.rail__dot[data-rail="freelance"]');
  await expect(current).toBeAttached();
  await current.evaluate((link: HTMLAnchorElement) => link.click());
  await expect(page.locator('#freelance')).toBeInViewport({ timeout: 15000 });
  await expect(current).toHaveClass(/is-current/);
  await expect(page.locator('.rail__dot[data-rail="stack"]')).toHaveClass(
    /is-complete/
  );
  await expect(page.locator('.rail__dot[data-rail="galaxy"]')).not.toHaveClass(
    /is-complete/
  );
  const start = page.locator('.rail__dot[data-rail="top"]');
  await start.evaluate((link: HTMLAnchorElement) => link.click());
  await expect
    .poll(() => page.evaluate(() => window.scrollY), { timeout: 20000 })
    .toBeLessThan(20);
  await expect(start).toHaveClass(/is-current/, { timeout: 10000 });
  await expect(page.locator('.rail__dot.is-complete')).toHaveCount(0);
});

test('la lettre 3D reste visible à côté du formulaire de contact ouvert', async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(isMobile, 'Sculpture au-dessus du texte : elle défile avec lui.');
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/?trace#contact');
  await expect.poll(() => letterFormed(page), { timeout: 60_000 }).toBe(true);
  await page.locator('.contact__form-toggle').click();
  await expect(page.locator('#contact-form')).toBeVisible();
  await waitForScrollEnd(page);
  const story = await journey(page);
  if (!story) throw new Error('Récit indisponible');
  const { left, right, top, bottom } = story.box;
  const clip = { x: left, y: top, width: right - left, height: bottom - top };
  await page.screenshot({ path: testInfo.outputPath('contact-form-3d.png') });
  const visible = await page.screenshot({ clip });
  await page.locator('#world-3d').evaluate((canvas: HTMLElement) => {
    canvas.style.visibility = 'hidden';
  });
  const hidden = await page.screenshot({ clip });
  const changedPixels = await page.evaluate(
    async ([first, second]) => {
      const read = async (source: string) => {
        const image = new Image();
        image.src = `data:image/png;base64,${source}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D indisponible');
        ctx.drawImage(image, 0, 0);
        return ctx.getImageData(0, 0, image.width, image.height).data;
      };
      const a = await read(first);
      const b = await read(second);
      let changed = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (
          Math.abs(a[i] - b[i]) +
            Math.abs(a[i + 1] - b[i + 1]) +
            Math.abs(a[i + 2] - b[i + 2]) >
          40
        )
          changed += 1;
      }
      return changed;
    },
    [visible.toString('base64'), hidden.toString('base64')]
  );
  expect(changedPixels).toBeGreaterThan(5000);
});

test('le fil de progression est centré sur les repères du rail', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Le fil vertical est réservé au bureau.');
  await page.goto('/');
  const map = page.locator('.rail__map');
  await expect(map).toBeVisible();
  // Le fil (piste ::before et progression ::after) est porté par la carte du rail.
  const alignment = await map.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    const line = getComputedStyle(element, '::after');
    const x = bounds.left + parseFloat(line.left) + parseFloat(line.width) / 2;
    const markers = [...element.querySelectorAll('.rail__marker')];
    return {
      count: markers.length,
      distances: markers.map((marker) => {
        const rect = marker.getBoundingClientRect();
        return Math.abs(rect.left + rect.width / 2 - x);
      }),
    };
  });
  expect(alignment.count).toBeGreaterThan(0);
  // Un demi-pixel d'écart se voit : le fil doit passer au centre exact.
  expect(Math.max(...alignment.distances)).toBeLessThan(0.1);
});

test('le contenu reste lisible si la scène 3D ne se télécharge pas', async ({
  page,
}, testInfo) => {
  await page.route(/\/StoryWorld3D[.-]/, (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  // La page reprend sa mise en page sans sculpture : plus de place réservée.
  await expect(page.locator('html')).not.toHaveAttribute('data-journey');
  await openRail(page);
  await page.locator('.rail__dot[data-rail="galaxy"]').click();
  await expect(page.locator('#galaxy .chapter__name')).toBeInViewport({
    timeout: 15000,
  });
  await waitForScrollEnd(page);
  await page.screenshot({
    path: testInfo.outputPath('galaxy-sans-scene.png'),
  });
});

test('passage Ludora vers MagNotes et retour', async ({ page }, testInfo) => {
  await page.goto('/');
  await expect(page.locator('#magnotes')).toBeAttached();

  for (const [step, progress] of [0, 0.5, 1, 0.5, 0].entries()) {
    await page.evaluate((position) => {
      const section = document.querySelector('#magnotes');
      if (!section) throw new Error('Chapitre MagNotes introuvable');
      const top = section.getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, top - innerHeight * (0.82 - position * 0.64));
    }, progress);
    await page.waitForTimeout(450);
    await page.screenshot({
      path: testInfo.outputPath(`passage-${step}-${progress}.png`),
    });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      )
    ).toBeLessThanOrEqual(1);
  }
});

test('aucun débordement du petit mobile au grand bureau', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.rail__dot[data-rail="top"]')).toBeAttached();
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [667, 375],
    [768, 1024],
    [980, 800],
    [981, 800],
    [1200, 800],
    [1440, 900],
    [2560, 1440],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll('main section, main section *')]
        .filter((element) => {
          const { left, right, width } = element.getBoundingClientRect();
          return (
            width > 0 &&
            (right > innerWidth + 1 || left < -1) &&
            !element.closest('.visually-hidden, dialog, [aria-hidden="true"]')
          );
        })
        .map((element) => element.id || element.className)
    );
    expect(wide, `${width} × ${height}`).toEqual([]);
    // Un chiffre de projet ne se coupe pas : il tient dans sa colonne.
    const cramped = await page.evaluate(() =>
      [...document.querySelectorAll('.figures li')]
        .filter((figure) => figure.scrollWidth > figure.clientWidth)
        .map((figure) => figure.textContent)
    );
    expect(cramped, `${width} × ${height}`).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth
      ),
      `${width} × ${height}`
    ).toBeLessThanOrEqual(1);
  }
});

for (const path of ['/', '/en/'])
  test(`aucun texte n’en recouvre un autre : ${path}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path);
    await expect(page.locator('.rail__dot[data-rail="top"]')).toBeAttached();
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [640, 420],
      [768, 1024],
      [981, 720],
      [1100, 800],
      [1280, 720],
      [1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(250);
      const crossed = await page.evaluate(() => {
        const found: string[] = [];
        for (const section of document.querySelectorAll(
          'main > .section, .chapter, .project-threshold'
        )) {
          const lines: { box: DOMRect; owner: Element; text: string }[] = [];
          const texts = document.createTreeWalker(
            section,
            NodeFilter.SHOW_TEXT
          );
          while (texts.nextNode()) {
            const text = texts.currentNode.textContent?.trim();
            const owner = texts.currentNode.parentElement;
            if (!text || !owner?.checkVisibility()) continue;
            // Les lettres du nom se touchent ; une ellipse coupe sans recouvrir.
            if (
              owner.closest(
                '.hero__title, .visually-hidden, dialog, details'
              ) ||
              getComputedStyle(owner).textOverflow === 'ellipsis'
            )
              continue;
            const range = document.createRange();
            range.selectNodeContents(texts.currentNode);
            for (const box of range.getClientRects())
              lines.push({ box, owner, text: text.slice(0, 24) });
          }
          lines.forEach((a, index) => {
            for (const b of lines.slice(index + 1)) {
              const across =
                Math.min(a.box.right, b.box.right) -
                Math.max(a.box.left, b.box.left);
              const down =
                Math.min(a.box.bottom, b.box.bottom) -
                Math.max(a.box.top, b.box.top);
              // Deux lignes voisines se frôlent ; un vrai recouvrement mord.
              const bite = 0.42 * Math.min(a.box.height, b.box.height);
              if (a.owner !== b.owner && across > 1.5 && down > bite)
                found.push(`#${section.id} : ${a.text} × ${b.text}`);
            }
          });
        }
        return found;
      });
      expect(crossed, `${width} × ${height}`).toEqual([]);
    }
  });

test('récit complet au seuil tablette', async ({ page }, testInfo) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 900, height: 800 });
  await page.goto('/');
  await expect(page.locator('#world-3d')).toBeVisible();
  await expect(page.locator('.rail__dot[data-rail="top"]')).toBeAttached();
  for (const section of sections) {
    await page.evaluate((id) => {
      if (id === 'intro') {
        const element = document.getElementById(id);
        if (!element) throw new Error(`Section ${id} introuvable`);
        window.scrollTo(
          0,
          element.getBoundingClientRect().top + window.scrollY
        );
        return;
      }
      const link = document.querySelector<HTMLAnchorElement>(
        `.rail__dot[data-rail="${id}"]`
      );
      if (!link) throw new Error(`Lien ${id} introuvable`);
      link.click();
    }, section);
    await expect(page.locator(`#${section}`)).toBeInViewport({ ratio: 0.01 });
    await page.waitForTimeout(250);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      ),
      `Débordement horizontal dans #${section} à 900 px`
    ).toBeLessThanOrEqual(1);
    if (['galaxy', 'ludora', 'magnotes', 'contact'].includes(section)) {
      await page.screenshot({
        path: testInfo.outputPath(`tablette-${section}.png`),
      });
    }
  }
});

test('les passages complémentaires suivent le scroll dans les deux sens', async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  await page.goto('/');
  await expect(page.locator('#contact')).toBeAttached();
  await page.waitForLoadState('networkidle');
  for (const section of [
    'freelance',
    'projects-intro',
    'studies',
    'opensource',
    'contact',
  ]) {
    for (const [step, position] of [0.82, 0.5, 0.18, 0.5, 0.82].entries()) {
      await page.evaluate(
        ({ target, viewportPosition }) => {
          const element = document.getElementById(target);
          if (!element) throw new Error(`Section ${target} introuvable`);
          const top = element.getBoundingClientRect().top + window.scrollY;
          window.scrollTo(0, top - innerHeight * viewportPosition);
        },
        { target: section, viewportPosition: position }
      );
      await page.waitForTimeout(430);
      await page.screenshot({
        path: testInfo.outputPath(`flux-${section}-${step}.png`),
      });
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth
        )
      ).toBeLessThanOrEqual(1);
    }
  }
});

test('Sélection se déploie en orbites Galaxy et revient', async ({
  page,
}, testInfo) => {
  await page.goto('/#projects-intro');
  await expect(page.locator('#galaxy')).toBeAttached();
  await page.waitForTimeout(2800);
  await page.screenshot({ path: testInfo.outputPath('selection-start.png') });
  for (const [step, position] of [1.1, 0.64, 0.18, 0.64, 1.1].entries()) {
    await page.evaluate((viewportPosition) => {
      const section = document.querySelector('#galaxy');
      if (!section) throw new Error('Chapitre Galaxy introuvable');
      const top = section.getBoundingClientRect().top + window.scrollY;
      window.scrollTo(0, top - innerHeight * viewportPosition);
    }, position);
    await page.waitForTimeout(900);
    await page.screenshot({
      path: testInfo.outputPath(`selection-galaxy-${step}.png`),
    });
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      )
    ).toBeLessThanOrEqual(1);
  }
});

test('tableau MagNotes placé entre les panneaux', async ({
  page,
}, testInfo) => {
  await page.goto('/#magnotes');
  await expect(page.locator('#magnotes')).toBeAttached();
  await page.evaluate(() => {
    const section = document.querySelector('#magnotes');
    if (!section) throw new Error('Chapitre MagNotes introuvable');
    const top = section.getBoundingClientRect().top + window.scrollY;
    window.scrollTo(0, top - innerHeight / 2 + section.clientHeight * 0.6);
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: testInfo.outputPath('magnotes-tableau.png') });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
  ).toBeLessThanOrEqual(1);
});

test('contenu utilisable avec mouvement réduit', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('.hero__inner')).toBeVisible();
  // Rien ne s'efface pendant la lecture : le texte défile, simplement.
  await page.evaluate(() => window.scrollTo(0, 100));
  await expect(page.locator('.hero__inner')).toBeVisible();
  await page.goto('/#magnotes');
  await expect(page.locator('#magnotes')).toBeAttached();
  await expect(page.locator('#magnotes h3')).toBeVisible();
  await expect(page.locator('#contact')).toBeAttached();
});

test('horloge à l’heure même avec mouvement réduit', async ({ page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    window.addEventListener('world-settled', () => {
      document.documentElement.dataset.worldSettled = 'true';
    });
  });
  await page.goto('/');
  // Le héros montre le médaillon AG : les aiguilles n'existent qu'une fois
  // l'horloge révélée, et le rendu n'est prêt qu'après le chargement des modèles.
  await expect(page.locator('html')).toHaveAttribute(
    'data-world-settled',
    'true',
    { timeout: 60_000 }
  );
  await page.evaluate(() => {
    const section = document.querySelector('#intro');
    if (!section) throw new Error('Introduction introuvable');
    window.scrollTo(
      0,
      section.getBoundingClientRect().top + window.scrollY - innerHeight * 0.32
    );
  });
  const canvas = page.locator('#world-3d');
  await expect(canvas).toBeVisible();
  // Mouvement réduit : l'image est rafraîchie une fois par seconde, la
  // trotteuse doit donc avancer entre deux captures espacées de 2,2 s.
  await page.waitForTimeout(1500);
  const before = await canvas.screenshot();
  await page.waitForTimeout(2200);
  const after = await canvas.screenshot();
  expect(before.equals(after)).toBe(false);
});

test('contenu et navigation disponibles sans WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: () => null,
    });
  });
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await expect(page.locator('#world-3d')).toBeHidden();
  await expect(page.locator('#top h1')).toBeVisible();
  await expect(page.locator('.hero__cta--primary')).toHaveAttribute(
    'href',
    '#projects-intro'
  );
  const projectLink = page
    .locator(
      '#stack .stack-family[data-layer="realtime"] .stack-family__proof a'
    )
    .first();
  await projectLink.scrollIntoViewIfNeeded();
  await projectLink.click();
  await expect(page).toHaveURL(/#galaxy$/);
  await expect(page.locator('#galaxy')).toBeInViewport();
});

test('le titre des études reste visible après navigation et stabilisation', async ({
  page,
}) => {
  await page.goto('/');
  const rail = page.locator('.rail__dot[data-rail="studies"]');
  await expect(rail).toBeAttached();
  await rail.evaluate((link: HTMLElement) => link.click());
  const title = page.locator('#studies .studies__title');
  await expect(title).toBeInViewport({ ratio: 1, timeout: 15_000 });
  await page.waitForTimeout(2000);
  await expect(title).toBeInViewport({ ratio: 1 });
});

test('captures de finition des scènes principales', async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000);
  for (const section of [
    'top',
    'stack',
    'freelance',
    'projects-intro',
    'galaxy',
    'ludora',
    'magnotes',
    'studies',
    'opensource',
    'contact',
  ]) {
    await page.goto(`/?capture=${section}#${section}`);
    await expect(page.locator(`#${section}`)).toBeAttached();
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
    await expect(
      page.locator(`.rail__dot[data-rail="${section}"]`)
    ).toHaveAttribute('aria-current', 'location');
    await page.screenshot({
      path: testInfo.outputPath(`scene-${section}.png`),
    });
    if (section === 'contact') {
      await page.locator('.contact__form-toggle').click();
      await expect(page.locator('#contact-form')).toBeVisible();
      await page.waitForTimeout(450);
      await page.screenshot({
        path: testInfo.outputPath('scene-contact-form.png'),
      });
    }
  }
});

test('captures des projets après installation de la scène sur WebKit', async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== 'iphone-webkit',
    'Diagnostic WebKit isolé.'
  );
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    window.addEventListener('world-settled', () => {
      document.documentElement.dataset.worldSettled = 'true';
    });
  });
  for (const section of ['galaxy', 'ludora', 'magnotes']) {
    await page.goto(`/?capture=${section}#${section}`);
    await expect(page.locator('html')).toHaveAttribute(
      'data-world-settled',
      'true',
      { timeout: 45_000 }
    );
    await page.waitForTimeout(2000);
    await page.screenshot({
      path: testInfo.outputPath(`webgl-${section}.png`),
    });
  }
});

test.describe('écran d’attente', () => {
  test.use({ keepLoader: true });

  test('couvre la page puis disparaît quand la 3D est installée', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page.addInitScript(() => {
      for (const event of ['world-ready', 'world-settled']) {
        window.addEventListener(
          event,
          () => {
            document.documentElement.setAttribute(
              `data-${event}-ms`,
              String(Math.round(performance.now()))
            );
          },
          { once: true }
        );
      }
    });
    await page.goto('/');
    await expect(page.locator('#boot-loader')).toBeAttached();
    await expect(page.locator('#boot-loader')).toHaveCount(0, {
      timeout: 60_000,
    });
    console.log(
      `Chargeur retiré après ${Math.round(await page.evaluate(() => performance.now()))} ms depuis la navigation`
    );
    console.log(
      'Étapes 3D :',
      await page.locator('html').getAttribute('data-world-ready-ms'),
      await page.locator('html').getAttribute('data-world-settled-ms')
    );
    await expect(page.locator('#world-3d')).toBeVisible();
  });
});

for (const size of [
  { width: 360, height: 640 },
  { width: 390, height: 664 },
]) {
  test(`actions d’accueil accessibles sur ${size.width} px`, async ({
    page,
    isMobile,
  }, testInfo) => {
    test.skip(!isMobile, 'Contrôle réservé aux profils tactiles.');
    await page.setViewportSize(size);
    await page.goto('/');
    await expect(page.locator('.hero__ctas a')).toHaveCount(2);
    await expect(page.locator('.rail')).toBeAttached();
    await page.waitForFunction(() => {
      const projects = document.querySelector('.hero__ctas');
      return projects && getComputedStyle(projects).opacity === '1';
    });
    const initialOverlap = await page.evaluate(() => {
      const rail = document.querySelector('.rail')!.getBoundingClientRect();
      return [
        ...document.querySelectorAll('.hero__ctas a, .hero__status'),
      ].some((link) => {
        const rect = link.getBoundingClientRect();
        return (
          rect.top < innerHeight &&
          rect.bottom > rail.top &&
          rect.top < rail.bottom
        );
      });
    });
    expect(initialOverlap).toBe(false);
    await expect
      .poll(() =>
        page.evaluate(() => {
          const rail = document.querySelector('.rail')!.getBoundingClientRect();
          const status = document
            .querySelector('.hero__status')!
            .getBoundingClientRect();
          return rail.top - status.bottom;
        })
      )
      .toBeGreaterThanOrEqual(4);
    for (const lang of ['fr', 'en']) {
      if ((await page.locator('html').getAttribute('lang')) !== lang) {
        await page.locator('#lang-toggle').click();
      }
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      for (const link of await page.locator('.hero__ctas a').all()) {
        await link.evaluate((element) =>
          element.scrollIntoView({ block: 'center', inline: 'nearest' })
        );
        await expect
          .poll(async () =>
            link.evaluate((element) => {
              const rect = element.getBoundingClientRect();
              const hit = document.elementFromPoint(
                rect.left + rect.width / 2,
                rect.top + rect.height / 2
              );
              return hit === element || element.contains(hit);
            })
          )
          .toBe(true);
        await expect(link).toBeInViewport();
        await link.click({ trial: true });
      }
      await page.screenshot({
        path: testInfo.outputPath('hero-links-' + lang + '.png'),
      });
    }
  });
}
