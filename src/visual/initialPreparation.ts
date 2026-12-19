import type { Object3D } from 'three';

/** Le premier objet visible ne dépend pas des objets futurs ni des prototypes remplacés. */
export function initialPreparation<T extends Object3D>(
  objects: T[],
  excluded: ReadonlySet<Object3D>,
  required?: ReadonlySet<Object3D>
): { foreground: T[]; background: T[] } {
  const foreground: T[] = [],
    background: T[] = [];
  for (const object of objects) {
    let visible = true,
      ignored = false;
    for (let parent: Object3D | null = object; parent; parent = parent.parent) {
      if (excluded.has(parent)) ignored = true;
      if (!parent.visible) visible = false;
    }
    if (!ignored)
      (visible || required?.has(object) ? foreground : background).push(object);
  }
  return { foreground, background };
}
