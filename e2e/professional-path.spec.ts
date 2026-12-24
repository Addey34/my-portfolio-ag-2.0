import { captureContact } from './entry-module';
import { appStarted, waitForScrollEnd } from './scroll-settle';
import { expect, test } from '@playwright/test';
import { DICTIONARIES } from '../src/i18n/dictionary';

const offer = {
  fr: DICTIONARIES.fr['freelance.card.system.title'],
  en: DICTIONARIES.en['freelance.card.system.title'],
};
const subject = `${DICTIONARIES.en['contact.subject.mission']} / ${offer.en}`;

test.use({ reducedMotion: 'reduce', video: 'on' });

test('des offres aux preuves et à la correspondance, sans WebGL', async ({
  page,
  isMobile,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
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
  const messages = await captureContact(page);
  const activate = async (target: ReturnType<typeof page.locator>) => {
    if (isMobile) await target.tap();
    else await target.press('Enter');
  };
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden();
  await expect(page.locator('#world-3d')).toBeHidden();
  await page.screenshot({ path: info.outputPath('intro.png'), scale: 'css' });
  // L'accueil mène aux projets ; l'Approche ouvre la route vers les offres.
  const route = page.locator('.approach-route[href="#freelance"]');
  await route.scrollIntoViewIfNeeded();
  await activate(route);
  await expect(page).toHaveURL(/#freelance$/);
  const card = page.locator('#service-app');
  await activate(card.locator('h3 a'));
  await expect(page).toHaveURL(/#service-app$/);
  await page.goBack();
  await expect(page).toHaveURL(/#freelance$/);
  await page.goForward();
  await expect(page).toHaveURL(/#service-app$/);
  await expect(card).toBeInViewport();
  await page.screenshot({ path: info.outputPath('service.png'), scale: 'css' });
  await activate(card.locator('a[href="#magnotes"]'));
  await expect(page).toHaveURL(/#magnotes$/);
  await expect(page.locator('#magnotes .chapter__name')).toBeInViewport();
  await page.screenshot({ path: info.outputPath('proof.png'), scale: 'css' });
  await page.goto('/#service-app');
  await expect(card).toBeInViewport();
  await activate(card.locator('a[href="#contact"]'));
  await expect(page.locator('[data-contact-service]')).toHaveText(offer.fr);
  await page.locator('#lang-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('[data-contact-service]')).toHaveText(offer.en);
  const direct = page.locator('[data-contact-email]');
  const directHref = await direct.getAttribute('href');
  expect(new URL(directHref!).searchParams.get('subject')).toBe(subject);
  await page.locator('#contact-name').fill('Example');
  await page.locator('#contact-email').fill('demo@example.invalid');
  await page
    .locator('#contact-message')
    .fill('Goal: organise a document workflow.');
  await activate(page.locator('#contact-form button[type=submit]'));
  await expect
    .poll(() => messages[0])
    .toMatchObject({
      name: 'Example',
      subject,
    });
  await page.screenshot({
    path: info.outputPath('correspondence.png'),
    scale: 'css',
  });
  await activate(page.locator('[data-clear-service]'));
  await expect(page.locator('.contact__context')).toBeHidden();
  await expect(direct).toHaveAttribute(
    'href',
    'mailto:contact@adrianguichard.dev'
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(await page.evaluate(() => innerWidth));
  expect(errors).toEqual([]);
});

test('le lien d’un service arrive dans le chapitre « Services »', async ({
  page,
  isMobile,
}) => {
  // Les cartes 3 et 4 finissent le chapitre : calées en haut d'un grand écran,
  // elles laissaient voir surtout le chapitre suivant.
  const sizes = isMobile
    ? [page.viewportSize()!]
    : [
        { width: 1440, height: 900 },
        { width: 1920, height: 1080 },
      ];
  for (const size of sizes) {
    await page.setViewportSize(size);
    for (const service of ['web', 'app', '3d', 'delivery']) {
      await page.goto(`/?w=${size.width}&s=${service}#service-${service}`);
      await appStarted(page);
      await waitForScrollEnd(page);
      await expect(page.locator(`#service-${service} h3 a`)).toBeInViewport();
      await expect(
        page.locator('.rail__dot[aria-current="location"]')
      ).toHaveAttribute('data-rail', 'freelance');
    }
  }
});

test('le CV s’ouvre dans la langue de la page, depuis la page et la palette', async ({
  page,
  request,
}) => {
  await page.goto('/');
  await appStarted(page);
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60_000 });
  for (const locale of ['fr', 'en'] as const) {
    if (locale === 'en') await page.locator('#lang-toggle').click();
    const path = `/cv/adrian-guichard-cv-${locale}.pdf`;
    for (const place of ['.offer-aside', '.contact__links']) {
      const link = page.locator(`${place} [data-i18n="cv.link"]`);
      await expect(link).toHaveText(DICTIONARIES[locale]['cv.link']);
      await expect(link).toHaveAttribute('href', path);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener');
    }
    const pdf = await request.get(path);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()['content-type']).toContain('application/pdf');
    expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

    await page.evaluate(() => {
      window.open = (address) => {
        document.documentElement.dataset.opened = String(address);
        return null;
      };
    });
    await page.locator('#palette-open').click();
    await page.locator('.palette__input').fill('cv');
    await expect(page.locator('.palette__item')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('data-opened', path);
    await expect(page.locator('.palette')).toBeHidden();
  }
});
