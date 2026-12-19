import { captureContact } from './entry-module';
import { expect, test, type Locator } from '@playwright/test';
import { openRail, waitForScrollEnd } from './scroll-settle';
import { DICTIONARIES } from '../src/i18n/dictionary';

const webOffer = DICTIONARIES.fr['freelance.card.product.title'];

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
    const messages = await captureContact(page);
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
        // Focus visible sur la commande ou sur son icône (bouton de repli ouvert).
        await expect
          .poll(() =>
            node.evaluate((element) =>
              [element, ...element.querySelectorAll('*')].some(
                (part) => getComputedStyle(part).outlineStyle === 'solid'
              )
            )
          )
          .toBe(true);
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
    // Le filtre par produit a quitté la page (les cartes ne pilotent plus la
    // fabrication) : les quatre familles restent lisibles, en FR puis en EN.
    await expect(page.locator('.stack-family:visible')).toHaveCount(4);
    await page.screenshot({ path: info.outputPath('stack.png') });
    await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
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
    await expect(page.locator('[data-contact-service]')).toHaveText(webOffer);
    const primaryMail = await page
      .locator('[data-contact-email]')
      .getAttribute('href');
    expect(new URL(primaryMail!).searchParams.get('subject')).toContain(
      webOffer
    );
    await act(page.locator('#contact-name'));
    await page.locator('#contact-name').fill('Folio synthétique');
    await page.locator('#contact-email').fill('folio@example.invalid');
    await page
      .locator('#contact-message')
      .fill('Qualification locale sans envoi.');
    await act(page.locator('#contact-form button[type="submit"]'));
    await expect
      .poll(() => messages[0])
      .toMatchObject({
        subject: expect.stringContaining(webOffer),
      });
    await act(page.locator('[data-clear-service]'));
    await expect(page.locator('.contact__context')).toBeHidden();
    await expect(page.locator('[data-intent="mission"]')).toBeFocused();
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
