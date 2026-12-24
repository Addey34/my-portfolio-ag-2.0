import '@/core/firstGesture';
import { readSettings } from '@/core/settings';
import { firstPaint, nextFrame, nextTask } from '@/core/turns';

/**
 * Premier script de la page, réduit à quelques lignes pour arriver avec les
 * styles : l'écran d'attente est là dès la première image. L'application, déjà
 * téléchargée, s'exécute ensuite pendant que la 3D arrive. Si ce script ou la
 * suite manque, le récit HTML se lit tel quel.
 */
const page = document.documentElement;

/** Au-delà, la page se lit sans attendre la suite (ms). */
const PATIENCE_MS = 12_000;

const parsed = new Promise<void>((resolve) => {
  if (document.readyState !== 'loading') resolve();
  else
    document.addEventListener('DOMContentLoaded', () => resolve(), {
      once: true,
    });
});

// L'application arrive : la page prend déjà la mise en page qu'elle lui donnera.
// L'accueil passe par l'écran d'attente ; un chapitre se lit tout de suite.
page.dataset.opening = ['', '#top'].includes(location.hash)
  ? 'home'
  : 'chapter';
/** L'écran d'attente revient à l'application ; sans elle, la page se lit en entier. */
const settle = () => delete page.dataset.opening;
setTimeout(settle, PATIENCE_MS);

/** Demande les fichiers de la 3D, nommés par le build (tools/startingScripts.ts). */
function fetchScene(): void {
  const { scene } =
    document.querySelector<HTMLElement>('script[data-scene]')?.dataset ?? {};
  for (const href of scene?.split(' ') ?? [])
    document.head.append(
      Object.assign(document.createElement('link'), {
        rel: 'modulepreload',
        crossOrigin: '',
        fetchPriority: 'low',
        href,
      })
    );
}

// Décor coupé par le visiteur : rien de la 3D ne se télécharge.
if (readSettings().bg) void firstPaint().then(fetchScene);

void Promise.all([nextFrame(), parsed])
  .then(() => import('@/app'))
  .then(async (app) => {
    await nextTask();
    app.start();
  })
  .catch((error: unknown) =>
    console.error('Échec du chargement du portfolio :', error)
  )
  .finally(settle);
