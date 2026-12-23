import type { Page } from '@playwright/test';
import type {} from '../src/visual/StoryWorld3D';

/** État du récit 3D, exposé en développement et sur un build avec `?trace`. */
export const journey = (page: Page) =>
  page.evaluate(() => window.__journey?.state() ?? null);

/** Avancement du dernier passage : 0 avant la lettre, 1 quand elle est atteinte. */
export async function letterProgress(page: Page): Promise<number | null> {
  const story = await journey(page);
  if (!story) return null;
  return story.to === 'contact' ? story.progress : 0;
}

/** Lettre posée : préparée, passage achevé et sculpture entière à l'écran. */
export async function letterFormed(page: Page): Promise<boolean> {
  const story = await journey(page);
  return (
    story?.to === 'contact' &&
    story.ready.includes('contact') &&
    story.progress === 1 &&
    story.shown === 'contact' &&
    story.phase === 1
  );
}
