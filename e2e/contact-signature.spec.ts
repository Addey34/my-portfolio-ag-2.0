import { expect, test, type Page } from '@playwright/test';
import { journey, letterFormed, letterProgress } from './journey';

/**
 * La lettre clôt le parcours, mais la page reste d'abord un moyen de prendre
 * contact. Chaque test vérifie un engagement : coordonnées et liens intacts
 * (aucun message envoyé), toile qui n'intercepte rien, sculpture qui ne
 * recouvre pas l'appel à l'action, passages réversibles, accès direct, retour
 * au début, redimensionnement, mouvement réduit et repli sans WebGL.
 */
const url = (lang: 'fr' | 'en' = 'fr', hash = ''): string =>
  `${lang === 'en' ? '/en/' : '/'}?trace${hash}`;

test('la scène survit au départ annulé vers la messagerie et au cache de navigation', async ({
  page,
}) => {
  await boot(page, '/#contact');
  await expect(page.locator('html')).toHaveAttribute('data-journey');
  const letter = page.locator('.contact__letter');
  const left = await letter.evaluate(
    (node) => node.getBoundingClientRect().left
  );
  const retained = await page.evaluate(() => {
    const canvas = document.querySelector('#world-3d');
    window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
    window.dispatchEvent(
      new PageTransitionEvent('pagehide', { persisted: true })
    );
    window.dispatchEvent(
      new PageTransitionEvent('pageshow', { persisted: true })
    );
    return canvas === document.querySelector('#world-3d');
  });
  expect(retained).toBe(true);
  await expect(page.locator('html')).toHaveAttribute('data-journey');
  await expect(page.locator('.rail__toggle')).toHaveCount(1);
  expect(
    await letter.evaluate((node) => node.getBoundingClientRect().left)
  ).toBeCloseTo(left, 0);
  await page.locator('.contact__form-toggle').click();
  await expect(page.locator('#contact-form')).toBeVisible();
});

const NO_SNAP =
  'html,body{scroll-snap-type:none!important;scroll-behavior:auto!important}';

async function boot(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90_000 });
  await page.addStyleTag({ content: NO_SNAP });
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

/** Open source posé : chapitre courant du rail, passage vers Contact non commencé. */
const previousFormed = async (page: Page): Promise<boolean> =>
  (await page.locator('.rail__dot[aria-current]').getAttribute('data-rail')) ===
    'opensource' && (await letterProgress(page)) === 0;
const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);

const MAIL = 'mailto:contact@adrianguichard.dev';
const GITHUB = 'https://github.com/Addey34';
const LINKEDIN = 'https://www.linkedin.com/in/adrianguichard/';

test('coordonnées et liens professionnels : destinations inchangées, cartel FR et EN, aucun débordement', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url());
  await scrollTo(page, 'contact');
  await expect.poll(() => letterFormed(page), { timeout: 20_000 }).toBe(true);

  const cta = page.locator('#contact [data-contact-primary]');
  await expect(cta).toBeVisible();
  await expect(page.locator('[data-contact-email]')).toHaveAttribute(
    'href',
    MAIL
  );
  await expect(cta).toHaveAccessibleName('Écrire un message');
  const address = page.locator('#contact [data-contact-email]');
  await expect(address).toHaveAttribute('href', MAIL);
  await expect(address).toHaveText('contact@adrianguichard.dev');
  await expect(page.locator('#contact [data-copy-email]')).toBeVisible();
  await expect(
    page.locator('#contact').getByRole('link', { name: 'GitHub', exact: true })
  ).toHaveAttribute('href', GITHUB);
  await expect(
    page
      .locator('#contact')
      .getByRole('link', { name: 'LinkedIn', exact: true })
  ).toHaveAttribute('href', LINKEDIN);
  await expect(page.locator('#contact .contact__availability')).toContainText(
    'Ouvert aux opportunités'
  );
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath('contact-fr.png') });

  await boot(page, url('en'));
  await scrollTo(page, 'contact');
  await expect.poll(() => letterFormed(page), { timeout: 20_000 }).toBe(true);
  await expect(cta).toHaveAccessibleName('Write a message');
  await expect(page.locator('[data-contact-email]')).toHaveAttribute(
    'href',
    MAIL
  );
  await expect(page.locator('#contact .contact__availability')).toContainText(
    'Open to opportunities'
  );
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('le canvas n’intercepte aucun clic et la sculpture ne recouvre pas l’appel à l’action', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await boot(page, url());
  await scrollTo(page, 'contact');
  await expect.poll(() => letterFormed(page), { timeout: 20_000 }).toBe(true);
  const targets = [
    '#contact [data-contact-primary]',
    '#contact [data-contact-email]',
    '#contact [data-copy-email]',
    `#contact a[href="${GITHUB}"]`,
    `#contact a[href="${LINKEDIN}"]`,
  ];
  for (const selector of targets) {
    const node = page.locator(selector).first();
    await node.scrollIntoViewIfNeeded();
    const hit = await node.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(
        r.left + r.width / 2,
        r.top + r.height / 2
      );
      return Boolean(top && (top === el || el.contains(top)));
    });
    expect(hit, selector).toBe(true);
  }
  await scrollTo(page, 'contact');
  const overlap = await page.evaluate(() => {
    const box = window.__journey?.state().box;
    const cta = document
      .querySelector('#contact [data-contact-primary]')
      ?.getBoundingClientRect();
    if (!box || !cta) return null;
    const w = Math.min(box.right, cta.right) - Math.max(box.left, cta.left);
    const h = Math.min(box.bottom, cta.bottom) - Math.max(box.top, cta.top);
    return w > 0 && h > 0 ? w * h : 0;
  });
  expect(overlap).toBe(0);
});

test('clavier : l’appel à l’action est atteint à la tabulation, le focus est visible et le canvas ne le capte pas', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'clavier : profils de bureau');
  test.setTimeout(120_000);
  await boot(page, url());
  await scrollTo(page, 'contact');
  await expect.poll(() => letterFormed(page), { timeout: 20_000 }).toBe(true);
  // Le titre précède l'appel à l'action : on y pose le point de départ puis on tabule.
  await page.locator('#contact .contact__lead').evaluate((el) => {
    el.setAttribute('tabindex', '-1');
    (el as HTMLElement).focus();
  });
  await page.keyboard.press('Tab');
  const active = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return null;
    const css = getComputedStyle(el);
    return {
      primary: el.hasAttribute('data-contact-primary'),
      outline: css.outlineStyle !== 'none' && css.outlineWidth !== '0px',
      shadow: css.boxShadow !== 'none',
    };
  });
  expect(active?.primary).toBe(true);
  expect(active?.outline || active?.shadow).toBe(true);
  await page.keyboard.press('Tab');
  await expect(page.locator('#contact [data-contact-email]')).toBeFocused();
});

test('passage Open source → lettre réversible, sans page vide', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url());
  await scrollTo(page, 'opensource', 0.1);
  await expect.poll(() => previousFormed(page), { timeout: 20_000 }).toBe(true);
  expect(await letterFormed(page)).toBe(false);
  // En plein passage : ni optique, ni lettre complètes.
  await scrollTo(page, 'contact', -0.5);
  await expect
    .poll(() => letterProgress(page), { timeout: 10_000 })
    .toBeGreaterThan(0.2);
  expect(await letterProgress(page)).toBeLessThan(0.95);
  // Arrivée : la lettre est posée et dessinée.
  await scrollTo(page, 'contact');
  await expect.poll(() => letterFormed(page), { timeout: 20_000 }).toBe(true);
  expect((await journey(page))?.ready).toContain('contact');
  // Retour : l'optique se reforme, plus de lettre.
  await scrollTo(page, 'opensource', 0.1);
  await expect.poll(() => previousFormed(page), { timeout: 20_000 }).toBe(true);
  expect(await letterFormed(page)).toBe(false);
  expect(await letterProgress(page)).toBeLessThan(0.01);
  expect(errors).toEqual([]);
});

test('accès direct, aller-retour Hero ↔ Contact, sauts et inversions : l’état suit la position', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url());
  // Hero → Contact : composition cohérente sans s'arrêter aux chapitres traversés.
  await scrollTo(page, 'contact');
  await expect.poll(() => letterFormed(page), { timeout: 20_000 }).toBe(true);
  // Contact → Hero : le monogramme du Hero revient, plus de lettre.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => letterFormed(page), { timeout: 20_000 }).toBe(false);
  await expect
    .poll(async () => (await journey(page))?.shown, { timeout: 10_000 })
    .toBe('top');
  expect(await letterProgress(page)).toBe(0);
  // Sauts rapides et inversions.
  const steps: [string, number, boolean][] = [
    ['contact', 0, true],
    ['galaxy', 0, false],
    ['contact', 0, true],
    ['opensource', 0.1, false],
    ['contact', -0.65, false],
    ['opensource', 0.1, false],
    ['contact', 0, true],
  ];
  for (const [id, off, expected] of steps) {
    await scrollTo(page, id, off);
    await expect
      .poll(() => letterFormed(page), { timeout: 20_000 })
      .toBe(expected);
  }
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('navigation : lien Contact du bandeau, cible entière, ouverture sur l’ancre', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url());
  await page.locator('.hud__btn--link[href="#contact"]').first().click();
  await expect.poll(() => letterFormed(page), { timeout: 30_000 }).toBe(true);
  // Arrivée exacte : le haut de la section est à l'ancre (à la marge près des commandes), pas entre deux états,
  // quelle que soit la précision de défilement du moteur (WebKit défile par tiers de pixel).
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          Math.abs(
            document.getElementById('contact')!.getBoundingClientRect().top
          )
        ),
      { timeout: 10_000 }
    )
    .toBeLessThanOrEqual(80);
  expect(await page.evaluate(() => location.hash)).toBe('#contact');
  // Ouverture directe sur l'ancre (nouvelle visite, sans position restaurée) : la signature est posée dès l'arrivée.
  await page.goto('about:blank');
  await page.goto(url('fr', '#contact'));
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90_000 });
  await expect.poll(() => letterFormed(page), { timeout: 30_000 }).toBe(true);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('redimensionnement près du bas de page : la composition reste posée, sans débordement', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'redimensionnement : profils de bureau');
  test.setTimeout(120_000);
  await boot(page, url());
  await scrollTo(page, 'contact');
  await expect.poll(() => letterFormed(page), { timeout: 20_000 }).toBe(true);
  for (const size of [
    { width: 1180, height: 760 },
    { width: 1920, height: 1080 },
    { width: 900, height: 700 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(600);
    await scrollTo(page, 'contact');
    await expect.poll(() => letterFormed(page), { timeout: 20_000 }).toBe(true);
    expect(await overflow(page)).toBeLessThanOrEqual(1);
    await expect(page.locator('#contact [data-contact-primary]')).toBeVisible();
  }
});

test('mouvement réduit avec WebGL : la lettre se montre posée, sans vol de matière', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page, url());
  await scrollTo(page, 'contact');
  await expect.poll(() => letterFormed(page), { timeout: 20_000 }).toBe(true);
  await scrollTo(page, 'contact', -0.5);
  await expect
    .poll(async () => [0, 1].includes((await letterProgress(page)) ?? 0.5), {
      timeout: 10_000,
    })
    .toBe(true);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

test('sans WebGL et en mouvement réduit : Contact reste complet et utilisable', async ({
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
  await page.goto(url());
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90_000 });
  await page.locator('#contact').scrollIntoViewIfNeeded();
  const cta = page.locator('#contact [data-contact-primary]');
  await expect(cta).toBeVisible();
  await expect(page.locator('[data-contact-email]')).toHaveAttribute(
    'href',
    MAIL
  );
  await expect(page.locator('#contact .contact__availability')).toBeVisible();
  await expect(
    page
      .locator('#contact')
      .getByRole('link', { name: 'LinkedIn', exact: true })
  ).toHaveAttribute('href', LINKEDIN);
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});
