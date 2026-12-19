import type { VisualDirector } from './VisualDirector';
import type { SculptureProjection } from './sculptureProjection';
import { activeSculpture } from './sculptureProjection';

/** La racine relie les disclosures au directeur ; la visibilité vient d'IntersectionObserver. */
export function bindLivingSculptures(director: VisualDirector): () => void {
  const entries = [
    ['galaxy', 'galaxy-observatory'],
    ['ludora', 'ludora-sync-lab'],
    ['magnotes', 'magnotes-knowledge-lab'],
    ['studies', 'aigen-execution-lab'],
    ['studies', 'siteguardian-resilience-lab'],
  ] as const;
  const projections = new Map<string, SculptureProjection>();
  const visible = new Set<Element>();
  let active: SculptureProjection | undefined;
  let preferred = '';
  const refresh = () => {
    const scene = director.getState().scene;
    const eligible = entries.filter(
      ([id, key]) =>
        id === scene &&
        visible.has(document.getElementById(key)!) &&
        (document.getElementById(key) as HTMLDetailsElement).open
    );
    const entry = eligible.find(([, id]) => id === preferred) ?? eligible[0];
    active = activeSculpture(
      scene,
      entry ? projections.get(entry[1]) : undefined,
      Boolean(entry),
      Boolean(entry)
    );
    director.setSculpture(active);
    if (active)
      document.body.dataset.living =
        active.scene === 'studies' ? active.kind : active.scene;
    else delete document.body.dataset.living;
  };
  const prefer = (event: Event) => {
    if (
      event.currentTarget instanceof HTMLDetailsElement &&
      event.currentTarget.open
    )
      preferred = event.currentTarget.id;
    refresh();
  };
  const receive = (event: Event) => {
    const projection = (event as CustomEvent<SculptureProjection>).detail;
    const entry = entries.find(
      ([scene, id]) =>
        scene === projection.scene &&
        event.target instanceof Element &&
        document.getElementById(id)?.contains(event.target)
    );
    // Seul le panneau attendu peut publier son état ; un panneau fermé ne s'active jamais.
    if (
      !entry ||
      !(event.target instanceof Element) ||
      !document.getElementById(entry[1])?.contains(event.target)
    )
      return;
    projections.set(entry[1], projection);
    refresh();
  };
  const observer = new IntersectionObserver(
    (changes) => {
      for (const change of changes) {
        if (change.isIntersecting) visible.add(change.target);
        else visible.delete(change.target);
      }
      refresh();
    },
    { rootMargin: '-65px 0px -80px 0px' }
  );
  for (const [, id] of entries) {
    const details = document.getElementById(id)!;
    observer.observe(details);
    details.addEventListener('toggle', prefer);
    details.addEventListener('focusin', prefer);
  }
  document.addEventListener('sculpture-projection', receive);
  const stopScene = director.onSceneChange(refresh);
  return () => {
    observer.disconnect();
    stopScene();
    document.removeEventListener('sculpture-projection', receive);
    for (const [, id] of entries) {
      document.getElementById(id)?.removeEventListener('toggle', prefer);
      document.getElementById(id)?.removeEventListener('focusin', prefer);
    }
    director.setSculpture(undefined);
    delete document.body.dataset.living;
  };
}
