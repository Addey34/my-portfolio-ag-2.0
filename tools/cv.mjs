/* global document */
// CV en PDF, une page par langue, depuis les données du site (src/content/resume.ts).
// À relancer quand le CV, un projet, une compétence ou une contribution change.
// Usage : node tools/cv.mjs
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const root = new URL('../', import.meta.url);
const font = (name) =>
  readFileSync(new URL(`src/assets/fonts/${name}`, root)).toString('base64');
const fonts = {
  inter: font('inter-latin.woff2'),
  grotesk: font('space-grotesk-latin.woff2'),
};

const vite = await createServer({
  root: fileURLToPath(root),
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, ws: false },
});
const browser = await chromium.launch();
try {
  const { cvHtml } = await vite.ssrLoadModule('/tools/cvHtml.ts');
  const { resumePath } = await vite.ssrLoadModule('/src/content/resume.ts');
  const page = await browser.newPage();
  for (const locale of ['fr', 'en']) {
    await page.setContent(cvHtml(locale, fonts));
    await page.evaluate(() => document.fonts.ready);
    const pdf = await page.pdf({
      preferCSSPageSize: true,
      printBackground: true,
      tagged: true,
    });
    const pages = pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length;
    if (pages !== 1)
      throw new Error(`CV ${locale} : ${pages} pages au lieu d’une`);
    // Empreinte du contenu, lue par resume.test.ts : un CV périmé fait échouer les tests.
    const mark = createHash('sha256').update(cvHtml(locale)).digest('hex');
    const file = new URL(`public${resumePath(locale)}`, root);
    mkdirSync(new URL('.', file), { recursive: true });
    writeFileSync(file, Buffer.concat([pdf, Buffer.from(`%cv ${mark}\n`)]));
    console.log(fileURLToPath(file), Math.round(pdf.length / 1024), 'Ko');
  }
} finally {
  await browser.close();
  await vite.close();
}
