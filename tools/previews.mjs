/* global document, Image, localStorage */
// Aperçus des projets : captures des produits en ligne, dans chaque langue, en WebP.
// À relancer quand un produit change d'allure. Regarder les six images avant de les publier.
// Usage : node tools/previews.mjs [galaxy|ludora|magnotes]
import { Buffer } from 'node:buffer';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { chromium } from '@playwright/test';

const size = { width: 1280, height: 800 };
const products = {
  // Mai 2017 : les anneaux de Saturne étaient ouverts au plus large.
  galaxy: {
    urls: {
      fr: 'https://galaxy.adrianguichard.dev/fr/?mode=explo&body=saturn&date=2017-05-25T00:00:00Z',
      en: 'https://galaxy.adrianguichard.dev/en/?mode=explo&body=saturn&date=2017-05-25T00:00:00Z',
    },
    // Témoins de première visite : sans eux, un tutoriel couvre la scène.
    seen: ['ssv-guided-tour-v1', 'ssv-explo-tour-nudge-v1'],
    async frame(page) {
      await page.locator('#loader').waitFor({ state: 'hidden' });
      await page.waitForTimeout(6000);
      await page.mouse.move(size.width / 2, size.height / 2);
      for (let notch = 0; notch < 6; notch++) {
        await page.mouse.wheel(0, -120);
        await page.waitForTimeout(140);
      }
    },
  },
  ludora: {
    urls: {
      fr: 'https://ludora.adrianguichard.dev/fr/',
      en: 'https://ludora.adrianguichard.dev/',
    },
  },
  magnotes: {
    urls: {
      fr: 'https://magnotes.adrianguichard.dev/app/?demo=1&lang=fr',
      en: 'https://magnotes.adrianguichard.dev/app/?demo=1&lang=en',
    },
  },
};

const chosen = process.argv[2] ? [process.argv[2]] : Object.keys(products);
const folder = new URL('../public/previews/', import.meta.url);
mkdirSync(folder, { recursive: true });

const browser = await chromium.launch({
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
/** Le navigateur encode lui-même : aucune bibliothèque d'image à installer. */
const converter = await browser.newPage();
const toWebp = (png) =>
  converter.evaluate(async (source) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + source;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas.toDataURL('image/webp', 0.84).split(',')[1];
  }, png.toString('base64'));

try {
  await Promise.all(
    chosen.flatMap((id) =>
      Object.entries(products[id].urls).map(async ([locale, url]) => {
        const context = await browser.newContext({
          viewport: size,
          locale: locale === 'fr' ? 'fr-FR' : 'en-GB',
        });
        await context.addInitScript((keys) => {
          for (const key of keys) localStorage.setItem(key, '1');
        }, products[id].seen ?? []);
        const page = await context.newPage();
        await page.goto(url, { waitUntil: 'load' });
        await products[id].frame?.(page);
        await page.waitForTimeout(6000);
        const webp = await toWebp(await page.screenshot());
        const file = new URL(`${id}-${locale}.webp`, folder);
        writeFileSync(file, Buffer.from(webp, 'base64'));
        console.log(
          fileURLToPath(file),
          Math.round(webp.length * 0.00075),
          'Ko'
        );
        await context.close();
      })
    )
  );
} finally {
  await browser.close();
}
