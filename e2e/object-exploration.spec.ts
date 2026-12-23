import {
  expect,
  test,
  type Locator,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { journey } from './journey';
import { openRail, waitForScrollEnd } from './scroll-settle';

interface Pose {
  kind: string | null;
  piece: string;
  weight: number;
  selected: number;
}

const pose = async (page: Page): Promise<Pose> =>
  JSON.parse(
    (await page.locator('#world-3d').getAttribute('data-exploration-pose')) ??
      '{}'
  ) as Pose;

async function enter(page: Page, path: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(path);
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90_000 });
  await waitForScrollEnd(page);
  return errors;
}

/** Ouvre la vue par le bouton posé près de la sculpture, comme un visiteur. */
async function open(page: Page, piece: string, isMobile: boolean) {
  const lens = page.locator(`.ag-lens[data-piece="${piece}"]`);
  await expect(lens).toBeEnabled({ timeout: 60_000 });
  if (isMobile) await lens.tap();
  else await lens.click();
  // La boîte de dialogue n'a pas de surface propre : c'est la zone à tourner
  // et sa barre, posées en position fixe, qui se voient.
  const view = page.locator('.ag-view[open]');
  await expect(
    view.locator('.ag-surface, .inspection-stage').first()
  ).toBeVisible();
  await expect(view.locator('.inspection-panel')).toBeVisible();
  await expect(lens).toHaveAttribute('aria-expanded', 'true');
  return { lens, view };
}

/** Glissement réel : événements tactiles sur Android, souris ailleurs. */
async function drag(
  page: Page,
  info: TestInfo,
  from: { x: number; y: number },
  dx: number,
  dy = 0
): Promise<void> {
  const { x, y } = from;
  if (info.project.name !== 'android-chromium') {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 8 });
    await page.mouse.up();
    return;
  }
  const session = await page.context().newCDPSession(page);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y, id: 0 }],
  });
  for (let i = 1; i <= 8; i++) {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8, id: 0 }],
    });
    await page.waitForTimeout(30);
  }
  // Relâchement au repos : sinon CDP lance un élan qui absorbe le toucher suivant.
  await page.waitForTimeout(180);
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await session.detach();
}

const centre = async (page: Page, selector: string) => {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`Surface absente : ${selector}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

/** Textes de la page dont une ligne passe sous un élément, à 3 px près. */
const textUnder = (element: Locator): Promise<string[]> =>
  element.evaluate((node) => {
    const box = node.getBoundingClientRect();
    const texts = document.createTreeWalker(
      document.querySelector('main')!,
      NodeFilter.SHOW_TEXT
    );
    const hits: string[] = [];
    while (texts.nextNode()) {
      const text = texts.currentNode as Text;
      const range = document.createRange();
      range.selectNodeContents(text);
      for (const line of range.getClientRects())
        if (
          text.data.trim() &&
          line.width > 1 &&
          line.left < box.right &&
          line.right > box.left &&
          line.top < box.bottom - 3 &&
          line.bottom > box.top + 3
        )
          hits.push(text.data.trim());
    }
    return hits;
  });

test('la baie se tourne au doigt et au clavier, technologie par technologie', async ({
  page,
  isMobile,
}, info) => {
  test.setTimeout(120_000);
  const errors = await enter(page, '/?trace#stack');
  const { lens, view } = await open(page, 'stack', isMobile);
  await expect(page.locator('[data-explore-close]')).toBeFocused();
  await expect.poll(async () => (await pose(page)).weight).toBe(1);

  // Glisser tourne la baie sans faire défiler la page.
  const turn = page.locator('[data-explore-turn]');
  const y = await page.evaluate(() => scrollY);
  const middle = await centre(page, '.inspection-stage');
  await drag(page, info, middle, 70);
  await expect(turn).not.toHaveValue('0');
  expect(await page.evaluate(() => scrollY)).toBeCloseTo(y, 0);
  await page.locator('[data-explore-reset]').click();
  await expect(turn).toHaveValue('0');

  // Au clavier : flèches pour tourner, Origine pour revenir.
  await page.locator('.inspection-stage').focus();
  await page.keyboard.press('ArrowRight');
  await expect(turn).not.toHaveValue('0');
  await page.keyboard.press('Home');
  await expect(turn).toHaveValue('0');

  // Famille puis technologie : le choix se lit, un second clic le relâche.
  await page.locator('[data-explore-part="2"]').evaluate(click);
  await expect.poll(async () => (await pose(page)).selected).toBe(2);
  const tech = page.locator('[data-explore-tech="1"]');
  const name = (await tech.textContent())!;
  await tech.evaluate(click);
  await expect(tech).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-explore-reading]')).toContainText(name);
  await tech.evaluate(click);
  await expect(tech).toHaveAttribute('aria-pressed', 'false');

  await page.keyboard.press('Escape');
  await expect(view).toHaveCount(0);
  await expect(lens).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(async () => (await pose(page)).weight).toBe(0);
  expect((await pose(page)).kind).toBeNull();
  expect(errors).toEqual([]);
});

test('toute façon de quitter le chapitre referme la vue', async ({
  page,
  isMobile,
}, info) => {
  test.setTimeout(180_000);
  const errors = await enter(page, '/?trace#stack');
  const size = page.viewportSize()!;
  const back = async () => {
    await openRail(page);
    await page.locator('.rail__dot[data-rail="stack"]').click();
    await waitForScrollEnd(page);
  };
  const exits: [string, () => Promise<void>][] = [
    [
      'défilement',
      async () => {
        const middle = await centre(page, '.inspection-stage');
        if (info.project.name === 'android-chromium')
          await drag(page, info, middle, 0, -160);
        else if (isMobile)
          // WebKit mobile n'expose ni molette ni glissement natif.
          await page
            .locator('.inspection-stage')
            .dispatchEvent('wheel', { deltaY: 180 });
        else {
          await page.mouse.move(middle.x, middle.y);
          await page.mouse.wheel(0, 180);
        }
      },
    ],
    ['langue', () => page.locator('#lang-toggle').click()],
    [
      'taille de fenêtre',
      () =>
        page.setViewportSize({ width: size.width, height: size.height - 40 }),
    ],
    [
      'autre chapitre',
      () => page.locator('.hud__btn--link[href="#contact"]').click(),
    ],
  ];
  for (const [name, leave] of exits) {
    await back();
    await open(page, 'stack', isMobile);
    await leave();
    await expect(page.locator('.ag-view[open]'), name).toHaveCount(0);
    await expect.poll(async () => (await pose(page)).kind, name).toBeNull();
    await waitForScrollEnd(page);
  }

  // Décor coupé : plus de vue ni de bouton ; rallumé, tout revient.
  await back();
  await open(page, 'stack', isMobile);
  await page.locator('#controls-open').click();
  const decor = page.locator('[role=switch][data-i18n-aria="controls.bg"]');
  await decor.click();
  await expect(page.locator('.ag-view[open]')).toHaveCount(0);
  await expect(page.locator('#world-3d')).toHaveAttribute('data-paused', '');
  await decor.click();
  await page.keyboard.press('Escape');
  await open(page, 'stack', isMobile);
  await expect(page.locator('canvas')).toHaveCount(1);
  expect(errors).toEqual([]);
});

for (const piece of ['stack', 'opensource'])
  test(`au clavier, la vue de ${piece} attend la palette et se ferme en quittant le chapitre`, async ({
    page,
    isMobile,
  }) => {
    test.setTimeout(120_000);
    const errors = await enter(page, `/#${piece}`);
    const { view } = await open(page, piece, isMobile);
    const close = view.locator('.inspection-panel__head button');
    await expect(close).toBeFocused();

    // Échap ferme la palette seule, et le focus revient dans la vue.
    const palette = page.locator('.palette');
    await page.keyboard.press('Control+k');
    await expect(palette).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();
    await expect(view).toHaveCount(1);
    await expect(close).toBeFocused();

    await page.keyboard.press('Control+k');
    await page.keyboard.type('ludora');
    await page.keyboard.press('Enter');
    await waitForScrollEnd(page);
    await expect(view).toHaveCount(0);
    await expect(page.locator('.ag-lens')).toHaveAttribute(
      'data-piece',
      'ludora'
    );
    // La vue refermée ne reprend pas le focus à la destination.
    await expect(page.locator('#ludora .chapter__name')).toBeFocused();
    expect(errors).toEqual([]);
  });

for (const piece of ['stack', 'contact'])
  test(`barre d’adresse repliée : la vue de ${piece} reste ouverte et rien n’est réalloué`, async ({
    page,
    isMobile,
  }) => {
    test.setTimeout(120_000);
    const errors = await enter(page, `/#${piece}`);
    const { view } = await open(page, piece, isMobile);
    // Un téléphone annonce un redimensionnement, l'écran de référence ne bouge pas.
    const reallocations = await page.evaluate(() => {
      const observer = new MutationObserver(() => {});
      observer.observe(document.getElementById('world-3d')!, {
        attributeFilter: ['width', 'height'],
      });
      for (let i = 0; i < 4; i++) window.dispatchEvent(new Event('resize'));
      return observer.takeRecords().length;
    });
    expect(reallocations).toBe(0);
    await expect(view).toHaveCount(1);
    await expect.poll(async () => (await pose(page)).weight).toBe(1);
    expect(errors).toEqual([]);
  });

test('le bouton de la vue 3D ne recouvre aucun texte, formulaire ouvert compris', async ({
  page,
  isMobile,
}) => {
  const errors = await enter(page, '/#contact');
  const lens = page.locator('.ag-lens');
  await expect(lens).toBeEnabled({ timeout: 60_000 });
  const covered = () => textUnder(lens);
  await expect.poll(covered).toEqual([]);

  const toggle = page.locator('.contact__form-toggle');
  if (isMobile) await toggle.tap();
  else await toggle.click();
  await expect(page.locator('.contact__disclosure')).toHaveAttribute(
    'open',
    ''
  );
  await waitForScrollEnd(page);
  await expect.poll(covered).toEqual([]);

  for (const id of ['intro', 'stack', 'freelance', 'galaxy', 'opensource']) {
    await page.evaluate(
      (target) => document.getElementById(target)!.scrollIntoView(),
      id
    );
    await waitForScrollEnd(page);
    await expect.poll(covered, { message: id }).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test('la vue 3D garde la pièce à une taille utile et sa barre évite le texte', async ({
  page,
  isMobile,
}) => {
  test.setTimeout(180_000);
  const errors = await enter(page, '/?trace#stack');
  for (const piece of ['stack', 'galaxy', 'opensource', 'contact']) {
    await page.evaluate(
      (id) => document.getElementById(id)!.scrollIntoView(),
      piece
    );
    await waitForScrollEnd(page);
    await expect(
      page.locator(`.ag-lens[data-piece="${piece}"]:not([aria-disabled])`)
    ).toBeVisible({ timeout: 60_000 });
    const width = async () => {
      const { left, right } = (await journey(page))!.box;
      return right - left;
    };
    const rest = await width();
    const { view } = await open(page, piece, isMobile);
    await expect.poll(async () => (await pose(page)).weight).toBe(1);
    // Ouvrir la vue ne doit pas éloigner ce que l'on vient regarder.
    expect(await width(), piece).toBeGreaterThan(rest * 0.6);
    expect(await textUnder(view.locator('.inspection-panel')), piece).toEqual(
      []
    );
    await page.keyboard.press('Escape');
    await expect(view).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('la lettre tourne, s’ouvre et se referme', async ({ page, isMobile }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const errors = await enter(page, '/?trace#contact');
  await expect
    .poll(async () => (await journey(page))?.ready, { timeout: 60_000 })
    .toContain('contact');
  const { lens, view } = await open(page, 'contact', isMobile);
  const stage = view.locator('.ag-surface');
  const ranges = view.locator('.inspection-range:not([hidden]) input');
  await expect(ranges).toHaveCount(3);
  const closed = await stage.screenshot();
  const [yaw, , letter] = await ranges.all();
  await letter.evaluate(setMax);
  await expect
    .poll(async () => (await stage.screenshot()).equals(closed))
    .toBe(false);
  await stage.focus();
  await page.keyboard.press('ArrowRight');
  await expect(yaw).toHaveValue('10');
  await page.keyboard.press('Home');
  await expect(yaw).toHaveValue('0');
  await expect(letter).toHaveValue('0');
  await page.keyboard.press('Escape');
  await expect(view).toHaveCount(0);
  await expect(lens).toHaveAttribute('aria-expanded', 'false');
  expect(errors).toEqual([]);
});

test('sans WebGL, aucun bouton 3D et des compétences toujours filtrables', async ({
  page,
}) => {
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
  const errors = await enter(page, '/#stack');
  await expect(page.locator('html')).not.toHaveAttribute('data-journey');
  await expect(page.locator('.ag-lens:visible')).toHaveCount(0);
  await expect(page.locator('.stack-family:visible')).toHaveCount(4);
  await page.locator('.stack-lens [data-lens]').nth(1).evaluate(click);
  await expect(page.locator('.stack-lens__status')).toContainText('Galaxy');
  expect(errors).toEqual([]);
});

/** Commandes repliées derrière la barre d'outils : même action, sans les déplier. */
const click = (element: Element): void => (element as HTMLElement).click();
const setMax = (element: Element): void => {
  const range = element as HTMLInputElement;
  range.value = range.max;
  range.dispatchEvent(new Event('input', { bubbles: true }));
};
