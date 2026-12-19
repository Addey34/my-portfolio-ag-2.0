// Publie dist/ et la fonction /api/contact sur Cloudflare Pages (projet portfolio).
// Wrangler est lancé depuis cloudflare/ : il y trouve functions/api/contact.js, et
// non le dossier functions/ de Firebase à la racine, qu'il compilerait par erreur.
// Usage : pnpm build && node tools/deploy-pages.mjs [--preview]
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

const account = '4ba5628462722ad3cf78ec3ecba74d51';
const preview = process.argv.includes('--preview');

if (!existsSync('dist/index.html') || !existsSync('dist/en/index.html')) {
  console.error('dist/ incomplet : lancer pnpm build avant la publication.');
  process.exit(1);
}
const git = (args) =>
  spawnSync('git', args, { encoding: 'utf8' }).stdout.trim();
const commit = git(['rev-parse', 'HEAD']);
const dirty = git(['status', '--porcelain', '--untracked-files=no']) !== '';
if (dirty && !preview) {
  console.error(
    'Modifications suivies non commitées : la production doit correspondre à un commit.'
  );
  process.exit(1);
}

const run = spawnSync(
  'npx',
  [
    '--yes',
    'wrangler@4',
    'pages',
    'deploy',
    '../dist',
    '--project-name',
    'portfolio',
    '--branch',
    preview ? 'preview' : 'main',
    '--commit-hash',
    commit,
    '--commit-dirty=' + dirty,
  ],
  {
    cwd: 'cloudflare',
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      CLOUDFLARE_ACCOUNT_ID: account,
      WRANGLER_HIDE_BANNER: 'true',
    },
  }
);
process.exit(run.status ?? 1);
