import { expect, test } from '@playwright/test';
import { readBelowHud } from './scroll-settle';
import { PROJECTS } from '../src/content/projects';

const galaxy = PROJECTS.find((project) => project.id === 'galaxy')!;

test('aperçu Galaxy visible, accessible, traduit et lié au produit', async ({
  page,
}, testInfo) => {
  await page.goto('/#galaxy');
  const exhibit = page.locator('#galaxy .chapter__exhibit');
  await expect(page.locator('#boot-loader')).toHaveCount(0, { timeout: 60000 });
  // Au bord bas, la barre de sections recouvre l'aperçu : le lire plus haut.
  await readBelowHud(page, exhibit);
  await expect(exhibit).toBeVisible();
  await expect(exhibit).toHaveAttribute(
    'href',
    'https://galaxy.adrianguichard.dev/fr/?tour=cassini-saturn-titan'
  );
  const image = exhibit.locator('img');
  await expect(image).toHaveAttribute(
    'alt',
    'Saturne et ses anneaux dans Galaxy, avec la fiche de la planète.'
  );
  await expect
    .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
    .toBeGreaterThan(0);
  if (testInfo.project.name !== 'desktop-chromium') {
    const bounds = await exhibit.boundingBox();
    const rail = await page.locator('.rail').boundingBox();
    expect(bounds).not.toBeNull();
    expect(rail).not.toBeNull();
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(rail!.y);
  }
  await exhibit.evaluate((node) =>
    node.addEventListener('click', (event) => {
      event.preventDefault();
      node.setAttribute('data-tested-click', 'yes');
    })
  );
  await exhibit.focus();
  await expect(exhibit).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(exhibit).toHaveAttribute('data-tested-click', 'yes');

  // La preuve vérifiable s'ouvre au second niveau et rend le focus au bouton.
  const details = page.locator('#galaxy .case-open');
  await details.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#galaxy .ledger__row--evidence')).toBeVisible();
  await expect(page.locator('#galaxy .ledger__row--evidence')).toContainText(
    galaxy.proof.evidence.fr
  );
  await page.keyboard.press('Escape');
  await expect(page.locator('#galaxy .case-notes')).toBeHidden();
  await expect(details).toBeFocused();
  await page.locator('#lang-toggle').click();
  await expect(image).toHaveAttribute(
    'alt',
    'Saturn and its rings in Galaxy, next to the planet’s data sheet.'
  );
  await expect(exhibit.locator('.chapter__exhibit-badge')).toHaveText(
    'Preview'
  );
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  ).toBeLessThanOrEqual(1);
});
