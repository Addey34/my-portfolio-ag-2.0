import { expect, test, type BrowserContextOptions } from '@playwright/test';
import {
  captureContact,
  blockEntryModule,
  openPortfolioUI,
} from './entry-module';

const name = 'NomSynthétique & é';
const email = 'qualification@example.invalid';
const message = 'MessageSynthétique & élève\nDeuxième ligne';

test('la lettre articulée s’ouvre et rend le focus au Contact', async ({
  page,
  isMobile,
}) => {
  test.skip(
    true,
    'Ancien panneau d’inspection (bouton [data-explore], lettre .glb et son papier) : le parcours modulaire ouvre l’exploration par .ag-lens, couverte par product-exploration.spec.ts.'
  );
  test.setTimeout(90000);
  await page.goto('/#contact');
  const entry = page.locator('[data-explore=contact]');
  await expect(entry).toBeEnabled({ timeout: 45000 });
  if (isMobile) await entry.tap();
  else await entry.press('Enter');
  const canvas = page.locator('#world-3d');
  const amount = page.locator('[data-explore-amount]');
  const pose = async () =>
    JSON.parse(
      (await canvas.getAttribute('data-exploration-pose')) ?? '{}'
    ) as {
      kind?: string;
      weight?: number;
      hinge?: number;
      paperVisible?: boolean;
    };
  await expect.poll(pose).toMatchObject({
    kind: 'contact',
    weight: 1,
    paperVisible: false,
  });
  await amount.press('End');
  await expect(amount).toHaveValue('100');
  await expect.poll(async () => (await pose()).hinge ?? 0).toBeLessThan(-2.5);
  await expect.poll(async () => (await pose()).paperVisible).toBe(true);
  await page.locator('[data-explore-reset]').click();
  await expect.poll(async () => (await pose()).hinge ?? 1).toBeCloseTo(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('#inspection-panel')).toBeHidden();
  await expect(entry).toBeFocused();
});

test('adresse et copie accessibles dans le Contact fermé', async ({ page }) => {
  await page.addInitScript(() => {
    let attempts = 0;
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (value: string) => {
          if (attempts++) throw new Error('Permission refusée');
          document.documentElement.dataset.testClipboard = value;
        },
      },
    });
  });
  await openPortfolioUI(page, '/en/#contact');
  const address = page.locator('[data-contact-email]');
  const copy = page.locator('[data-copy-email]');
  await expect(page.locator('.contact__disclosure')).not.toHaveAttribute(
    'open'
  );
  await expect(address).toHaveText('contact@adrianguichard.dev');
  await copy.click();
  await expect(page.locator('html')).toHaveAttribute(
    'data-test-clipboard',
    'contact@adrianguichard.dev'
  );
  await expect(copy).toHaveText('Address copied');
  await copy.click();
  await expect(copy).toHaveText('Copy the selected text');
  await expect
    .poll(() => page.evaluate(() => getSelection()?.toString()))
    .toBe('contact@adrianguichard.dev');
});

test('validation native, trim, encodage exact et clavier FR/EN', async ({
  page,
}) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(25_000);
  await page.route('**/*', async (route) => {
    const data = route.request().url() + (route.request().postData() ?? '');
    if (/NomSynth|MessageSynth|qualification(?:%40|@)example/i.test(data))
      throw new Error('Données synthétiques sur le réseau');
    await route.continue();
  });
  const messages = await captureContact(page, [503]);
  await openPortfolioUI(page, '/#contact');
  const toggle = page.locator('.contact__form-toggle');
  await expect(async () => {
    await toggle.evaluate((node) => node.scrollIntoView({ block: 'center' }));
    await expect(toggle).toBeInViewport({ timeout: 1000 });
  }).toPass({ timeout: 25_000 });
  await expect(toggle).toHaveAccessibleName('Écrire un message');
  await toggle.click();
  await expect(toggle).toHaveAccessibleName('Replier le formulaire');
  await expect(page.locator('.contact__intro')).toBeInViewport({ ratio: 0.99 });
  const form = page.locator('#contact-form');
  const nom = form.locator('#contact-name');
  const courriel = form.locator('#contact-email');
  const texte = form.locator('#contact-message');
  const submit = form.locator('button[type=submit]');
  await submit.click();
  expect(messages).toHaveLength(0);
  await nom.fill(name);
  await courriel.fill('email-invalide');
  await texte.fill(message);
  await submit.click();
  expect(
    await courriel.evaluate((el: HTMLInputElement) => el.validity.valid)
  ).toBe(false);
  expect(messages).toHaveLength(0);
  await courriel.fill(email);
  await nom.fill('   ');
  await submit.click();
  expect(messages).toHaveLength(0);
  await nom.fill(name);
  await texte.fill('   ');
  await submit.click();
  expect(messages).toHaveLength(0);
  await texte.fill(message);
  await nom.focus();
  await test.step('Validation clavier', () => page.keyboard.press('Enter'), {
    timeout: 25_000,
  });
  await expect(form.locator('[role=status]')).toContainText(
    'Envoi non confirmé'
  );
  expect(messages).toEqual([{ name, email, message, subject: 'Projet' }]);
  await texte.focus();
  await page.keyboard.press('Escape');
  await expect(form).not.toBeVisible();
  await expect(toggle).toBeFocused();
  await page.locator('#lang-toggle').click();
  await toggle.scrollIntoViewIfNeeded({ timeout: 25_000 });
  await toggle.click();
  await expect(submit).toHaveAccessibleName('Send message');
  await expect(page.locator('.contact__draft-title')).toHaveText(
    'Write a message'
  );
  await expect(toggle).toHaveAccessibleName('Collapse form');
  await expect(page.locator('[data-contact-email]')).toBeVisible();
  await expect(texte).toHaveValue(message);
  await expect(nom).toHaveValue(name);
  await expect(courriel).toHaveValue(email);
  await expect(form).toBeVisible();
  await page.locator('.contact__draft-title').click();
  await expect(form).toBeVisible();
  await toggle.click();
  await expect(form).toBeHidden();
  await expect(toggle).toHaveAccessibleName('Write a message');
  await expect(page.locator('.contact__intro')).toBeInViewport({ ratio: 0.99 });
});

for (const mode of ['no-js', 'module-blocked', 'boot-failure'] as const) {
  test(`contact direct visible et actionnable : ${mode}`, async ({
    browser,
    baseURL,
  }, testInfo) => {
    const u = testInfo.project.use;
    const context = await browser.newContext({
      baseURL,
      javaScriptEnabled: mode !== 'no-js',
      viewport: u.viewport,
      isMobile: u.isMobile,
      hasTouch: u.hasTouch,
      deviceScaleFactor: u.deviceScaleFactor,
      userAgent: u.userAgent,
    } as BrowserContextOptions);
    const page = await context.newPage();
    let blocked: (() => number) | undefined;
    if (mode === 'module-blocked') blocked = await blockEntryModule(page);
    if (mode === 'boot-failure')
      await page.addInitScript(() => {
        const original = Document.prototype.getElementById;
        Document.prototype.getElementById = function (id) {
          if (id === 'contact-form') {
            document.documentElement.dataset.injectedFailure = 'yes';
            throw new Error('synthetic boot failure');
          }
          return original.call(this, id);
        };
      });
    await page.goto('/');
    if (blocked) expect(blocked()).toBe(1);
    if (mode === 'boot-failure')
      await expect(page.locator('html')).toHaveAttribute(
        'data-injected-failure',
        'yes'
      );
    const link = page.locator('[data-contact-email]');
    await link.scrollIntoViewIfNeeded();
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute(
      'href',
      'mailto:contact@adrianguichard.dev'
    );
    await expect(link).toHaveText('contact@adrianguichard.dev');
    await expect
      .poll(() =>
        link.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const hit = document.elementFromPoint(
            r.x + r.width / 2,
            r.y + r.height / 2
          );
          return hit === el || el.contains(hit);
        })
      )
      .toBe(true);
    await link.focus();
    await expect(link).toBeFocused();
    await page.screenshot({ path: testInfo.outputPath(`contact-${mode}.png`) });
    await context.close();
  });
}
