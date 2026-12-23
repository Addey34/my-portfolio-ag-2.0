import { onLocaleChange, t } from '@/i18n';
import {
  closesView,
  createLensToolbar,
  type LensToolbar,
} from '@/ui/lensToolbar';
import {
  EXPLORATION_PART_COUNT,
  type ExplorationKind,
} from '../explorationState';
import type { PieceId } from './story';

/** Pièces à parties, dont l'exploration appartient au chapitre (voir `ObjectExploration`). */
export const isChapterPiece = (
  piece: string | null
): piece is ExplorationKind =>
  piece !== null && piece in EXPLORATION_PART_COUNT;

const MAX_TILT = 0.55;
const SERVICES = 4;

export interface LensView {
  /** Centre et taille de la surface (px, écran). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Agrandissement choisi ; 1 pour la pièce entière. */
  zoom: number;
  /** Rotation demandée (radians). */
  yaw: number;
  tilt: number;
}

interface Host {
  /** La vue s'ouvre : arrêter la page, et rendre sa position. */
  opened(): number;
  /** Une image est nécessaire. */
  changed(): void;
  /** Prestation à fabriquer. */
  choose(index: number): void;
  /** Le chapitre prend le relais avec ses propres réglages. */
  explore(kind: ExplorationKind): void;
}

const clamp = (value: number, limit: number): number =>
  Math.max(-limit, Math.min(limit, value));

function range(min: number, max: number, value: number): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.value = String(value);
  return input;
}

/**
 * Bouton « Explorer en 3D » et vue des sculptures sans parties à choisir :
 * rotation, zoom et, selon la pièce, fabrication ou ouverture.
 */
export class LensPanel {
  private readonly button = document.createElement('button');
  private readonly dialog = document.createElement('dialog');
  private readonly surface = document.createElement('div');
  private readonly heading = document.createElement('h3');
  private readonly hint = document.createElement('p');
  private readonly close = document.createElement('button');
  private readonly reset = document.createElement('button');
  private readonly services = document.createElement('div');
  private readonly yaw = range(-180, 180, 0);
  private readonly zoom = range(65, 125, 100);
  private readonly progress = range(0, 1000, 0);
  private readonly toolbar: LensToolbar;
  private readonly abort = new AbortController();
  private readonly stopLocale: () => void;
  private piece: PieceId | null = null;
  private tilt = 0;
  private touched = false;
  private expanded = false;
  /** Pied de la bande dans la page ; `null` quand la sculpture est à côté du texte. */
  private foot: number | null = null;

  constructor(private readonly host: Host) {
    const { button, dialog, surface, close, reset, services, hint } = this;
    button.type = 'button';
    button.hidden = true;
    button.className = 'ag-lens';
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-expanded', 'false');
    dialog.id = 'ag-view';
    dialog.className = 'ag-view';
    dialog.dataset.lenisPrevent = '';
    surface.className = 'ag-surface';
    surface.tabIndex = 0;
    surface.setAttribute('role', 'group');

    const panel = document.createElement('section');
    panel.className = 'inspection-panel';
    const head = document.createElement('header');
    head.className = 'inspection-panel__head';
    close.type = reset.type = 'button';
    head.append(this.heading, close);
    hint.className = 'inspection-hint';
    // La barre d'outils reprend ces choix dans son sélecteur.
    services.className = 'inspection-parts';
    services.dataset.tool = 'sculpture.tool.freelance';
    for (let index = 0; index < SERVICES; index++) {
      const item = document.createElement('button');
      item.type = 'button';
      item.setAttribute('aria-pressed', String(index === 0));
      item.addEventListener('click', () => {
        for (const other of services.children)
          other.setAttribute('aria-pressed', String(other === item));
        this.touched = false;
        host.choose(index);
      });
      services.append(item);
    }
    panel.append(head, hint, services);
    for (const [input, name] of [
      [this.yaw, 'sculpture.turn'],
      [this.zoom, 'sculpture.zoom'],
      [this.progress, 'sculpture.unfold'],
    ] as const) {
      const label = document.createElement('label');
      label.className = 'inspection-range';
      label.dataset.tool = name;
      label.append(document.createElement('span'), input);
      input.addEventListener('input', () => {
        if (input === this.progress) this.touched = true;
        host.changed();
      });
      panel.append(label);
    }
    panel.append(reset);
    this.toolbar = createLensToolbar(panel, dialog, reset);
    dialog.append(surface, panel);
    document.body.append(button, dialog);

    button.addEventListener('click', () => this.enter(panel));
    close.addEventListener('click', () => this.leave());
    reset.addEventListener('click', () => this.restore());
    dialog.addEventListener('close', () => this.restore());
    this.bindGestures();
    this.bindDismissal();
    this.localize();
    this.stopLocale = onLocaleChange(() => this.localize());
  }

  /**
   * Pièce affichée. Le bouton reste en place pendant un passage, seule sa cible
   * change ; il annonce aussi la vue ouverte par un chapitre (`exploring`).
   */
  show(piece: PieceId, usable: boolean, exploring: boolean): void {
    const { button } = this;
    if (piece !== this.piece) {
      this.dismiss();
      this.piece = piece;
      button.dataset.piece = piece;
      button.setAttribute(
        'aria-controls',
        isChapterPiece(piece) ? 'inspection-panel' : 'ag-view'
      );
      button.hidden = false;
      this.localize();
    }
    if (usable === button.hasAttribute('aria-disabled')) {
      if (usable) button.removeAttribute('aria-disabled');
      else button.setAttribute('aria-disabled', 'true');
    }
    if (!usable) this.dismiss();
    const expanded = exploring || this.dialog.open;
    if (expanded !== this.expanded) {
      this.expanded = expanded;
      button.setAttribute('aria-expanded', String(expanded));
    }
  }

  /** Bande : le bouton défile avec sa sculpture ; `null` le rend à la feuille de style. */
  place(y: number | null): void {
    this.foot = y;
    const value = y === null ? '' : `translate3d(0, ${Math.round(y)}px, 0)`;
    if (this.button.style.transform !== value)
      this.button.style.transform = value;
  }

  get open(): boolean {
    return this.dialog.open;
  }

  /** Cadrage demandé par la vue ouverte. */
  view(): LensView | null {
    if (!this.dialog.open) return null;
    const box = this.surface.getBoundingClientRect();
    if (!box.width) return null;
    return {
      x: box.left + box.width / 2,
      y: box.top + box.height / 2,
      width: box.width,
      height: box.height,
      zoom: this.zoom.valueAsNumber / 100,
      yaw: (this.yaw.valueAsNumber * Math.PI) / 180,
      tilt: this.tilt,
    };
  }

  /**
   * Réglage tenu par le visiteur : fabrication du portique (une fois le curseur
   * déplacé) ou ouverture de la lettre (dès l'ouverture de la vue).
   */
  get held(): number | undefined {
    if (!this.dialog.open) return undefined;
    const value = this.progress.valueAsNumber / 1000;
    if (this.piece === 'contact') return value;
    return this.piece === 'freelance' && this.touched ? value : undefined;
  }

  /** Le curseur suit la fabrication tant que le visiteur ne le tient pas. */
  follow(progress: number): void {
    if (this.dialog.open && this.piece === 'freelance' && !this.touched)
      this.progress.valueAsNumber = Math.round(progress * 1000);
  }

  dismiss(): void {
    if (this.dialog.open) this.dialog.close();
  }

  dispose(): void {
    this.abort.abort();
    this.stopLocale();
    this.dismiss();
    this.button.remove();
    this.dialog.remove();
  }

  private enter(panel: HTMLElement): void {
    const { piece, foot } = this;
    if (!piece || this.button.getAttribute('aria-disabled') === 'true') return;
    const start = this.host.opened();
    // En bande, la surface descend jusqu'au texte du chapitre.
    if (foot !== null)
      document.documentElement.style.setProperty(
        '--ag-foot',
        `${Math.round(foot - start)}px`
      );
    if (isChapterPiece(piece)) {
      this.host.explore(piece);
      return;
    }
    this.zoom.max = foot === null ? '125' : '150';
    this.restore();
    const making = piece === 'freelance';
    const progress = this.progress.parentElement!;
    progress.hidden = !making && piece !== 'contact';
    progress.dataset.tool = making
      ? 'sculpture.fabrication'
      : 'sculpture.unfold';
    this.services.hidden = !making;
    this.localize();
    this.toolbar.rebuild();
    this.dialog.show();
    panel.scrollTop = 0;
    this.close.focus({ preventScroll: true });
  }

  private leave(): void {
    this.dismiss();
    if (!this.button.hidden && this.button.isConnected)
      this.button.focus({ preventScroll: true });
  }

  private restore(): void {
    this.yaw.value = '0';
    this.zoom.value = '100';
    this.progress.value = '0';
    this.tilt = 0;
    this.touched = false;
    this.host.changed();
  }

  private bindGestures(): void {
    const { surface } = this;
    let from = { x: 0, y: 0, yaw: 0, tilt: 0 };
    let panned = false;
    surface.addEventListener('pointerdown', (event) => {
      if (!event.isPrimary || event.button !== 0) return;
      panned = false;
      surface.setPointerCapture(event.pointerId);
      from = {
        x: event.clientX,
        y: event.clientY,
        yaw: this.yaw.valueAsNumber,
        tilt: this.tilt,
      };
    });
    surface.addEventListener('pointermove', (event) => {
      if (!surface.hasPointerCapture(event.pointerId)) return;
      this.yaw.valueAsNumber = from.yaw + (event.clientX - from.x) * 0.65;
      this.tilt = clamp(from.tilt + (event.clientY - from.y) / 190, MAX_TILT);
      this.host.changed();
    });
    // Un glissement vertical au doigt appartient à la page : la vue se ferme au
    // relâchement, pas sous le doigt.
    surface.addEventListener('pointercancel', () => {
      panned = true;
    });
    for (const name of ['touchend', 'touchcancel'])
      surface.addEventListener(
        name,
        () => {
          if (panned) this.dismiss();
          panned = false;
        },
        { passive: true }
      );
    surface.addEventListener('keydown', (event) => {
      const { key } = event;
      if (key === 'Home') this.restore();
      else if (key === 'ArrowLeft') this.yaw.valueAsNumber -= 10;
      else if (key === 'ArrowRight') this.yaw.valueAsNumber += 10;
      else if (key === 'ArrowUp') this.tilt = clamp(this.tilt - 0.1, MAX_TILT);
      else if (key === 'ArrowDown')
        this.tilt = clamp(this.tilt + 0.1, MAX_TILT);
      else return;
      event.preventDefault();
      this.host.changed();
    });
  }

  private bindDismissal(): void {
    const { signal } = this.abort;
    const dismiss = () => this.dismiss();
    for (const name of ['world-resized', 'pagehide'])
      window.addEventListener(name, dismiss, { signal });
    window.addEventListener('wheel', dismiss, { signal, passive: true });
    document
      .getElementById('world-3d')
      ?.addEventListener('webglcontextlost', dismiss, { signal });
    document.addEventListener(
      'pointerdown',
      (event) => {
        if (!this.dialog.contains(event.target as Node)) this.dismiss();
      },
      { signal }
    );
    document.addEventListener(
      'keydown',
      (event) => {
        if (!this.dialog.open || !closesView(event)) return;
        event.preventDefault();
        this.leave();
      },
      { signal, capture: true }
    );
  }

  private localize(): void {
    const name = t(`sculpture.name.${this.piece ?? 'top'}`);
    this.heading.textContent = name;
    this.close.textContent = t('sculpture.close');
    this.reset.textContent = t('sculpture.reset');
    this.hint.textContent = t('sculpture.hint');
    this.surface.setAttribute('aria-label', t('sculpture.hint'));
    this.button.setAttribute('aria-label', `${t('sculpture.open')} · ${name}`);
    this.dialog.setAttribute('aria-label', name);
    Array.from(this.services.children).forEach((item, index) => {
      item.textContent = t(`solutions.shape.${index}`);
    });
    for (const { parentElement: label } of [this.yaw, this.zoom, this.progress])
      label!.querySelector('span')!.textContent = t(label!.dataset.tool!);
    if (this.dialog.open) this.toolbar.rebuild();
  }
}
