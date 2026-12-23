/* global window, document, Event */
// Images générées depuis le site lui-même : aperçu de lien (1200×630) et icônes.
// À relancer quand le héros ou favicon.svg change, serveur de développement ouvert.
// Usage : node tools/share-images.mjs [http://localhost:5173]
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:5173';
const publicFile = (name) =>
  fileURLToPath(new URL(`../public/${name}`, import.meta.url));

/** Héros seul, en grands caractères : l'aperçu se lit surtout en vignette. */
const POSTER = `
  header, .rail, .ag-lens, .scroll-progress, .skip-link,
  .hero__ctas, .hero__domains, .hero__status { display: none !important; }
  .section--hero { padding-inline: 72px 0 !important; }
  .hero__inner { margin: 0 !important; }
  .hero__title { font-size: 116px !important; }
  .hero__tag { font-size: 14px !important; }
  .hero__lead { max-width: 590px !important; font-size: 23px !important; }
`;

const browser = await chromium.launch({
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'],
});
try {
  const hero = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    reducedMotion: 'reduce',
  });
  await hero.goto(new URL('/?trace', base).href);
  await hero.locator('#boot-loader').waitFor({ state: 'detached' });
  await hero.addStyleTag({ content: POSTER });
  await hero.evaluate(() => {
    window.dispatchEvent(new Event('resize'));
    return document.fonts.ready;
  });
  await hero.waitForTimeout(1500);
  await hero.screenshot({
    path: publicFile('og-image.jpg'),
    type: 'jpeg',
    quality: 88,
  });

  const svg = readFileSync(publicFile('favicon.svg')).toString('base64');
  const icon = async (size) => {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
    });
    await page.setContent(
      `<body style="margin:0;background:#03050a"><img style="display:block;width:100%" src="data:image/svg+xml;base64,${svg}">`
    );
    const image = await page.screenshot();
    await page.close();
    return image;
  };
  writeFileSync(publicFile('apple-touch-icon.png'), await icon(180));

  // Conteneur ICO d'une seule image : en-tête, entrée de répertoire, puis le PNG.
  const png = await icon(48);
  const head = Buffer.alloc(22);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  head.writeUInt8(48, 6);
  head.writeUInt8(48, 7);
  head.writeUInt16LE(1, 10);
  head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(head.length, 18);
  writeFileSync(publicFile('favicon.ico'), Buffer.concat([head, png]));
} finally {
  await browser.close();
}
