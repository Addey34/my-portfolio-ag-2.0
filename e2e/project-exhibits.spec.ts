import { expect, test } from '@playwright/test';
import { CONTRIBUTIONS } from '../src/content/contributions';
import { PROJECTS } from '../src/content/projects';
import { inLocale, LOCALES } from '../src/i18n/dictionary';

const evidence = (id: string) =>
  PROJECTS.find((project) => project.id === id)!.proof.evidence;

const cases = [
  {
    id: 'ludora',
    href: 'https://ludora.adrianguichard.dev/fr/',
    fr: 'Catalogue de jeux de Ludora.',
    en: 'Ludora game catalogue.',
  },
  {
    id: 'magnotes',
    href: 'https://magnotes.adrianguichard.dev/app/?demo=1&lang=fr',
    fr: 'Tableau de notes dans la vue canvas de MagNotes.',
    en: 'A notes board in the MagNotes canvas view.',
  },
];

test('aperçus Ludora et MagNotes : démos, clavier, toucher et langues', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  for (const item of cases) {
    const exhibit = page.locator(`#${item.id} .chapter__exhibit`);
    await expect(exhibit).toHaveAttribute('href', item.href);
    const image = exhibit.locator('img');
    await expect(image).toHaveAttribute('alt', item.fr);
    await exhibit.scrollIntoViewIfNeeded();
    await expect(exhibit).toBeVisible();
    // La preuve vérifiable reste au second niveau, dans « Voir les détails ».
    await expect(
      page.locator(`#${item.id} .ledger__row--evidence`)
    ).toContainText(evidence(item.id).fr);
    await expect
      .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
      .toBeGreaterThan(0);
    await exhibit.evaluate((node) =>
      node.addEventListener('click', (event) => {
        event.preventDefault();
        node.setAttribute(
          'data-activated',
          String(Number(node.getAttribute('data-activated') || 0) + 1)
        );
      })
    );
    await exhibit.focus();
    await page.keyboard.press('Enter');
    await expect(exhibit).toHaveAttribute('data-activated', '1');
    if (testInfo.project.name === 'desktop-chromium') await exhibit.click();
    else await exhibit.tap();
    await expect(exhibit).toHaveAttribute('data-activated', '2');
  }
  await page.locator('#lang-toggle').click();
  for (const item of cases) {
    await expect(
      page.locator(`#${item.id} .chapter__exhibit img`)
    ).toHaveAttribute('alt', item.en);
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  ).toBeLessThanOrEqual(1);
});

test('fiches projet : aperçu, démo, date et chiffres suivent la langue', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60_000 });
  for (const locale of LOCALES) {
    if (locale === 'en') await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    for (const { id, links, preview, start, figures } of PROJECTS) {
      const chapter = page.locator(`#${id}`);
      const demo = inLocale(links.find((l) => l.kind === 'demo')!.href, locale);
      const exhibit = chapter.locator('.chapter__exhibit');
      await expect(exhibit).toHaveAttribute('href', demo);
      await expect(
        chapter.locator('.chapter__links a').first()
      ).toHaveAttribute('href', demo);
      const image = exhibit.locator('img');
      await expect(image).toHaveAttribute('src', preview.src[locale]);
      await image.scrollIntoViewIfNeeded();
      await expect
        .poll(() =>
          image.evaluate(
            (node: HTMLImageElement) => node.complete && node.naturalWidth
          )
        )
        .toBeGreaterThan(0);
      await expect(chapter.locator('.chapter__start')).toHaveText(
        start.text[locale]
      );
      await expect(chapter.locator('.figures li')).toHaveText(
        figures.map(
          ({ value, label }) => `${inLocale(value, locale)} ${label[locale]}`
        )
      );
    }
  }
});

test('contributions open source : issue, liens publics et langues', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#opensource');
  await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60_000 });
  const section = page.locator('#opensource');
  const findings = section.getByRole('listitem');
  await expect(findings).toHaveCount(CONTRIBUTIONS.length);
  for (const locale of ['fr', 'en'] as const) {
    if (locale === 'en') await page.locator('#lang-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    for (const [index, entry] of CONTRIBUTIONS.entries()) {
      const finding = findings.nth(index);
      await expect(
        finding.getByRole('heading', { name: entry.title[locale] })
      ).toBeVisible();
      await expect(finding.locator('.finding__source')).toContainText(
        entry.status[locale]
      );
      await expect(finding.locator('.finding__text')).toHaveText(
        entry.text[locale]
      );
      const links = finding.getByRole('link');
      await expect(links).toHaveCount(entry.links.length);
      for (const [rank, { label, href }] of entry.links.entries()) {
        const link = links.nth(rank);
        await expect(link).toContainText(label[locale]);
        await expect(link).toHaveAttribute('href', href);
        await expect(link).toHaveAttribute('target', '_blank');
        await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
      }
    }
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth
      )
    ).toBeLessThanOrEqual(1);
  }
  const first = findings.first().getByRole('link').first();
  // Une touche avant le focus : le contour ne s'affiche qu'au clavier.
  await page.keyboard.press('Tab');
  await first.focus();
  await expect(first).toBeFocused();
  expect(
    await first.evaluate((link) => getComputedStyle(link).outlineStyle)
  ).not.toBe('none');
});
