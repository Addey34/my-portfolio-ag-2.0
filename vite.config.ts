import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { readFile } from 'node:fs/promises';
import { defineConfig } from 'vite';
import { contactHandler } from './functions/contact.js';
import { localizedHtml } from './tools/localizedHtml';
import { localizedSitemap, securityTxt } from './tools/siteFiles';
import { startingScripts } from './tools/startingScripts';
import { localeFromPath } from './src/i18n/seo';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** Date du dernier commit : identique à chaque build d'une même version. */
function releaseDate(): string {
  const today = new Date().toISOString().slice(0, 10);
  try {
    const args = ['log', '-1', '--format=%cs'];
    const options = { cwd: __dirname, encoding: 'utf8' } as const;
    return execFileSync('git', args, options).trim() || today;
  } catch {
    // Archive sans historique Git.
    return today;
  }
}

export default defineConfig({
  plugins: [
    {
      name: 'contact',
      configureServer(server) {
        server.middlewares.use('/api/contact', contactHandler({ local: true }));
      },
      configurePreviewServer(server) {
        server.middlewares.use('/api/contact', contactHandler({ local: true }));
      },
    },
    {
      name: 'html-bilingue',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          const path = new URL(req.url ?? '/', 'http://localhost').pathname;
          if (
            !['/', '/index.html', '/en', '/en/', '/en/index.html'].includes(
              path
            )
          ) {
            if (path === '/sitemap.xml') {
              res.setHeader('Content-Type', 'application/xml');
              res.end(localizedSitemap(releaseDate()));
              return;
            }
            next();
            return;
          }
          try {
            const template = await readFile(
              resolve(__dirname, 'index.html'),
              'utf8'
            );
            const html = await server.transformIndexHtml(
              path,
              template,
              req.url
            );
            res.setHeader('Content-Type', 'text/html; charset=utf-8');
            res.end(html);
          } catch (error) {
            next(error);
          }
        });
      },
      transformIndexHtml: {
        order: 'post',
        handler(html, { path, server, bundle }) {
          // La page 404 est bilingue : elle ne passe pas par les traductions.
          if (path === '/404.html') return html;
          if (server) return localizedHtml(html, localeFromPath(path));
          // Le build conserve le gabarit compilé ; generateBundle crée les variantes.
          return startingScripts(html, bundle);
        },
      },
      generateBundle: {
        order: 'post',
        handler(_options, bundle) {
          const entry = bundle['index.html'];
          if (
            !entry ||
            entry.type !== 'asset' ||
            typeof entry.source !== 'string'
          ) {
            this.error('Entrée HTML compilée absente');
          }
          const release = releaseDate();
          const template = entry.source;
          entry.source = localizedHtml(template, 'fr');
          this.emitFile({
            type: 'asset',
            fileName: 'en/index.html',
            source: localizedHtml(template, 'en'),
          });
          this.emitFile({
            type: 'asset',
            fileName: 'sitemap.xml',
            source: localizedSitemap(release),
          });
          this.emitFile({
            type: 'asset',
            fileName: '.well-known/security.txt',
            source: securityTxt(release),
          });
        },
      },
    },
  ],
  base: '/',
  publicDir: 'public',
  resolve: { alias: { '@': resolve(__dirname, 'src') } },
  server: {
    watch: {
      ignored: [
        '**/.lighthouseci/**',
        '**/docs/private/**',
        '**/test-results/**',
        '**/playwright-report/**',
      ],
    },
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // Une police intégrée au CSS serait bloquée par la politique de sécurité.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') ? false : undefined),
    rollupOptions: {
      input: ['index.html', '404.html'],
      output: {
        // Bibliothèques communes aux deux documents, mises en cache indépendamment.
        manualChunks: { gsap: ['gsap'], lenis: ['lenis'], three: ['three'] },
      },
    },
  },
});
