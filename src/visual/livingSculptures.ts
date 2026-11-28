import type { VisualDirector } from './VisualDirector';
import type { SculptureProjection } from './sculptureProjection';
import { activeSculpture } from './sculptureProjection';
import { getLocale, onLocaleChange } from '@/i18n';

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
  const caption = document.createElement('p');
  caption.className = 'living-caption';
  caption.setAttribute('aria-hidden', 'true');
  document.body.append(caption);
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
    caption.textContent = active
      ? getLocale() === 'fr'
        ? 'Sculpture liée à votre instrument · interprétation'
        : 'Sculpture linked to your instrument · interpretation'
      : '';
    if (active?.scene === 'studies') {
      const fr = getLocale() === 'fr';
      if (active.kind === 'aigen') {
        const current = active;
        const task = current.tasks.find((item) => item.id === current.active);
        caption.textContent = `04 · AIGen · ${task ? `${task.id} / ${task.progress} %` : fr ? 'Chaîne au repos' : 'Chain idle'} · ${fr ? 'interprétation' : 'interpretation'}`;
      } else {
        const data = active.diagnostic;
        const labels = fr
          ? {
              operational: 'Veille',
              suspected: 'Anomalie',
              incident: 'Incident',
              recovering: 'Rétablissement',
            }
          : {
              operational: 'Watch',
              suspected: 'Anomaly',
              incident: 'Incident',
              recovering: 'Recovery',
            };
        caption.textContent = `05 · SiteGuardian · ${labels[data.state]} ${data.active ?? ''} · ${fr ? 'interprétation' : 'interpretation'}`;
      }
    }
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
  const stopLocale = onLocaleChange(refresh);
  return () => {
    observer.disconnect();
    stopScene();
    stopLocale();
    document.removeEventListener('sculpture-projection', receive);
    for (const [, id] of entries) {
      document.getElementById(id)?.removeEventListener('toggle', prefer);
      document.getElementById(id)?.removeEventListener('focusin', prefer);
    }
    director.setSculpture(undefined);
    delete document.body.dataset.living;
    caption.remove();
  };
}
