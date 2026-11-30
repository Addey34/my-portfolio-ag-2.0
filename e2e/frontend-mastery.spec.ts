import { expect, test, type Locator } from '@playwright/test';
import { openRail, waitForScrollEnd } from './scroll-settle';

test.use({ video: 'on' });
for (const fallback of [false, true]) {
  test(`folio : preuves transversales et correspondance${fallback ? ' sans WebGL, mouvement réduit' : ''}`, async ({
    page,
    isMobile,
  }, info) => {
    test.setTimeout(180000);
    page.setDefaultTimeout(25000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (fallback) {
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
    }
    await page.addInitScript(() => {
      const original = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () {
        if (this.href.startsWith('mailto:')) {
          document.documentElement.dataset.folioMail = this.href;
          return;
        }
        original.call(this);
      };
    });
    const act = async (node: Locator) => {
      await node.evaluate((element, reduced) => {
        const top = element.getBoundingClientRect().top - 140;
        if (reduced) window.scrollBy({ top, behavior: 'instant' });
        else
          window.dispatchEvent(
            new WheelEvent('wheel', {
              deltaY: top,
              bubbles: true,
              cancelable: true,
            })
          );
      }, fallback);
      await waitForScrollEnd(page);
      if (isMobile) await node.tap();
      else {
        await page.keyboard.press('Tab');
        await node.focus();
        await expect(node).toHaveCSS('outline-style', 'solid');
        await page.keyboard.press('Enter');
      }
    };
    const nav = async (id: string) => {
      if (isMobile && id === 'intro') {
        await page.locator('#palette-open').tap();
        await page.locator('.palette__input').fill('Approche');
        await page.locator('.palette__item').first().tap();
      } else {
        if (id !== 'top' && id !== 'contact') await openRail(page);
        await page
          .locator(
            id === 'top'
              ? '.wordmark'
              : id === 'contact'
                ? '.hud__btn--link'
                : `[data-rail="${id}"]`
          )
          .click();
      }
      await waitForScrollEnd(page);
      await expect(
        page.locator(`#${id}`).getByRole('heading').first()
      ).toBeInViewport();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth
        )
      ).toBeLessThanOrEqual(1);
    };
    await page.goto('/');
    await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 90000 });
    await nav('intro');
    await page.screenshot({ path: info.outputPath('approche.png') });
    await act(page.locator('.approach-route').nth(1));
    await waitForScrollEnd(page);
    await expect(page.locator('#stack h2')).toBeInViewport();
    const galaxy = page.locator('.stack-lens button', { hasText: 'Galaxy' });
    await act(galaxy);
    await expect(galaxy).toHaveAttribute('aria-pressed', 'true');
    await expect(
      page.locator('.stack-family[data-lens-match="true"]')
    ).toHaveCount(2);
    await expect(page.locator('.stack-lens__status')).toHaveText(
      '2 familles reliées à Galaxy.'
    );
    await expect(page.locator('.stack-family:visible')).toHaveCount(4);
    await page.screenshot({ path: info.outputPath('stack-galaxy.png') });
    await page.locator('#lang-toggle').click();
    await expect(page.locator('.stack-lens__status')).toHaveText(
      '2 families connected to Galaxy.'
    );
    await expect(page.locator('.stack-lens button').first()).toHaveText(
      'The whole system'
    );
    await act(page.locator('.stack-lens button').first());
    await expect(
      page.locator('.stack-family[data-lens-match="true"]')
    ).toHaveCount(4);
    await nav('freelance');
    const title = await page.locator('.offer-card h3').first().textContent();
    await act(page.locator('.offer-card__cta').first());
    await waitForScrollEnd(page);
    await expect(page.locator('[data-contact-service]')).toHaveText(
      title!.trim()
    );
    await expect(page.locator('.contact__disclosure')).toHaveJSProperty(
      'open',
      true
    );
    await expect(page.locator('[data-intent="mission"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await page.screenshot({ path: info.outputPath('contact-context.png') });
    await page.locator('#lang-toggle').click();
    await expect(page.locator('[data-contact-service]')).toHaveText(
      'Interfaces & sites web'
    );
    const primaryMail = await page
      .locator('[data-contact-primary]')
      .getAttribute('href');
    expect(new URL(primaryMail!).searchParams.get('subject')).toContain(
      'Interfaces & sites web'
    );
    await act(page.locator('#contact-name'));
    await page.locator('#contact-name').fill('Folio synthétique');
    await page.locator('#contact-email').fill('folio@example.invalid');
    await page
      .locator('#contact-message')
      .fill('Qualification locale sans envoi.');
    await act(page.locator('#contact-form button[type="submit"]'));
    const mail = await page.locator('html').getAttribute('data-folio-mail');
    expect(new URL(mail!).searchParams.get('subject')).toContain(
      'Interfaces & sites web'
    );
    await act(page.locator('[data-clear-service]'));
    await expect(page.locator('.contact__context')).toBeHidden();
    await expect(page.locator('[data-contact-primary]')).toBeFocused();
    await act(page.locator('.contact__form-toggle'));
    await nav('top');
    await nav('contact');
    await expect(page.locator('.contact__context')).toBeHidden();
    await expect(page.locator('canvas')).toHaveCount(1);
    if (isMobile) {
      await page.setViewportSize({ width: 360, height: 640 });
      await nav('intro');
      const box = await page.locator('#intro h2').boundingBox();
      expect(box!.y).toBeGreaterThan(70);
      await page.screenshot({ path: info.outputPath('approche-360.png') });
      await nav('contact');
      await page.screenshot({ path: info.outputPath('contact-360.png') });
    }
    expect(errors).toEqual([]);
  });
}
