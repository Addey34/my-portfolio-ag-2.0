import { GITHUB_URL, LINKEDIN_URL } from '@/content/contact';
import { PROJECTS } from '@/content/projects';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { t, onLocaleChange, replaceStoryHash } from '@/i18n';
import type { SmoothScroll } from '@/core/SmoothScroll';
import { travel } from '@/core/travel';
import { COMPACT } from '@/visual/journey/layout';
import type { VisualDirector } from '@/visual/VisualDirector';
import type { VisualScene } from '@/visual/types';

/**
 * Navigation persistante par chapitres.
 *
 * Un index illustré expose les chapitres sur desktop. Sur mobile, le repère
 * courant ouvre le même index dans un popover natif ; le glissement horizontal
 * reste facultatif. La position active suit le récit réellement parcouru.
 */
interface RailItem {
  id: string;
  label: () => string;
  /** Sous-entrée du groupe Projets : compacte, sans pictogramme sur desktop. */
  sub?: boolean;
}

// Silhouettes des objets du récit, sur une même grille de 24 unités.
const SYMBOLS: Record<string, string> = {
  top: 'M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4Z',
  intro: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 6v6l4 2',
  stack: 'M12 2 2 7l10 5 10-5ZM2 12l10 5 10-5M2 17l10 5 10-5',
  freelance: 'M3 7h18v13H3ZM8 7V4h8v3M3 11l9 3 9-3M12 13v3',
  'projects-intro': 'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  galaxy: 'M18 12a6 6 0 1 1-12 0 6 6 0 1 1 12 0ZM6 12c-9 9-1 8 8 2S24 3 16 7',
  ludora:
    'M12 2 21 7v10l-9 5-9-5V7ZM3 7l9 5 9-5M12 12v10M7 13v.2M17 15v.2M17 11v.2',
  magnotes:
    'M12 7Q8 4 2 5v14q6-1 10 2 4-3 10-2V5q-6-1-10 2v14M5 9l4 1M5 13l4 1',
  studies:
    'M3 5h11M19 11v9H3V5M3 18l5-6 4 4 3-3 4 4M18 2l1.2 3.8L23 7l-3.8 1.2L18 12l-1.2-3.8L13 7l3.8-1.2Z',
  opensource:
    'M16.5 10a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM14.8 14.8 21 21M7.2 10.2l2 2 3.6-4.2',
  contact: 'M2 5h20v14H2ZM2 6l10 8L22 6',
};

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
  opensource: 'opensource',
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
  private readonly purpose = document.createElement('span');
  private readonly progress = document.createElement('span');
  private readonly resume = document.createElement('a');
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
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key !== 'Escape') {
      const current = this.items.findIndex(
        (item) => this.links.get(item.id) === event.target
      );
      if (current < 0) return;
      const destinations: Record<string, number> = {
        ArrowLeft: current - 1,
        ArrowRight: current + 1,
        Home: 0,
        End: this.items.length - 1,
      };
      let next: HTMLAnchorElement | undefined;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp')
        next = this.verticalNeighbour(current, event.key === 'ArrowDown');
      else if (Object.prototype.hasOwnProperty.call(destinations, event.key)) {
        const item = this.items[destinations[event.key]];
        next = item && this.links.get(item.id);
      } else return;
      event.preventDefault();
      next?.focus();
      return;
    }
    if (!this.horizontalQuery.matches) return;
    event.preventDefault();
    event.stopPropagation();
    this.closeMap();
    this.toggle.focus({ preventScroll: true });
  };
  private readonly nav: HTMLElement;
  private readonly links = new Map<string, HTMLAnchorElement>();
  private readonly unsubscribeScene: () => void;
  private readonly introTrigger: ScrollTrigger;
  private readonly progressTrigger: ScrollTrigger;
  private readonly unsubscribeLocale: () => void;
  private scene: VisualScene = 'identity';
  private introVisible = false;
  private readonly items: RailItem[];
  private activeId = 'top';
  private drag: RailDrag | null = null;
  private suppressClick = false;
  private readonly horizontalQuery = window.matchMedia(
    `${COMPACT}, (max-height: 520px)`
  );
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
      { id: 'top', label: () => t('rail.top') },
      { id: 'intro', label: () => t('nav.intro') },
      { id: 'stack', label: () => t('rail.stack') },
      { id: 'freelance', label: () => t('nav.freelance') },
      // Libellé court : le nom complet de la section tronquait le rail.
      { id: 'projects-intro', label: () => t('nav.projects') },
      ...PROJECTS.map((p) => ({ id: p.id, label: () => p.name, sub: true })),
      { id: 'studies', label: () => t('rail.studies'), sub: true },
      { id: 'opensource', label: () => t('rail.opensource') },
      { id: 'contact', label: () => t('nav.contact') },
    ];
    this.nav = this.build();
    // Juste après l'en-tête : Tab atteint la navigation avant tout le récit.
    const header = document.querySelector('body > header');
    if (header) header.after(this.nav);
    else document.body.prepend(this.nav);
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
    // Écran étroit : le fil du repère suit la lecture, il n'y en a pas d'autre.
    const showProgress = ({ progress }: ScrollTrigger) => {
      this.progress.style.transform = `scaleX(${progress.toFixed(4)})`;
    };
    this.progressTrigger = ScrollTrigger.create({
      trigger: '#scroll-root',
      start: 'top top',
      end: 'bottom bottom',
      onUpdate: showProgress,
      onRefresh: showProgress,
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
    // Les deux traits forment une croix à l’ouverture.
    indicator.setAttribute('aria-hidden', 'true');
    this.purpose.className = 'visually-hidden';
    this.progress.className = 'rail__progress';
    this.progress.setAttribute('aria-hidden', 'true');
    this.toggle.append(
      this.count,
      this.chapter,
      this.purpose,
      indicator,
      this.progress
    );
    nav.append(this.act, this.toggle, this.map);

    this.items.forEach((item) => {
      const link = document.createElement('a');
      link.className = item.sub ? 'rail__dot rail__dot--sub' : 'rail__dot';
      link.href = `#${item.id}`;
      link.draggable = false;
      link.dataset.rail = item.id;
      link.setAttribute('aria-label', item.label());

      const marker = document.createElement('span');
      marker.className = 'rail__marker';
      marker.setAttribute('aria-hidden', 'true');

      const label = document.createElement('span');
      label.className = 'rail__label';
      label.textContent = item.label();
      const ns = 'http://www.w3.org/2000/svg';
      const icon = document.createElementNS(ns, 'svg');
      icon.classList.add('rail__icon');
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', SYMBOLS[item.id] ?? SYMBOLS['projects-intro']);
      icon.append(path);
      link.append(marker, icon, label);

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
    this.map.appendChild(this.buildFoot());
    return nav;
  }

  /** CV et profils, au pied du sommaire : l'en-tête étroit n'a pas leur place. */
  private buildFoot(): HTMLElement {
    const foot = document.createElement('p');
    foot.className = 'rail__foot';
    const github = document.createElement('a');
    github.href = GITHUB_URL;
    github.textContent = 'GitHub';
    const linkedin = document.createElement('a');
    linkedin.href = LINKEDIN_URL;
    linkedin.textContent = 'LinkedIn';
    this.syncResume();
    foot.append(this.resume, github, linkedin);
    foot.querySelectorAll('a').forEach((link) => {
      link.target = '_blank';
      link.rel = 'noopener';
    });
    return foot;
  }

  private syncResume(): void {
    this.resume.href = t('cv.href');
    this.resume.textContent = t('cv.link');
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
      link.classList.toggle('is-current', key === id);
      link.classList.toggle('is-complete', index < focusIndex);
      // Les liens masqués restent hors du parcours clavier.
      link.tabIndex = this.horizontalQuery.matches && !this.expanded ? -1 : 0;
    });
    this.nav.dataset.focus = id;
    this.chapter.textContent = this.items[focusIndex].label();
    this.count.textContent = `${String(focusIndex + 1).padStart(2, '0')} / ${this.items.length}`;
    const act =
      focusIndex < 2
        ? 'intention'
        : focusIndex < 4
          ? 'architecture'
          : id !== 'contact'
            ? 'proofs'
            : 'correspondence';
    this.act.textContent = t(`rail.act.${act}`);
    // Le nom du bouton est son texte : position, chapitre, puis « Sommaire » masqué.
    this.purpose.textContent = ` ${t('rail.open')}`;
    this.nav.style.setProperty(
      '--rail-progress',
      (focusIndex / Math.max(1, this.items.length - 1)).toFixed(4)
    );
    // Desktop : les sous-entrées sont plus basses, le fil suit donc les centres réels.
    if (!this.horizontalQuery.matches) {
      const center = (index: number) => {
        const link = this.links.get(this.items[index].id);
        return link ? link.offsetTop + link.offsetHeight / 2 : 0;
      };
      const first = center(0);
      const span = center(this.items.length - 1) - first;
      this.nav.style.setProperty(
        '--rail-line',
        (span > 0 ? (center(focusIndex) - first) / span : 0).toFixed(4)
      );
    }
  }

  /** Voisin visuel au-dessus ou au-dessous, quelle que soit la largeur des cases. */
  private verticalNeighbour(
    index: number,
    down: boolean
  ): HTMLAnchorElement | undefined {
    const origin = this.links.get(this.items[index].id);
    if (!origin) return undefined;
    const from = origin.getBoundingClientRect();
    let best: HTMLAnchorElement | undefined;
    let bestRow = Number.POSITIVE_INFINITY;
    let bestColumn = Number.POSITIVE_INFINITY;
    for (const link of this.links.values()) {
      const rect = link.getBoundingClientRect();
      const row = down ? rect.top - from.bottom : from.top - rect.bottom;
      // Tolérance d'un pixel pour les cases jointives ; la ligne la plus proche gagne.
      if (link === origin || row < -1 || rect.height === 0) continue;
      // Bords gauches alignés : une ligne entière mène à la première case dessous.
      const column = Math.abs(rect.left - from.left);
      if (
        row < bestRow - 1 ||
        (Math.abs(row - bestRow) <= 1 && column < bestColumn)
      ) {
        best = link;
        bestRow = row;
        bestColumn = column;
      }
    }
    return best;
  }

  private navigate(item: RailItem): void {
    // Le repère actif suit le scroll réel ; la destination n'est pas une arrivée.
    this.closeMap();
    travel(this.scroll, `#${item.id}`);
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
    if (
      !this.horizontalQuery.matches &&
      !(event.target as Element).closest('.rail__dot')
    )
      return;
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
    this.syncResume();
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
    this.progressTrigger.kill();
    this.nav.removeEventListener('pointermove', this.onPointerMove);
    this.nav.removeEventListener('pointerdown', this.onPointerDown);
    this.nav.removeEventListener('pointerup', this.onPointerUp);
    this.nav.removeEventListener('pointercancel', this.onPointerCancel);
    this.nav.removeEventListener('pointerleave', this.onPointerLeave);
    this.horizontalQuery.removeEventListener('change', this.onLayoutChange);
    this.nav.remove();
  }
}
