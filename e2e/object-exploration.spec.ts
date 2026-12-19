import {
  expect,
  test,
  type Locator,
  type Page,
  type Route,
} from '@playwright/test';
import { openRail, waitForScrollEnd } from './scroll-settle';

interface Pose {
  kind: 'stack' | 'contact' | null;
  scene: string;
  weight: number;
  selected: number;
  hinge: number;
  paperVisible: boolean;
  frontEmission: number[];
  paperMatrix: number[];
  parts: {
    position: number[];
    rotation: number[];
    matrix: number[];
    screen: number[];
  }[];
}

async function pose(page: Page): Promise<Pose> {
  return JSON.parse(
    (await page.locator('#world-3d').getAttribute('data-exploration-pose')) ??
      '{}'
  ) as Pose;
}

test.use({ video: 'on' });
test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus)
    await info.attach('dom-inputs', {
      body: JSON.stringify(
        await page.evaluate(() => Reflect.get(window, '__inspectionInputs'))
      ),
      contentType: 'application/json',
    });
});
for (const mode of ['normal', 'reduced', 'fallback'] as const) {
  test(`cabinet tridimensionnel : ${mode}`, async ({
    page,
    isMobile,
  }, info) => {
    test.skip(
      mode !== 'fallback',
      'Ancien panneau d’inspection (bouton [data-explore], lettre .glb et son papier) : le parcours modulaire ouvre l’exploration par .ag-lens, couverte par product-exploration.spec.ts.'
    );
    test.setTimeout(240000);
    page.setDefaultTimeout(25000);
    const errors: string[] = [];
    let heldLetter: Route | undefined;
    if (mode === 'normal')
      await page.route('**/models/contact_letter.glb{,.gz}', (route) => {
        heldLetter = route;
      });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.addInitScript(() => {
      const inputs: unknown[] = [];
      Reflect.set(window, '__inspectionInputs', inputs);
      for (const name of ['pointerdown', 'pointerup', 'pointercancel', 'click'])
        document.addEventListener(
          name,
          (event) => {
            const target = event.target as HTMLElement;
            inputs.push({
              type: event.type,
              time: performance.now(),
              target: target.outerHTML?.slice(0, 180),
              y: scrollY,
              amount: document.querySelector<HTMLInputElement>(
                '[data-explore-amount]'
              )?.value,
            });
            if (inputs.length > 50) inputs.shift();
          },
          true
        );
    });
    if (mode !== 'normal') await page.emulateMedia({ reducedMotion: 'reduce' });
    if (mode === 'fallback')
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
    const navigate = async (id: string) => {
      if (id === 'stack') {
        await openRail(page);
        await page.locator('.rail a[href="#stack"]').click();
      } else if (id === 'contact') {
        await page.locator('.hud__btn--link').click();
        await expect(page).toHaveURL(/#contact$/);
      } else {
        await page.locator('#palette-open').click();
        await page
          .locator('.palette__input')
          .fill(id === 'stack' ? 'Stacks' : 'Galaxy');
        await page.locator('.palette__item').first().click();
      }
      await waitForScrollEnd(page);
    };
    const act = async (node: Locator) => {
      if (!(await node.evaluate((el) => el.closest('.inspection-panel')))) {
        await node.evaluate((el) => {
          const top = el.getBoundingClientRect().top - 300;
          if (document.documentElement.classList.contains('lenis'))
            window.dispatchEvent(
              new WheelEvent('wheel', {
                deltaY: top,
                bubbles: true,
                cancelable: true,
              })
            );
          else window.scrollBy({ top, behavior: 'instant' });
        });
        await waitForScrollEnd(page);
        await page.waitForTimeout(250);
      }
      // Le défilement de mise en vue peut suspendre momentanément l'examen.
      await expect(node).toBeEnabled({ timeout: 40000 });
      if (isMobile) await node.tap();
      else {
        await page.keyboard.press('Tab');
        await node.focus();
        await expect(node).toBeFocused();
        await page.keyboard.press('Enter');
      }
    };
    const opened = async (kind: 'stack' | 'contact') => {
      const launch = page.locator(`[data-explore="${kind}"]`);
      await expect(launch).toBeEnabled({ timeout: 40000 });
      await act(launch);
      await expect(page.locator('.inspection-panel')).toBeVisible();
      await expect
        .poll(async () => {
          const value = await pose(page);
          return value.kind === kind && value.weight === 1;
        })
        .toBe(true);
    };
    const rangeEnd = async (selector: string) => {
      await page.locator(selector).focus();
      await page.keyboard.press('End');
      await expect(page.locator(selector)).toHaveValue(
        selector.includes('amount') ? '100' : '140'
      );
    };
    const drag = async (x: number, y: number, dx: number, dy = 0) => {
      if (info.project.name === 'android-chromium') {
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
        // Relâchement au repos : CDP peut sinon lancer un fling qui absorbe le tap suivant,
        // reproduit aussi sur une page sans application, sans Lenis et sans capture.
        await page.waitForTimeout(180);
        await session.send('Input.dispatchTouchEvent', {
          type: 'touchEnd',
          touchPoints: [],
        });
        await session.detach();
      } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y + dy, { steps: 8 });
        await page.mouse.up();
      }
    };
    await page.goto('/');
    await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90000 });
    await navigate('stack');
    if (mode === 'fallback') {
      await expect(page.locator('[data-explore=stack]')).toBeDisabled();
      await expect(
        page.locator('#stack .inspection-availability')
      ).toBeVisible();
      await expect(page.locator('.stack-family:visible')).toHaveCount(4);
      await page
        .locator('.stack-lens button')
        .nth(1)
        .evaluate((el: HTMLButtonElement) => el.click());
      await expect(page.locator('.stack-lens__status')).toContainText('Galaxy');
      await navigate('contact');
      await expect(page.locator('[data-explore=contact]')).toBeDisabled();
      await expect(page.locator('[data-contact-email]')).toHaveAttribute(
        'href',
        /^mailto:/
      );
      expect(errors).toEqual([]);
      return;
    }
    await opened('stack');
    await expect(page.locator('[data-explore-close]')).toBeFocused();
    const assembled = await page
      .locator('.inspection-stage')
      .screenshot({ path: info.outputPath('cube-assembled.png') });
    await rangeEnd('[data-explore-amount]');
    await expect
      .poll(async () => (await pose(page)).parts[0]?.position[2])
      .toBeGreaterThan(1);
    const expanded = await page
      .locator('.inspection-stage')
      .screenshot({ path: info.outputPath('cube-expanded.png') });
    expect(expanded.equals(assembled)).toBe(false);
    let value = await pose(page);
    const target = value.parts[2].screen;
    if (isMobile) await page.touchscreen.tap(target[0], target[1]);
    else await page.mouse.click(target[0], target[1]);
    await expect.poll(async () => (await pose(page)).selected).toBe(2);
    await expect
      .poll(async () => (await pose(page)).parts[2].position[2])
      .toBeGreaterThan(1);
    expect((await pose(page)).frontEmission).toContain(1.55);
    value = await pose(page);
    const yBefore = await page.evaluate(() => scrollY);
    await drag(value.parts[2].screen[0], value.parts[2].screen[1], 60);
    await expect
      .poll(async () => (await pose(page)).parts[2].rotation[1])
      .toBeGreaterThan(0.4);
    expect(
      Math.abs((await page.evaluate(() => scrollY)) - yBefore)
    ).toBeLessThan(2);
    await page.screenshot({
      path: info.outputPath('cube-direct-manipulation.png'),
    });
    // Un geste réellement commencé est annulé ; Android conserve une source tactile unique.
    const committed = await pose(page);
    if (info.project.name === 'android-chromium') {
      const cdp = await page.context().newCDPSession(page);
      const [x, y] = committed.parts[2].screen;
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y }],
      });
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x: x + 25, y }],
      });
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchCancel',
        touchPoints: [],
      });
      await cdp.detach();
    } else {
      await page.mouse.move(...(committed.parts[2].screen as [number, number]));
      await page.mouse.down();
      await page.mouse.move(
        committed.parts[2].screen[0] + 25,
        committed.parts[2].screen[1],
        { steps: 3 }
      );
      await page
        .locator('.inspection-stage')
        .dispatchEvent('pointercancel', { pointerId: 1 });
      await page.mouse.up();
    }
    await expect
      .poll(async () => (await pose(page)).parts[2].rotation[1])
      .toBeCloseTo(committed.parts[2].rotation[1], 5);
    await act(page.locator('[data-explore-reset]'));
    await expect(page.locator('[data-explore-amount]')).toHaveValue('0');
    await expect
      .poll(async () => (await pose(page)).parts[0].position[0])
      .toBeCloseTo(-0.525, 4);
    await page.locator('[data-explore-close]').press('Escape');
    await expect(page.locator('.inspection-panel')).toBeHidden();
    await expect(page.locator('[data-explore=stack]')).toBeFocused();
    await expect.poll(async () => (await pose(page)).weight).toBe(0);
    value = await pose(page);
    expect(value.kind).toBeNull();
    expect(value.parts[0].position[0]).toBeCloseTo(-0.81, 3);
    expect(value.parts[0].rotation[1]).toBeCloseTo(0, 6);
    await page.screenshot({
      path: info.outputPath('cube-return-narrative.png'),
    });
    await opened('stack');
    await page.locator('.inspection-stage').focus();
    await page.keyboard.press('ArrowRight');
    await expect
      .poll(async () => (await pose(page)).parts[0].rotation[1])
      .toBeCloseTo(0.15, 4);
    await page.keyboard.press('Home');
    await expect
      .poll(async () => (await pose(page)).parts[0].rotation[1])
      .toBeCloseTo(0, 6);
    const beforePan = await page.evaluate(() => scrollY);
    const [panX, panY] = (await pose(page)).parts[2].screen;
    let observedPan = 0;
    if (info.project.name === 'android-chromium') {
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: panX, y: panY }],
      });
      for (let step = 1; step <= 10; step++) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x: panX, y: Math.max(5, panY - step * 30) }],
        });
        await page.waitForTimeout(20);
        observedPan = Math.max(
          observedPan,
          (await page.evaluate(() => scrollY)) - beforePan
        );
      }
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
      await cdp.detach();
    } else if (info.project.name === 'iphone-webkit') {
      // WebKit mobile n'expose pas de glissement natif via Playwright.
      await page.locator('.inspection-stage').evaluate((stage) => {
        stage.dispatchEvent(
          new WheelEvent('wheel', {
            deltaY: 180,
            bubbles: true,
            cancelable: true,
          })
        );
        if (document.documentElement.classList.contains('lenis'))
          window.dispatchEvent(
            new WheelEvent('wheel', {
              deltaY: 180,
              bubbles: true,
              cancelable: true,
            })
          );
        else window.scrollBy(0, 180);
      });
    } else {
      await page.mouse.move(panX, panY);
      await page.mouse.wheel(0, 180);
    }
    await expect(page.locator('.inspection-panel')).toBeHidden();
    // Observer le déplacement pendant le geste : l'aimantation narrative existante
    // peut ensuite ramener un petit pan près du début du chapitre.
    await expect
      .poll(async () =>
        Math.max(observedPan, (await page.evaluate(() => scrollY)) - beforePan)
      )
      .toBeGreaterThan(60);
    await waitForScrollEnd(page);
    await navigate('stack');
    await opened('stack');
    await page.locator('#lang-toggle').click();
    await expect(page.locator('.inspection-panel')).toBeHidden();
    await expect(page.locator('[data-explore=stack]')).toHaveText(
      'Unfold the cube · 3D'
    );
    await page.locator('#lang-toggle').click();
    await opened('stack');
    await page.locator('#controls-open').click();
    const background = page.locator('.controls [role=switch]').first();
    await background.click();
    await expect(page.locator('.inspection-panel')).toBeHidden();
    await expect(page.locator('canvas')).toHaveAttribute('data-paused', '');
    await background.click();
    await page.keyboard.press('Escape');
    await expect.poll(async () => (await pose(page)).weight).toBe(0);
    await opened('stack');
    await rangeEnd('[data-explore-amount]');
    await navigate('galaxy');
    await expect(page.locator('.inspection-panel')).toBeHidden();
    await expect(page.locator('#galaxy .chapter__name')).toBeInViewport();
    await navigate('stack');
    await expect.poll(async () => (await pose(page)).kind).toBeNull();
    await navigate('contact');
    if (mode === 'normal') {
      // La transition finit avant l'arrivée du modèle : aucune navigation/locale/resize
      // ne doit être nécessaire pour rendre le bouton disponible après son analyse.
      await page.waitForTimeout(3000);
      await expect(page.locator('[data-explore=contact]')).toBeDisabled();
      expect(heldLetter).toBeDefined();
      await heldLetter!.continue();
      await expect(page.locator('[data-explore=contact]')).toBeEnabled({
        timeout: 30000,
      });
    }
    await opened('contact');
    const captureLetter = async (name: string) => {
      const stage = page.locator('.inspection-stage');
      await expect(stage).toBeVisible();
      await expect(stage).toBeInViewport({ ratio: 0.99 });
      // Montrer la lettre, le cartel d'examen et les commandes dans leur cadrage réel.
      const shot = await page.screenshot({ path: info.outputPath(name) });
      await expect(stage).toBeVisible();
      expect((await pose(page)).kind).toBe('contact');
      return shot;
    };
    const letterClosed = await captureLetter('letter-sealed.png');
    value = await pose(page);
    await drag(value.parts[0].screen[0], value.parts[0].screen[1], 155);
    await expect.poll(async () => (await pose(page)).hinge).toBeLessThan(-2.5);
    await expect.poll(async () => (await pose(page)).paperVisible).toBe(true);
    const letterOpen = await captureLetter('letter-open.png');
    expect(letterOpen.equals(letterClosed)).toBe(false);
    await page.screenshot({
      path: info.outputPath('letter-open-composition.png'),
    });
    await act(page.locator('[data-explore-reset]'));
    await expect.poll(async () => (await pose(page)).hinge).toBeCloseTo(0, 6);
    await rangeEnd('[data-explore-amount]');
    await expect.poll(async () => (await pose(page)).paperVisible).toBe(true);
    await act(page.locator('[data-explore-close]'));
    await expect.poll(async () => (await pose(page)).weight).toBe(0);
    value = await pose(page);
    expect(value.hinge).toBeCloseTo(0, 6);
    expect(value.paperVisible).toBe(false);
    await expect(page.locator('[data-explore=contact]')).toBeFocused();
    await page.screenshot({
      path: info.outputPath('letter-return-narrative.png'),
    });
    await opened('contact');
    if (isMobile) {
      await page.setViewportSize({ width: 360, height: 640 });
      await expect(page.locator('.inspection-panel')).toBeHidden();
      await navigate('contact');
      await opened('contact');
      await rangeEnd('[data-explore-amount]');
      await expect.poll(async () => (await pose(page)).paperVisible).toBe(true);
      await page.screenshot({
        path: info.outputPath('letter-small-360x640.png'),
      });
      await act(page.locator('[data-explore-close]'));
      await expect(page.locator('.inspection-panel')).toBeHidden();
      await opened('contact');
      await page.setViewportSize({ width: 640, height: 360 });
      await expect(page.locator('.inspection-panel')).toBeHidden();
      await navigate('contact');
      await opened('contact');
      await expect(page.locator('[data-explore-close]')).toBeInViewport({
        ratio: 1,
      });
      expect(
        (await page.locator('.inspection-panel').boundingBox())!.height
      ).toBeGreaterThan(100);
      value = await pose(page);
      await drag(value.parts[0].screen[0], value.parts[0].screen[1], 155);
      await expect
        .poll(async () => (await pose(page)).hinge)
        .toBeLessThan(-2.5);
      await page.screenshot({
        path: info.outputPath('letter-landscape-640x360.png'),
      });
      await act(page.locator('[data-explore-close]'));
      await expect(page.locator('.inspection-panel')).toBeHidden();
      await expect
        .poll(async () => (await pose(page)).paperVisible)
        .toBe(false);
      await opened('contact');
    }
    await page.locator('.wordmark').click();
    await waitForScrollEnd(page);
    await expect(page.locator('.inspection-panel')).toBeHidden();
    await expect(page.locator('canvas')).toHaveCount(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth
      )
    ).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
}
