import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { PROJECTS } from '@/content/projects';
import { t, onLocaleChange, replaceStoryHash } from '@/i18n';
import type { SmoothScroll } from '@/core/SmoothScroll';
import type { VisualDirector } from '@/visual/VisualDirector';
import type { VisualScene } from '@/visual/types';

/**
 * Navigation persistante par chapitres.
 *
 * Un index numéroté expose les chapitres sur desktop. Sur mobile, le repère
 * courant ouvre le même index dans un popover natif ; le glissement horizontal
 * reste facultatif. La position active suit le récit réellement parcouru.
 */
interface RailItem {
  id: string;
  label: () => string;
}

type RailAxis = 'x' | 'y';

const SCENE_TO_RAIL: Record<VisualScene, string> = {
  identity: 'top',
  stack: 'stack',
  solutions: 'freelance',
  selection: 'projects-intro',
  galaxy: 'galaxy',
  ludora: 'ludora',
  magnotes: 'magnotes',
  studies: 'studies',
  contact: 'contact',
};

interface RailDrag {
  pointerId: number;
  axis: RailAxis;
  startY: number;
  lastY: number;
  previewIndex: number;
  moved: boolean;
  accumulatedY: number;
  crossStart: number;
}

export class SectionRail {
  private map!: HTMLElement;
  private toggle!: HTMLButtonElement;
  private act!: HTMLElement;
  private chapter!: HTMLElement;
  private count!: HTMLElement;
  private expanded = false;
  private readonly nativePopover =
    typeof HTMLElement.prototype.showPopover === 'function' &&
    typeof HTMLElement.prototype.hidePopover === 'function' &&
    'popoverTargetElement' in HTMLButtonElement.prototype &&
    CSS.supports('selector(:popover-open)');
  private readonly onMapToggle = () => {
    if (this.nativePopover) this.setExpanded(this.map.matches(':popover-open'));
  };
  private setExpanded(open: boolean): void {
    this.expanded = open;
    this.nav.classList.toggle('is-map-open', this.expanded);
    this.toggle.setAttribute('aria-expanded', String(this.expanded));
    this.renderFocus(this.activeId);
    if (this.expanded) {
      const link = this.links.get(this.activeId);
      // Le toggle natif est différé : ne pas reprendre un focus déjà choisi.
      if (!this.map.contains(document.activeElement))
        link?.focus({ preventScroll: true });
      if (link)
        this.map.scrollTop = Math.max(
          0,
          link.offsetTop - this.map.clientHeight * 0.4
        );
    }
  }
  private readonly onOutsidePointer = (event: PointerEvent) => {
    if (
      !this.nativePopover &&
      this.expanded &&
      event.target instanceof Node &&
      !this.nav.contains(event.target)
    )
      this.closeMap();
  };
  private readonly onFocusIn = (event: FocusEvent) => {
    if (
      this.expanded &&
      event.target instanceof Node &&
      !this.nav.contains(event.target)
    )
      this.closeMap();
  };
  private readonly onMapKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    this.closeMap();
    this.toggle.focus({ preventScroll: true });
  };
  private readonly nav: HTMLElement;
  private readonly links = new Map<string, HTMLAnchorElement>();
  private readonly unsubscribeScene: () => void;
  private readonly introTrigger: ScrollTrigger;
  private readonly unsubscribeLocale: () => void;
  private scene: VisualScene = 'identity';
  private introVisible = false;
  private readonly items: RailItem[];
  private activeId = 'top';
  private drag: RailDrag | null = null;
  private suppressClick = false;
  private readonly horizontalQuery = window.matchMedia('(max-width: 860px)');
  private readonly onPointerMove = (event: PointerEvent) => {
    this.updateProximity(event);
    this.updateDrag(event);
  };
  private readonly onPointerDown = (event: PointerEvent) =>
    this.startDrag(event);
  private readonly onPointerUp = (event: PointerEvent) =>
    this.finishDrag(event, true);
  private readonly onPointerCancel = (event: PointerEvent) =>
    this.finishDrag(event, false);
  private readonly onPointerLeave = () => {
    if (!this.drag) this.clearProximity();
  };
  private readonly onLayoutChange = () => {
    if (this.drag) {
      if (this.nav.hasPointerCapture(this.drag.pointerId))
        this.nav.releasePointerCapture(this.drag.pointerId);
      this.drag = null;
      this.nav.classList.remove('is-pressed', 'is-dragging');
      this.nav.style.removeProperty('--rail-drag-shift');
    }
    this.closeMap();
    if (this.horizontalQuery.matches && this.nativePopover)
      this.map.setAttribute('popover', 'auto');
    else this.map.removeAttribute('popover');
    this.renderFocus(this.activeId);
  };

  constructor(
    private readonly scroll: SmoothScroll,
    visual: VisualDirector
  ) {
    this.items = [
      { id: 'top', label: () => t('nav.hero') },
      { id: 'intro', label: () => t('nav.intro') },
      { id: 'stack', label: () => t('rail.stack') },
      { id: 'freelance', label: () => t('nav.freelance') },
      { id: 'projects-intro', label: () => t('nav.projects') },
      ...PROJECTS.map((p) => ({ id: p.id, label: () => p.name })),
      // Libellé court : le nom complet de la section tronquait le rail.
      { id: 'studies', label: () => t('rail.studies') },
      { id: 'contact', label: () => t('nav.contact') },
    ];
    this.nav = this.build();
    document.body.appendChild(this.nav);
    this.onLayoutChange();
    this.map.addEventListener('toggle', this.onMapToggle);
    this.map.addEventListener('keydown', this.onMapKey);
    document.addEventListener('focusin', this.onFocusIn);
    if (!this.nativePopover)
      document.addEventListener('pointerdown', this.onOutsidePointer);
    // Le directeur partage les mêmes seuils de section avec le rail.
    this.unsubscribeScene = visual.onSceneChange((scene) => {
      this.scene = scene;
      this.syncActive();
    });
    // L'introduction partage la scène du héros : son étape suit sa propre position.
    this.introTrigger = ScrollTrigger.create({
      trigger: '#intro',
      start: 'top 62%',
      end: 'bottom 38%',
      onToggle: (self) => {
        this.introVisible = self.isActive;
        this.syncActive();
      },
    });
    this.nav.addEventListener('pointermove', this.onPointerMove, {
      passive: false,
    });
    this.nav.addEventListener('pointerdown', this.onPointerDown);
    this.nav.addEventListener('pointerup', this.onPointerUp);
    this.nav.addEventListener('pointercancel', this.onPointerCancel);
    this.nav.addEventListener('pointerleave', this.onPointerLeave, {
      passive: true,
    });
    this.unsubscribeLocale = onLocaleChange(() => this.syncLabels());
    this.horizontalQuery.addEventListener('change', this.onLayoutChange);
  }

  private build(): HTMLElement {
    const nav = document.createElement('nav');
    nav.className = 'rail';
    nav.style.setProperty('--rail-count', String(this.items.length));
    nav.setAttribute('aria-label', t('rail.aria'));
    this.act = document.createElement('p');
    this.act.className = 'rail__act';
    this.toggle = document.createElement('button');
    this.toggle.className = 'rail__toggle';
    this.toggle.type = 'button';
    this.toggle.setAttribute('aria-expanded', 'false');
    this.toggle.setAttribute('aria-controls', 'rail-map');
    this.map = document.createElement('div');
    this.map.id = 'rail-map';
    this.map.className = 'rail__map';
    this.map.dataset.lenisPrevent = '';
    if (this.nativePopover) this.toggle.popoverTargetElement = this.map;
    else this.map.classList.add('rail__map--fallback');
    this.toggle.addEventListener('click', (event) => {
      if (this.suppressClick) event.preventDefault();
      else if (!this.nativePopover && this.horizontalQuery.matches)
        this.setExpanded(!this.expanded);
    });
    this.chapter = document.createElement('span');
    this.chapter.className = 'rail__chapter';
    this.count = document.createElement('span');
    this.count.className = 'rail__count';
    const indicator = document.createElement('span');
    indicator.className = 'rail__indicator';
    indicator.textContent = '↕';
    indicator.setAttribute('aria-hidden', 'true');
    this.toggle.append(this.count, this.chapter, indicator);
    nav.append(this.act, this.toggle, this.map);

    this.items.forEach((item, index) => {
      const link = document.createElement('a');
      link.className = 'rail__dot';
      link.href = `#${item.id}`;
      link.draggable = false;
      link.dataset.rail = item.id;
      link.dataset.ordinal = String(index + 1).padStart(2, '0');
      link.setAttribute('aria-label', item.label());

      const marker = document.createElement('span');
      marker.className = 'rail__marker';
      marker.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.className = 'rail__label';
      label.textContent = item.label();
      link.append(marker, label);

      link.addEventListener('click', (e) => {
        e.preventDefault();
        if (this.suppressClick) {
          this.suppressClick = false;
          return;
        }
        this.navigate(item);
      });

      this.links.set(item.id, link);
      this.map.appendChild(link);
    });
    return nav;
  }

  private syncActive(): void {
    this.setActive(this.introVisible ? 'intro' : SCENE_TO_RAIL[this.scene]);
  }

  private setActive(id: string): void {
    this.activeId = id;
    this.links.forEach((link, key) => {
      const on = key === id;
      link.classList.toggle('is-active', on);
      if (on) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
    if (!this.drag) this.renderFocus(id);
  }

  /** Met à jour la profondeur visuelle autour du chapitre focalisé. */
  private renderFocus(id: string): void {
    const focusIndex = Math.max(
      0,
      this.items.findIndex((item) => item.id === id)
    );
    this.links.forEach((link, key) => {
      const index = this.items.findIndex((item) => item.id === key);
      const distance = Math.abs(index - focusIndex);
      const depth = Math.pow(0.4, distance);
      link.classList.toggle('is-current', key === id);
      link.classList.toggle('is-complete', index < focusIndex);
      // Molette horizontale : les points hors écran ne reçoivent pas le focus.
      link.tabIndex = this.horizontalQuery.matches && !this.expanded ? -1 : 0;
      link.style.setProperty('--rail-distance', String(distance));
      link.style.setProperty('--rail-depth', depth.toFixed(3));
      link.style.setProperty(
        '--rail-offset',
        `${((index - focusIndex) * 2.31).toFixed(2)}rem`
      );
    });
    this.nav.dataset.focus = id;
    this.chapter.textContent = this.items[focusIndex].label();
    this.count.textContent = `${String(focusIndex + 1).padStart(2, '0')} / ${this.items.length}`;
    const act =
      focusIndex < 2
        ? 'intention'
        : focusIndex < 4
          ? 'architecture'
          : focusIndex < 9
            ? 'proofs'
            : 'correspondence';
    this.act.textContent = t(`rail.act.${act}`);
    this.toggle.setAttribute(
      'aria-label',
      `${t('rail.open')} · ${this.items[focusIndex].label()} · ${focusIndex + 1}/${this.items.length}`
    );
    this.nav.style.setProperty(
      '--rail-progress',
      (focusIndex / Math.max(1, this.items.length - 1)).toFixed(4)
    );
  }

  private navigate(item: RailItem): void {
    // Le repère actif suit le scroll réel ; la destination n'est pas une arrivée.
    this.closeMap();
    this.scroll.scrollTo(item.id === 'top' ? 0 : `#${item.id}`);
    this.updateHash(item);
  }

  private updateHash(item: RailItem): void {
    const hash = `#${item.id}`;
    if (window.location.hash !== hash) {
      replaceStoryHash(hash);
    }
  }

  /** Démarre la molette sans perturber les clics courts. */
  private nearestIndex(coordinate: number, axis: RailAxis): number {
    let nearest = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    this.items.forEach((item, index) => {
      const link = this.links.get(item.id);
      if (!link) return;
      const rect = link.getBoundingClientRect();
      const center =
        axis === 'x' ? rect.left + rect.width / 2 : rect.top + rect.height / 2;
      const distance = Math.abs(coordinate - center);
      if (distance < nearestDistance) {
        nearest = index;
        nearestDistance = distance;
      }
    });
    return nearest;
  }

  private startDrag(event: PointerEvent): void {
    if (event.button !== 0) return;
    if (this.horizontalQuery.matches && this.isMapVisible()) return;
    this.suppressClick = false;
    const axis: RailAxis = this.horizontalQuery.matches ? 'x' : 'y';
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '.rail__dot'
    );
    const targetId = target?.dataset.rail;
    const startIndex = targetId
      ? Math.max(
          0,
          this.items.findIndex((item) => item.id === targetId)
        )
      : axis === 'x'
        ? Math.max(
            0,
            this.items.findIndex((item) => item.id === this.activeId)
          )
        : this.nearestIndex(event.clientY, axis);
    const coordinate = axis === 'x' ? -event.clientX : event.clientY;
    this.drag = {
      pointerId: event.pointerId,
      axis,
      startY: coordinate,
      lastY: coordinate,
      previewIndex: startIndex,
      moved: false,
      accumulatedY: 0,
      crossStart: event.clientY,
    };
    this.nav.style.setProperty('--rail-drag-shift', '0px');
    this.nav.classList.add('is-pressed');
    this.nav.setPointerCapture(event.pointerId);
  }

  private updateDrag(event: PointerEvent): void {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return;
    const drag = this.drag;
    if (
      drag.axis === 'x' &&
      Math.abs(event.clientY - drag.crossStart) >
        Math.abs(event.clientX + drag.startY) &&
      Math.abs(event.clientY - drag.crossStart) > 8
    ) {
      this.finishDrag(event, false);
      return;
    }
    // Sur l'axe horizontal, glisser vers la gauche avance : on inverse X pour
    // que « positif » signifie toujours « chapitre suivant ».
    const coordinate = drag.axis === 'x' ? -event.clientX : event.clientY;
    const displacement = coordinate - drag.startY;
    const incrementalDelta = coordinate - drag.lastY;
    drag.lastY = coordinate;
    drag.accumulatedY += incrementalDelta;

    if (drag.axis === 'y') {
      // Desktop : le chapitre suit le point sous le pointeur (limité aux extrémités,
      // même si la souris sort de la barre). Aucun décalage visuel ni répétition :
      // le curseur reste aligné avec le chapitre courant.
      if (Math.abs(displacement) < 7 && !drag.moved) return;
      event.preventDefault();
      drag.moved = true;
      this.nav.classList.add('is-dragging');
      const target = this.nearestIndex(event.clientY, 'y');
      if (target !== drag.previewIndex) this.goToPreview(target);
      return;
    }

    if (Math.abs(displacement) < 7 && !drag.moved) return;
    event.preventDefault();
    drag.moved = true;
    this.nav.classList.add('is-dragging');

    while (Math.abs(drag.accumulatedY) >= 36) {
      const stepDirection = drag.accumulatedY > 0 ? 1 : -1;
      if (!this.stepDrag(stepDirection)) {
        drag.accumulatedY = 0;
        break;
      }
      drag.accumulatedY -= stepDirection * 36;
    }
    const shift = drag.axis === 'x' ? -drag.accumulatedY : drag.accumulatedY;
    this.nav.style.setProperty('--rail-drag-shift', `${shift.toFixed(2)}px`);
  }

  /** Change de chapitre et entraîne immédiatement le scroll et le Canvas. */
  private stepDrag(direction: -1 | 1): boolean {
    const drag = this.drag;
    if (!drag) return false;
    const nextIndex = Math.max(
      0,
      Math.min(this.items.length - 1, drag.previewIndex + direction)
    );
    if (nextIndex === drag.previewIndex) return false;
    this.goToPreview(nextIndex);
    return true;
  }

  private goToPreview(index: number): void {
    const drag = this.drag;
    if (!drag) return;
    drag.previewIndex = index;
    const item = this.items[index];
    this.renderFocus(item.id);
    this.scroll.scrollTo(item.id === 'top' ? 0 : `#${item.id}`, 0, {
      duration: 0.18,
    });
    this.updateHash(item);
  }

  private finishDrag(event: PointerEvent, commit: boolean): void {
    if (!this.drag || event.pointerId !== this.drag.pointerId) return;
    const drag = this.drag;
    this.drag = null;
    this.nav.style.removeProperty('--rail-drag-shift');
    this.nav.classList.remove('is-pressed', 'is-dragging');
    if (this.nav.hasPointerCapture(event.pointerId)) {
      this.nav.releasePointerCapture(event.pointerId);
    }
    if (commit && drag.moved) {
      this.suppressClick = true;
      this.navigate(this.items[drag.previewIndex]);
      window.setTimeout(() => {
        this.suppressClick = false;
      }, 1200);
    } else if (commit) {
      // La capture de pointeur peut rediriger le clic vers le rail lui-même.
      if (this.horizontalQuery.matches) this.toggle.click();
      else this.navigate(this.items[drag.previewIndex]);
      this.suppressClick = true;
      window.setTimeout(() => {
        this.suppressClick = false;
      }, 0);
    } else {
      this.renderFocus(this.activeId);
    }
  }

  /** Rend la proximité lisible sans transformer chaque point en bouton criard. */
  private updateProximity(event: PointerEvent): void {
    if (this.horizontalQuery.matches) return;
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      '.rail__dot'
    );
    const links = [...this.links.values()];

    links.forEach((link) => {
      const rect = link.getBoundingClientRect();
      const step = Math.max(rect.height + 6, 1);
      const center = rect.top + rect.height / 2;
      const distance = Math.abs(event.clientY - center);
      const proximity = Math.max(0, 1 - distance / (step * 2.4));
      link.style.setProperty('--rail-proximity', proximity.toFixed(3));
      link.classList.toggle('is-near', proximity > 0.05);
      link.classList.toggle('is-pointer', link === target);
    });
  }

  private clearProximity(): void {
    this.links.forEach((link) => {
      link.style.removeProperty('--rail-proximity');
      link.classList.remove('is-near', 'is-pointer');
    });
  }

  private syncLabels(): void {
    this.items.forEach((item) => {
      const link = this.links.get(item.id);
      if (!link) return;
      const text = item.label();
      link.setAttribute('aria-label', text);
      const label = link.querySelector('.rail__label');
      if (label) label.textContent = text;
    });
    this.nav.setAttribute('aria-label', t('rail.aria'));
    this.renderFocus(this.activeId);
  }

  get isOpen(): boolean {
    return this.expanded;
  }

  private isMapVisible(): boolean {
    return this.nativePopover
      ? this.map.matches(':popover-open')
      : this.expanded;
  }

  private closeMap(): void {
    if (!this.isMapVisible()) return;
    if (this.nativePopover) this.map.hidePopover();
    else {
      const restore = this.map.contains(document.activeElement);
      this.setExpanded(false);
      if (restore && this.horizontalQuery.matches)
        this.toggle.focus({ preventScroll: true });
    }
  }

  destroy(): void {
    this.unsubscribeLocale();
    this.closeMap();
    this.map.removeEventListener('toggle', this.onMapToggle);
    this.map.removeEventListener('keydown', this.onMapKey);
    document.removeEventListener('focusin', this.onFocusIn);
    document.removeEventListener('pointerdown', this.onOutsidePointer);
    this.unsubscribeScene();
    this.introTrigger.kill();
    this.nav.removeEventListener('pointermove', this.onPointerMove);
    this.nav.removeEventListener('pointerdown', this.onPointerDown);
    this.nav.removeEventListener('pointerup', this.onPointerUp);
    this.nav.removeEventListener('pointercancel', this.onPointerCancel);
    this.nav.removeEventListener('pointerleave', this.onPointerLeave);
    this.horizontalQuery.removeEventListener('change', this.onLayoutChange);
    this.nav.remove();
  }
}
