import { captureContact } from './entry-module';
import { expect, test } from '@playwright/test';
import { openPortfolioUI, uiTest } from './entry-module';
import { waitForScrollEnd } from './scroll-settle';
import { SKILL_FAMILIES } from '../src/content/skills';

const PROJECT_IDS = ['galaxy', 'ludora', 'magnotes', 'studies'];

uiTest(
  'identité : héros et approche annoncent le profil sans promesse inventée',
  async ({ page }) => {
    await openPortfolioUI(page);
    await expect(page.locator('.hero__tag').first()).toHaveText(
      'Développeur full-stack'
    );
    await expect(page.locator('.hero__tag').nth(1)).toContainText(
      'assistée par IA'
    );
    await expect(page.locator('.hero__lead')).not.toContainText('autodidacte');
    await expect(page.locator('.hero__lead')).toContainText('produits web');
    const facts = page.locator('.intro__facts li');
    await expect(facts).toHaveCount(3);
    await expect(page.locator('#intro .intro__kicker')).toContainText(
      'autodidacte'
    );
    await expect(facts.first()).toContainText('parcours de l’utilisateur');
    await expect(facts.nth(1)).toContainText('agents IA');
    await expect(page.locator('.intro__link')).toHaveAttribute(
      'href',
      '#projects'
    );

    await page.locator('#lang-toggle').click();
    await expect(page.locator('.hero__tag').nth(1)).toContainText(
      'AI-assisted'
    );
    await expect(page.locator('.hero__lead')).not.toContainText('Self-taught');
    await expect(page.locator('#intro .intro__kicker')).toContainText(
      'Self-taught'
    );
    await expect(facts.nth(2)).toContainText('Chromium and WebKit');
    await expect(page.locator('.intro__link')).toHaveText('View my projects');
  }
);

uiTest(
  'expertise : chaque famille relie ses technologies à une décision et à des produits',
  async ({ page }) => {
    await openPortfolioUI(page, '/#stack');
    const families = page.locator('#stack .stack-family');
    await expect(families).toHaveCount(4);
    for (const family of await families.all()) {
      await expect(family.locator('.stack-family__decision')).not.toBeEmpty();
      const id = await family.getAttribute('data-layer');
      await expect(family.locator('.stack-node')).toHaveCount(
        SKILL_FAMILIES.find((entry) => entry.id === id)!.skills.length
      );
      const links = family.locator('.stack-family__proof a');
      expect(await links.count()).toBeGreaterThanOrEqual(2);
      for (const href of await links.evaluateAll((nodes) =>
        nodes.map((node) => node.getAttribute('href') ?? '')
      )) {
        expect(PROJECT_IDS).toContain(href.slice(1));
        await expect(page.locator(href)).toHaveCount(1);
      }
    }
    await page.locator('#lang-toggle').click();
    await expect(
      families.first().locator('.stack-family__proof')
    ).toContainText('Projects');
  }
);

uiTest(
  'missions : résultat, preuves et contact préparé depuis chaque proposition',
  async ({ page }, testInfo) => {
    const messages = await captureContact(page);
    await openPortfolioUI(page, '/#freelance');
    const cards = page.locator('#freelance .offer-card');
    await expect(cards).toHaveCount(4);
    for (const card of await cards.all()) {
      await expect(card.locator('.offer-card__cta')).toHaveAttribute(
        'href',
        '#contact'
      );
      for (const href of await card
        .locator('.offer-card__proof a')
        .evaluateAll((nodes) =>
          nodes.map((node) => node.getAttribute('href') ?? '')
        )) {
        expect(PROJECT_IDS).toContain(href.slice(1));
        await expect(page.locator(href)).toHaveCount(1);
      }
    }
    await page.screenshot({ path: testInfo.outputPath('missions.png') });

    // Une proposition prépare le formulaire : nature de la demande et ouverture.
    await cards
      .nth(1)
      .locator('.offer-card__cta')
      .evaluate((link: HTMLAnchorElement) => link.click());
    const mission = page.locator('.contact__intent[data-intent="mission"]');
    await expect(mission).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.contact__disclosure')).toHaveJSProperty(
      'open',
      true
    );
    await page.locator('#contact-name').fill('Test');
    await page.locator('#contact-email').fill('test@example.invalid');
    await page.locator('#contact-message').fill('Besoin test');
    await page.locator('button[type=submit]').click();
    await expect
      .poll(() => messages[0])
      .toMatchObject({
        name: 'Test',
        subject: 'Mission / Outils métier et IA locale',
      });

    // Le choix reste modifiable et se désactive.
    await page.locator('.contact__intent[data-intent="role"]').click();
    await expect(mission).toHaveAttribute('aria-pressed', 'false');
    await page.locator('.contact__intent[data-intent="role"]').click();
    await expect(
      page.locator('.contact__intent[aria-pressed="true"]')
    ).toHaveCount(0);
  }
);

uiTest(
  'conversion : l’adresse reste accessible et la confidentialité est énoncée',
  async ({ page }) => {
    await openPortfolioUI(page, '/#contact');
    await expect(page.locator('[data-contact-email]')).toHaveAttribute(
      'href',
      'mailto:contact@adrianguichard.dev'
    );
    await page.locator('.contact__form-toggle').click();
    await expect(page.locator('.contact__form-note').last()).toContainText(
      'J’utiliserai votre adresse pour vous répondre.'
    );
    await page.locator('#lang-toggle').click();
    await expect(page.locator('.contact__form-note').last()).toContainText(
      'I’ll use your email address to reply.'
    );
    // La soumission native ne sérialise aucun champ.
    await expect(page.locator('#contact-form [name]')).toHaveCount(0);
  }
);

uiTest(
  'mouvement réduit : identité, familles et missions sont lisibles sans animation',
  async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await openPortfolioUI(page);
    for (const selector of [
      '.intro__facts li:first-child',
      '#stack .stack-family:first-child',
      '#freelance .offer-card:first-child',
      '.contact__primary',
    ]) {
      const target = page.locator(selector);
      await target.evaluate((node) => node.scrollIntoView({ block: 'center' }));
      await expect(target).toBeVisible();
      await expect(target).toHaveCSS('opacity', '1');
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth
      )
    ).toBeLessThanOrEqual(1);
  }
);

uiTest(
  'missions et poste : le formulaire s’ouvre par une vraie interaction clavier ou toucher',
  async ({ page, hasTouch }) => {
    await captureContact(page);
    await openPortfolioUI(page, '/#freelance');
    const intents: [string, string][] = [
      ['#freelance .offer-card:nth-child(3) .offer-card__cta', 'mission'],
      ['#freelance .offer-aside a', 'role'],
    ];
    for (const [selector, intent] of intents) {
      const cta = page.locator(selector);
      await cta.evaluate((node) => node.scrollIntoView({ block: 'center' }));
      if (hasTouch) {
        await cta.tap();
      } else {
        await cta.focus();
        await expect(cta).toBeFocused();
        await page.keyboard.press('Enter');
      }
      await expect(
        page.locator(`.contact__intent[data-intent="${intent}"]`)
      ).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.contact__disclosure')).toHaveJSProperty(
        'open',
        true
      );
      await expect(page.locator('#contact')).toBeInViewport({ ratio: 0.05 });
      await expect(page.locator('#contact-name')).toBeEnabled();
      // Retour aux missions pour la deuxième interaction.
      await page.evaluate(() =>
        document.getElementById('freelance')?.scrollIntoView()
      );
    }
  }
);

uiTest(
  'contact : l’action email est visible dès l’arrivée depuis le HUD et depuis le rail',
  async ({ page }) => {
    await openPortfolioUI(page);
    const entries = [
      '.hud__btn--link[href="#contact"]',
      '.rail__dot[data-rail="contact"]',
    ];
    for (const entry of entries) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await expect(page.locator(entry)).toHaveCount(1);
      await page.locator(entry).evaluate((node: HTMLElement) => node.click());
      await expect(page.locator('#contact')).toBeInViewport();
      const cta = page.locator('[data-contact-primary]');
      await expect
        .poll(
          async () => {
            const box = await cta.boundingBox();
            const rail = await page.locator('.rail').boundingBox();
            const view = page.viewportSize()!;
            if (!box || !rail) return 'absent';
            const inside =
              box.y >= 0 &&
              box.y + box.height <= view.height &&
              box.x >= 0 &&
              box.x + box.width <= view.width;
            const overlaps =
              box.x < rail.x + rail.width &&
              box.x + box.width > rail.x &&
              box.y < rail.y + rail.height &&
              box.y + box.height > rail.y;
            return inside && !overlaps ? 'ok' : 'hors écran ou sous le rail';
          },
          { timeout: 15_000 }
        )
        .toBe('ok');
    }
  }
);

test('sans WebGL : identité, familles, missions et contact restent utilisables', async ({
  page,
}, testInfo) => {
  const messages = await captureContact(page);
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
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#boot-loader')).toHaveCount(0, {
    timeout: 20_000,
  });
  // L'animation d'entrée du héros peut durer sous charge CPU : attente bornée explicite.
  await expect(page.locator('.hero__lead')).toBeVisible({ timeout: 15_000 });
  for (const selector of [
    '.intro__facts li:first-child',
    '#stack .stack-family:last-child',
    '#freelance .offer-card:first-child',
    '.contact__primary',
  ]) {
    const target = page.locator(selector);
    await target.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await expect(target).toBeVisible();
  }
  await page.screenshot({
    path: testInfo.outputPath('sans-webgl-contact.png'),
  });
  await page
    .locator('#freelance .offer-card:nth-child(2) .offer-card__cta')
    .evaluate((node: HTMLElement) => node.click());
  await expect(
    page.locator('.contact__intent[data-intent="mission"]')
  ).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#contact-name').fill('Test');
  await page.locator('#contact-email').fill('test@example.invalid');
  await page.locator('#contact-message').fill('Sans WebGL');
  await page.locator('button[type=submit]').click();
  await expect
    .poll(() => messages[0])
    .toMatchObject({
      name: 'Test',
      subject: 'Mission / Outils métier et IA locale',
    });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  ).toBeLessThanOrEqual(1);
});

test('imprimée, la page devient un dossier complet, sans déplacer le lecteur', async ({
  page,
  browserName,
}) => {
  await page.goto('/#ludora');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 30000 });
  await waitForScrollEnd(page);

  await page.evaluate(() => {
    window.print = () => (document.documentElement.dataset.printed = 'oui');
  });
  await page.locator('#palette-open').click();
  await page.locator('.palette__input').fill('pdf');
  await expect(page.locator('.palette__item')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-printed', 'oui');

  // Une feuille A4 sans ses marges.
  const screen = page.viewportSize()!;
  await page.setViewportSize({ width: 673, height: 1017 });
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('h1 .hero__word').last()).toHaveCSS(
    '-webkit-text-fill-color',
    'rgb(22, 24, 29)'
  );
  for (const hidden of ['.hud', '.rail', '#world-3d', '.contact__disclosure'])
    await expect(page.locator(hidden)).toBeHidden();
  // Rien n'attend un clic ou un défilement : détails, contributions, adresses.
  for (const id of PROJECT_IDS)
    await expect(page.locator(`#${id} .ledger`)).toBeVisible();
  for (const finding of await page.locator('#opensource .finding').all())
    await expect(finding).toHaveCSS('opacity', '1');
  const address = page.locator('.contact__links a').first();
  expect(
    await address.evaluate((link) => getComputedStyle(link, '::after').content)
  ).toContain('github.com');
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
  ).toBeLessThanOrEqual(0);
  await page.emulateMedia({ media: null });
  await page.setViewportSize(screen);

  // Un dossier ouvert ne s'imprime pas à la place du reste, et se retrouve après.
  const notes = page.locator('#ludora-notes');
  await page.locator('#ludora .case-open').click();
  await expect(notes).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(notes).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
  await expect(notes).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(notes).toBeHidden();

  // Seul Chromium sait produire le PDF.
  if (browserName !== 'chromium') return;
  await page.locator('#ludora').evaluate((node) => node.scrollIntoView());
  await waitForScrollEnd(page);
  const place = await page.evaluate(() => window.scrollY);
  const pdf = (await page.pdf({ format: 'A4' })).toString('latin1');
  expect(pdf.match(/\/Type\s*\/Page\b/g)!.length).toBeLessThanOrEqual(4);
  await waitForScrollEnd(page);
  expect(
    Math.abs((await page.evaluate(() => window.scrollY)) - place)
  ).toBeLessThanOrEqual(1);
});
