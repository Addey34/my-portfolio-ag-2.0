import { expect, test, type Page } from '@playwright/test';

/**
 * PORT-3D-CONTACT-001 — la « signature de l'atelier » du parcours modulaire : le portique de vérification devient
 * le monogramme AG, la page reste d'abord un moyen de prendre contact. Chaque test vérifie un engagement :
 * coordonnées et liens intacts (destinations vérifiées, aucun message envoyé), canvas qui n'intercepte rien,
 * sculpture qui ne recouvre pas l'appel à l'action, raccords réversibles, accès direct, retour au Hero, ancre
 * rechargée, redimensionnement, mouvement réduit et repli sans WebGL.
 */
const url = (seed = 0, lang: 'fr' | 'en' = 'fr', hash = ''): string =>
  `${lang === 'en' ? '/en/' : '/'}?parcours=horloge&stack=modulaire&heure=10:09:30&seed=${seed}${hash}`;

test('la scène survit au départ annulé vers la messagerie et au cache de navigation', async ({
  page,
}) => {
  await boot(page, '/#contact');
  await expect(page.locator('html')).toHaveAttribute(
    'data-parcours',
    'modulaire'
  );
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
  await expect(page.locator('html')).toHaveAttribute(
    'data-parcours',
    'modulaire'
  );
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

/** Atelier AIGen posé : chapitre courant du rail, raccord vers Contact non commencé. */
const studiesFormed = (page: Page): Promise<boolean> =>
  page.evaluate(
    () =>
      document
        .querySelector('.rail__dot[aria-current]')
        ?.getAttribute('data-rail') === 'studies' &&
      (window.__fondation?.hero?.state?.()?.dep5 ?? 1) <= 0.001
  );
/** Lettre formée : le dernier raccord (AIGen → Contact) est achevé dans la scène. */
const formed = async (page: Page): Promise<boolean> =>
  ((await page.evaluate(() => window.__fondation?.hero?.state?.()?.dep5)) ??
    0) >= 0.999;
const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
const worldState = (page: Page) =>
  page.evaluate(() => window.__fondation?.hero?.state?.());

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
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);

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
  // La lettre en cubes remplace la lettre scellée historique : plus de bouton d'examen d'un objet absent.
  await expect(page.locator('#contact .contact__exhibit')).toBeHidden();
  expect(await overflow(page)).toBeLessThanOrEqual(1);
  await page.screenshot({ path: info.outputPath('contact-fr.png') });

  await boot(page, url(0, 'en'));
  await scrollTo(page, 'contact');
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);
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
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);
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
  await expect
    .poll(async () => (await worldState(page))?.dep5, { timeout: 10_000 })
    .toBe(1);
  const overlap = await page.evaluate(() => {
    const box = window.__fondation?.hero?.box?.();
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
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);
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

test('raccord AIGen → lettre réversible, graines 0 et 3 : la matière ne disparaît jamais', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  for (const seed of [0, 3]) {
    await boot(page, url(seed));
    await scrollTo(page, 'studies', 0.1);
    await expect
      .poll(() => studiesFormed(page), { timeout: 20_000 })
      .toBe(true);
    expect(await formed(page)).toBe(false);
    // En plein raccord : ni atelier complet, ni lettre complète.
    await scrollTo(page, 'contact', -0.5);
    await expect
      .poll(async () => (await worldState(page))?.dep5 ?? -1, {
        timeout: 10_000,
      })
      .toBeGreaterThan(0.2);
    expect((await worldState(page))?.dep5 ?? 2).toBeLessThan(0.95);
    // Arrivée : la lettre est posée, la matière est toujours montée (jamais de page vide).
    await scrollTo(page, 'contact');
    await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);
    expect((await worldState(page))?.dep5).toBe(1);
    // Retour : l'atelier AIGen se reforme, plus de lettre.
    await scrollTo(page, 'studies', 0.1);
    await expect
      .poll(() => studiesFormed(page), { timeout: 20_000 })
      .toBe(true);
    await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(false);
    expect((await worldState(page))?.dep5 ?? 1).toBeLessThan(0.01);
  }
  expect(errors).toEqual([]);
});

test('accès direct, aller-retour Hero ↔ Contact, sauts et inversions : l’état suit la position', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await boot(page, url());
  // Hero → Contact : composition cohérente sans passer par les dix chapitres.
  await scrollTo(page, 'contact');
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);
  await expect
    .poll(async () => (await worldState(page))?.dep5, { timeout: 10_000 })
    .toBe(1);
  // Contact → Hero : le monogramme du Hero revient, plus de lettre.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(false);
  await expect
    .poll(async () => (await worldState(page))?.journey ?? 9, {
      timeout: 10_000,
    })
    .toBeLessThan(0.05);
  expect((await worldState(page))?.dep5 ?? 1).toBe(0);
  // Sauts rapides et inversions.
  const steps: [string, number, boolean][] = [
    ['contact', 0, true],
    ['galaxy', 0, false],
    ['contact', 0, true],
    ['studies', 0.1, false],
    ['contact', -0.65, false],
    ['studies', 0.1, false],
    ['contact', 0, true],
  ];
  for (const [id, off, expected] of steps) {
    await scrollTo(page, id, off);
    await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(expected);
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
  await expect.poll(() => formed(page), { timeout: 30_000 }).toBe(true);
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
  await expect
    .poll(async () => (await worldState(page))?.dep5, { timeout: 10_000 })
    .toBe(1);
  expect(await page.evaluate(() => location.hash)).toBe('#contact');
  // Ouverture directe sur l'ancre (nouvelle visite, sans position restaurée) : la signature est posée dès l'arrivée.
  await page.goto('about:blank');
  await page.goto(url(0, 'fr', '#contact'));
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90_000 });
  await expect.poll(() => formed(page), { timeout: 30_000 }).toBe(true);
  await expect
    .poll(async () => (await worldState(page))?.dep5, { timeout: 10_000 })
    .toBe(1);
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
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);
  for (const size of [
    { width: 1180, height: 760 },
    { width: 1920, height: 1080 },
    { width: 900, height: 700 },
    { width: 1280, height: 720 },
  ]) {
    await page.setViewportSize(size);
    await page.waitForTimeout(600);
    await scrollTo(page, 'contact');
    await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);
    expect((await worldState(page))?.dep5).toBe(1);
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
  await expect.poll(() => formed(page), { timeout: 20_000 }).toBe(true);
  const s = await worldState(page);
  expect(s?.dep5).toBe(1);
  await scrollTo(page, 'contact', -0.5);
  await expect
    .poll(async () => [0, 1].includes((await worldState(page))?.dep5 ?? 0.5), {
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
