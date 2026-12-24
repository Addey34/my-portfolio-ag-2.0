import { expect, test } from '@playwright/test';
import { PROJECTS } from '../src/content/projects';
import { readBelowHud } from './scroll-settle';

const tagline = PROJECTS.find((project) => project.id === 'magnotes')!.tagline;

test('MagNotes : structure commune et liens dégagés en FR/EN', async ({
  page,
}) => {
  // Quatre liens amenés tour à tour dans la bande de lecture, en FR puis en EN.
  test.setTimeout(90_000);
  await page.goto('/#magnotes');
  await expect(page.locator('#magnotes .chapter__tagline')).toHaveText(
    tagline.fr
  );
  await page.waitForFunction(() => !document.getElementById('boot-loader'));
  for (const language of ['fr', 'en']) {
    for (const href of [
      `https://magnotes.adrianguichard.dev/app/?demo=1&lang=${language}`,
      'https://github.com/Addey34/magnotes-frontend',
    ]) {
      const link = page.locator(`#magnotes .chapter__links a[href="${href}"]`);
      await readBelowHud(page, link);
      await expect
        .poll(() =>
          link.evaluate((el) => {
            const r = el.getBoundingClientRect();
            return el.contains(
              document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
            );
          })
        )
        .toBe(true);
      await link.focus();
      await expect(link).toBeFocused();
      await link.evaluate((el) =>
        el.addEventListener('click', (event) => {
          event.preventDefault();
          el.setAttribute('data-tested', 'yes');
        })
      );
      await link.click();
      await expect(link).toHaveAttribute('data-tested', 'yes');
    }
    if (language === 'fr') await page.locator('#lang-toggle').click();
  }
  await expect(page.locator('#magnotes .chapter__tagline')).toHaveText(
    tagline.en
  );
});
