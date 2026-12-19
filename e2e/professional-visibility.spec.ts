import { expect, test } from '@playwright/test';

for (const locale of ['fr', 'en']) {
  test(`les quatre offres restent lisibles en mouvement normal : ${locale}`, async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'Contrôle WebGL qualifié sur Chromium.');
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'no-preference' });

    for (const service of ['web', 'app', '3d', 'delivery']) {
      await page.goto(`${locale === 'en' ? '/en/' : '/'}#service-${service}`);
      await expect(page.locator('#boot-loader')).toBeHidden({ timeout: 60_000 });
      await expect(page.locator('#world-3d')).toBeVisible();
      const card = page.locator(`#service-${service}`);
      let positions: number[] = [];
      let stable = 0;
      // Trois relevés suffisent ; sous rendu logiciel parallèle, chacun peut prendre 2 s.
      await expect.poll(async () => {
        const samples = await card.evaluate((element) =>
          ['h3 a', 'p', '.offer-card__proof a'].map((selector) => {
            const node = element.querySelector(selector);
            if (!node) throw new Error(`Élément absent : ${selector}`);
            let opacity = 1;
            let shown = true;
            for (let parent: Element | null = node; parent; parent = parent.parentElement) {
              const style = getComputedStyle(parent);
              opacity *= Number(style.opacity);
              shown &&= style.display !== 'none' && style.visibility === 'visible' &&
                style.contentVisibility !== 'hidden';
            }
            const { x, y, width, height } = node.getBoundingClientRect();
            const hit = document.elementFromPoint(x + width / 2, y + Math.min(12, height / 2));
            return { y, visible: opacity >= 0.95 && shown && node.contains(hit) };
          })
        );
        stable = samples.every((sample, index) => Math.abs(sample.y - positions[index]) < 1)
          ? stable + 1
          : 0;
        positions = samples.map(({ y }) => y);
        return stable >= 2 && samples.every(({ visible }) => visible);
      }, { timeout: 15_000, intervals: [100, 150, 200] }).toBe(true);
    }
  });
}
