import { expect, test, type Locator } from '@playwright/test';
import { openRail, waitForScrollEnd } from '../scroll-settle';

test.use({ video: 'on' });
for (const mode of ['normal', 'reduced', 'fallback'] as const) {
  test(`chaîne et veille sculpturales : ${mode}`, async ({
    page,
    isMobile,
  }, info) => {
    test.setTimeout(180000);
    const started = Date.now();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (info.project.name === 'android-chromium')
      await page.setViewportSize({ width: 360, height: 640 });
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
    await page.goto('/');
    await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90000 });
    const canvas = page.locator('#world-3d');
    const prepare = async (node: Locator) => {
      await node.evaluate((element) => {
        const delta = element.getBoundingClientRect().top - 330;
        if (document.documentElement.classList.contains('lenis'))
          window.dispatchEvent(
            new WheelEvent('wheel', {
              deltaY: delta,
              bubbles: true,
              cancelable: true,
            })
          );
        else window.scrollBy({ top: delta, behavior: 'instant' });
      });
      await waitForScrollEnd(page);
      await expect(node).toBeInViewport();
    };
    const act = async (node: Locator) => {
      await prepare(node);
      if (isMobile) {
        const box = await node.boundingBox();
        if (!box) throw new Error('Commande absente');
        expect(
          await node.evaluate((element) => {
            const r = element.getBoundingClientRect();
            return element.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
            );
          })
        ).toBe(true);
        await page.touchscreen.tap(
          box.x + box.width / 2,
          box.y + box.height / 2
        );
      } else {
        await node.focus();
        await page.keyboard.press('Enter');
      }
    };
    const shot = async (name: string) => {
      await page.screenshot({
        path: info.outputPath(name + '.png'),
        scale: 'css',
      });
    };
    const projection = async () =>
      JSON.parse((await canvas.getAttribute('data-sculpture')) || '{}') as {
        kind?: string;
        tasks?: { state: string; id: string }[];
        diagnostic?: {
          state: string;
          active: string | null;
          opened: number;
          history: { event: string }[];
        };
      };
    const pose = () => canvas.getAttribute('data-sculpture-pose');
    // Le rail 360 px est une molette : seuls les voisins du chapitre courant sont à l'écran.
    for (const id of isMobile
      ? ['freelance', 'magnotes', 'studies']
      : ['studies']) {
      await openRail(page);
      await page.locator(`[data-rail="${id}"]`).click();
      await waitForScrollEnd(page);
    }
    const chain = page.locator('#aigen-execution-lab');
    await act(chain.locator('summary'));
    await prepare(chain.locator('.execution__submit'));
    if (mode !== 'fallback') {
      await expect.poll(async () => (await projection()).kind).toBe('aigen');
      // Le modèle peut répondre avant l'arrivée du GLB différé : attendre ses vrais objets.
      await expect
        .poll(
          async () =>
            (JSON.parse((await pose()) || '[]') as unknown[]).filter(Boolean)
              .length,
          { timeout: 30000 }
        )
        .toBe(4);
    }
    const idlePose = await pose();
    await shot('aigen-idle');
    await act(chain.locator('.execution__submit'));
    await act(chain.locator('.execution__submit'));
    await page.waitForTimeout(400);
    if (mode !== 'fallback') {
      await expect.poll(async () => (await projection()).tasks?.length).toBe(2);
      expect(await pose()).not.toBe(idlePose);
    }
    await shot('aigen-queue');
    await act(chain.locator('[data-task="J02"] [data-action="cancel"]'));
    await page.waitForTimeout(4200);
    await expect(chain.locator('[data-task="J01"]')).toHaveAttribute(
      'data-state',
      'succeeded'
    );
    await expect(chain.locator('[data-task="J02"]')).toHaveAttribute(
      'data-state',
      'cancelled'
    );
    await shot('aigen-success-cancel');
    await act(chain.locator('.execution__reset'));
    await prepare(chain.locator('#execution-fail-first'));
    await chain.locator('#execution-fail-first').check();
    await act(chain.locator('.execution__submit'));
    await page.waitForTimeout(4300);
    await expect(chain.locator('[data-task="J01"]')).toHaveAttribute(
      'data-state',
      'failed'
    );
    await shot('aigen-failed');
    await act(chain.locator('[data-task="J01"] [data-action="restart"]'));
    await page.waitForTimeout(4300);
    await expect(chain.locator('[data-task="J01"]')).toHaveAttribute(
      'data-state',
      'succeeded'
    );
    await act(chain.locator('summary'));
    if (mode !== 'fallback')
      await expect(canvas).toHaveAttribute('data-sculpture', '');
    await act(chain.locator('summary'));
    await expect(chain.locator('.execution__instrument')).toHaveAttribute(
      'data-count',
      '0'
    );
    await act(chain.locator('summary'));
    const guard = page.locator('#siteguardian-resilience-lab');
    const guardianStart = (Date.now() - started) / 1000;
    await act(guard.locator('summary'));
    const failure = guard.locator('button[data-probe="failure"]');
    const success = guard.locator('button[data-probe="success"]');
    await prepare(failure);
    if (mode !== 'fallback')
      await expect
        .poll(async () => (await projection()).kind)
        .toBe('siteguardian');
    const normalPose = await pose();
    await shot('guardian-operational');
    await act(failure);
    if (mode !== 'fallback') {
      await expect
        .poll(async () => (await projection()).diagnostic?.state)
        .toBe('suspected');
      expect(await pose()).not.toBe(normalPose);
    }
    await shot('guardian-anomaly');
    await act(failure);
    await act(failure);
    await expect(guard.locator('.resilience__instrument')).toHaveAttribute(
      'data-active',
      'I01'
    );
    await shot('guardian-incident');
    await act(success);
    await shot('guardian-recovering');
    await act(failure);
    await expect(guard.locator('[data-event="relapse"]')).toHaveCount(1);
    if (mode !== 'fallback') {
      await expect
        .poll(async () => (await projection()).diagnostic?.opened)
        .toBe(1);
      expect((await projection()).diagnostic?.active).toBe('I01');
    }
    await shot('guardian-relapse');
    await act(success);
    await act(success);
    await act(success);
    await expect(guard.locator('.resilience__instrument')).toHaveAttribute(
      'data-resolved',
      '1'
    );
    await shot('guardian-restored');
    if (mode !== 'fallback') {
      await page.locator('#controls-open').click();
      await page.locator('.controls__switch').first().click();
      await expect(canvas).toHaveAttribute('data-paused', '');
      if (isMobile)
        expect(
          await page
            .locator('#scroll-root')
            .evaluate((element) => getComputedStyle(element).clipPath)
        ).toBe('none');
      await page.keyboard.press('Escape');
      await act(failure);
      await page.locator('#controls-open').click();
      await page.locator('.controls__switch').first().click();
      await page.keyboard.press('Escape');
      await act(success);
    }
    await page.locator('#lang-toggle').click();
    await expect(guard.locator('.resilience__state')).toHaveText('Operational');
    await act(guard.locator('.resilience__reset'));
    await act(guard.locator('summary'));
    await act(guard.locator('summary'));
    await expect(guard.locator('.resilience__instrument')).toHaveAttribute(
      'data-opened',
      '0'
    );
    await openRail(page);
    await page.locator('[data-rail="contact"]').click();
    await waitForScrollEnd(page);
    if (mode !== 'fallback')
      await expect(canvas).toHaveAttribute('data-sculpture', '');
    await expect(
      page.locator('#contact').getByRole('heading').first()
    ).toBeInViewport();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth
      )
    ).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
    await info.attach('sequence-index', {
      body: JSON.stringify({
        unit: 'secondes depuis début du test, marge vidéo environ 1 seconde',
        aigen: [0, guardianStart],
        siteguardian: [guardianStart, (Date.now() - started) / 1000],
      }),
      contentType: 'application/json',
    });
  });
}
