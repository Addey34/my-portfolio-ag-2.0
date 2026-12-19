import { Group, InstancedMesh, Mesh } from 'three';
import { sculpturePresence } from './grounding';
import { signature, chronometer, forge } from './TrioForms';
import type { ShapeState } from './solutions/shapeMachine';
import { lensToolbar } from '@/ui/ObjectExploration';
import { getLocale, onLocaleChange, t } from '@/i18n';

export class Trio {
  presence = 1;
  band = 0;
  private ag?: ReturnType<typeof signature>;
  private clock?: ReturnType<typeof chronometer>;
  private machine?: ReturnType<typeof forge>;
  private prior?: ReturnType<typeof chronometer>;
  private reference = false;
  private stage = new Group();
  private open = document.createElement('button');
  private dialog = document.createElement('dialog');
  private close = document.createElement('button');
  private slider = document.createElement('input');
  private compare?: HTMLElement;
  private alt: HTMLElement[] = [];
  private piece = '';
  private surface = document.createElement('div');
  private heading = document.createElement('h3');
  private hint = document.createElement('p');
  private yaw = document.createElement('input');
  private size = document.createElement('input');
  private reset = document.createElement('button');
  private abort = new AbortController();
  private tilt = 0;
  private refresh = () => window.dispatchEvent(new Event('lens-change'));
  private entries = new Map<string, HTMLButtonElement>();
  get letterOpening() {
    return this.zoom && this.piece === 'contact'
      ? this.slider.valueAsNumber / 1000
      : undefined;
  }
  private restorePose() {
    this.yaw.value = '0';
    this.size.value = '100';
    this.slider.value = '0';
    this.tilt = 0;
    this.held = null;
    this.refresh();
  }
  private held: number | null = null;
  private current = -1;
  private unsubscribe: () => void;
  private get zoom() {
    return this.dialog.open;
  }
  private localize() {
    const en = getLocale() === 'en';
    this.alt[0].textContent = en
      ? 'AG formed from interlocking silver and copper blades.'
      : 'AG en lames argent et cuivre entrelacées.';
    this.alt[2].textContent = en
      ? 'A twin-rail light gantry builds a screen, application layers, a relief or a server rack.'
      : 'Un portique à deux guides fabrique par couches un écran, une application, un relief ou une baie de serveurs.';
    const names: Record<string, string> = {
      top: 'AG',
      stack: en ? 'Technology stack' : 'Technologies',
      galaxy: 'Galaxy',
      ludora: 'Ludora',
      magnotes: 'MagNotes',
      intro: en ? 'Clock' : 'Horloge',
      freelance: en ? 'Assembly gantry' : 'Portique de fabrication',
      'projects-intro': en ? 'Loom' : 'Métier à tisser',
      imagegeneratorlocal: 'AIGen',
      siteguardian: 'SiteGuardian',
      contact: en ? 'Letter' : 'Lettre',
    };
    const name = names[this.piece] ?? 'AG';
    this.heading.textContent = name;
    this.close.textContent = en ? 'Close' : 'Fermer';
    this.reset.textContent = en ? 'Reset' : 'Réinitialiser';
    this.hint.textContent = en
      ? 'Drag the sculpture to turn or tilt it.'
      : 'Faites glisser la sculpture pour la tourner ou l’incliner.';
    this.surface.setAttribute('aria-label', this.hint.textContent);
    this.open.setAttribute(
      'aria-label',
      (en ? 'Explore in 3D · ' : 'Explorer en 3D · ') + name
    );
    this.dialog.setAttribute('aria-label', name);
    const labels = [
      en ? 'Rotation' : 'Orientation',
      'Zoom',
      this.piece === 'contact'
        ? en
          ? 'Letter'
          : 'Ouverture'
        : en
          ? 'Progress'
          : 'Fabrication',
    ];
    [this.yaw, this.size, this.slider].forEach((input, i) => {
      const label = input.parentElement;
      if (label) label.querySelector('span')!.textContent = labels[i];
    });
  }
  constructor(private anchor: Group) {
    anchor.add(this.stage);
    for (const id of ['top', 'intro', 'freelance']) {
      const el = document.createElement('span');
      el.style.cssText =
        'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
      document.getElementById(id)?.append(el);
      this.alt.push(el);
    }
    const { open, dialog, close, slider } = this;
    open.hidden = true;
    open.type = 'button';
    open.className = 'trio-lens ag-lens';
    open.setAttribute('aria-haspopup', 'dialog');
    open.setAttribute('aria-controls', 'ag-view');
    open.setAttribute('aria-expanded', 'false');
    dialog.id = 'ag-view';
    dialog.className = 'ag-view';
    dialog.dataset.lenisPrevent = '';
    const panel = document.createElement('section');
    panel.className = 'inspection-panel';
    const head = document.createElement('header');
    head.className = 'inspection-panel__head';
    head.append(this.heading, close);
    this.hint.className = 'inspection-hint';
    panel.append(head, this.hint);
    this.surface.className = 'ag-surface';
    this.surface.tabIndex = 0;
    this.surface.setAttribute('role', 'group');
    for (const [input, min, max] of [
      [this.yaw, -180, 180],
      [this.size, 65, 125],
      [slider, 0, 1000],
    ] as const) {
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      const label = document.createElement('label');
      label.className = 'inspection-range';
      label.append(document.createElement('span'), input);
      panel.append(label);
      input.oninput = () => {
        if (input === slider) this.held = slider.valueAsNumber / 1000;
        this.refresh();
      };
    }
    const services = document.createElement('div');
    services.className = 'inspection-parts';
    // La barre reprend ces choix dans son sélecteur, hors des cartes de mission.
    services.style.display = 'none';
    for (let index = 0; index < 4; index++) {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(index === 0));
      button.onclick = () => {
        for (const item of services.children)
          item.setAttribute('aria-pressed', String(item === button));
        this.held = null;
        window.dispatchEvent(
          new CustomEvent('solutions-config', { detail: { index } })
        );
      };
      services.append(button);
    }
    panel.insertBefore(services, this.yaw.parentElement);
    panel.append(this.reset);
    const prepare = lensToolbar(panel, dialog, this.reset);
    dialog.append(this.surface, panel);
    document.body.append(open, dialog);
    for (const kind of ['stack', 'galaxy', 'ludora', 'magnotes']) {
      const button = document.querySelector<HTMLButtonElement>(
        '[data-explore=' + kind + ']'
      );
      if (button) this.entries.set(kind, button);
    }
    const { signal } = this.abort;
    const dismiss = () => {
      if (this.zoom) dialog.close();
    };
    window.addEventListener('resize', dismiss, { signal });
    window.addEventListener('pagehide', dismiss, { signal });
    document
      .getElementById('world-3d')
      ?.addEventListener('webglcontextlost', dismiss, { signal });
    open.onclick = () => {
      if (open.getAttribute('aria-disabled') === 'true') return;
      const entry = this.entries.get(this.piece);
      if (entry) {
        entry.click();
        return;
      }
      window.dispatchEvent(new Event('trio-focus'));
      this.restorePose();
      open.setAttribute('aria-expanded', 'true');
      slider.parentElement!.hidden = !['freelance', 'contact'].includes(
        this.piece
      );
      services.hidden = this.piece !== 'freelance';
      Array.from(services.children).forEach((item, index) => {
        item.textContent = t('solutions.shape.' + index);
      });
      prepare(this.piece);
      dialog.show();
      panel.scrollTop = 0;
      close.focus({ preventScroll: true });
    };
    const finish = () => {
      dismiss();
      if (!open.hidden && open.isConnected) open.focus({ preventScroll: true });
    };
    this.reset.onclick = () => this.restorePose();
    close.onclick = finish;
    document.addEventListener(
      'keydown',
      (e) => {
        if (this.zoom && e.key === 'Escape') {
          e.preventDefault();
          finish();
        }
      },
      { signal }
    );
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (this.zoom && !dialog.contains(e.target as Node)) dismiss();
      },
      { signal }
    );
    window.addEventListener('wheel', dismiss, { passive: true, signal });
    dialog.onclose = () => {
      this.open.setAttribute('aria-expanded', 'false');
      this.restorePose();
    };
    const surface = this.surface;
    let startX = 0,
      startY = 0,
      base = 0,
      inclination = 0;
    surface.onpointerdown = (e) => {
      if (!e.isPrimary || e.button !== 0) return;
      surface.setPointerCapture(e.pointerId);
      startX = e.clientX;
      startY = e.clientY;
      base = this.yaw.valueAsNumber;
      inclination = this.tilt;
    };
    surface.onpointermove = (e) => {
      if (!surface.hasPointerCapture(e.pointerId)) return;
      this.yaw.valueAsNumber = base + (e.clientX - startX) * 0.65;
      this.tilt = Math.max(
        -0.55,
        Math.min(0.55, inclination + (e.clientY - startY) / 190)
      );
      this.refresh();
    };
    surface.onkeydown = (e) => {
      if (
        !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home'].includes(
          e.key
        )
      )
        return;
      e.preventDefault();
      if (e.key === 'Home') this.restorePose();
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        this.yaw.valueAsNumber += e.key === 'ArrowLeft' ? -10 : 10;
      else
        this.tilt = Math.max(
          -0.55,
          Math.min(0.55, this.tilt + (e.key === 'ArrowUp' ? -0.1 : 0.1))
        );
      this.refresh();
    };
    this.localize();
    this.unsubscribe = onLocaleChange(() => this.localize());
    if (import.meta.env.DEV && location.pathname === '/horloge') {
      const bar = (this.compare = document.createElement('nav'));
      bar.className = 'trio-compare';
      bar.setAttribute('aria-label', 'Comparaison horloge');
      document.body.append(bar);
      const jump = () =>
        document
          .getElementById('intro')
          ?.scrollIntoView({ behavior: 'instant' });
      for (const name of ['R2', 'R3', 'Détail']) {
        const b = document.createElement('button');
        b.textContent = name;
        b.disabled = name === 'R2';
        bar.append(b);
        if (name !== 'Détail')
          b.setAttribute('aria-pressed', String(name === 'R3'));
        b.onclick = () => {
          jump();
          if (name === 'Détail') {
            if (this.current === 1) open.click();
            return;
          }
          this.reference = name === 'R2';
          for (const node of bar.querySelectorAll('[aria-pressed]'))
            node.setAttribute('aria-pressed', String(node === b));
        };
      }
      void import('./ClockR2').then((module) => {
        if (!bar.isConnected) return;
        this.prior = module.chronometer();
        const toggle = bar.querySelector('button');
        if (toggle) toggle.disabled = false;
        jump();
      });
    }
  }
  prepareClock() {
    if (this.clock) return;
    this.clock = chronometer();
    this.clock.step(new Date(), false);
    return this.clock.root;
  }
  hide() {
    this.stage.visible = false;
  }
  update(
    j: number,
    exit: number,
    mix: number,
    state: ShapeState,
    t: number,
    px: number,
    yaw: number,
    pitch: number,
    editorial: boolean,
    unit: number
  ) {
    const id = j < 0.5 ? 0 : j < 2 ? 1 : 2;
    if (px <= 0 || mix >= 0.42 || exit >= 0.58) {
      this.hide();
      return false;
    }
    if (this.current !== id) {
      this.hide();
      this.current = id;
      this.localize();
    }
    const clock =
      id === 1
        ? this.reference && this.prior
          ? this.prior
          : (this.clock ??= chronometer())
        : undefined;
    const obj =
      id === 0
        ? (this.ag ??= signature())
        : (clock ?? (this.machine ??= forge()));
    if (!obj.root.parent) {
      obj.root.traverse((n) => (n.userData.duoPrototype = true));
      this.stage.add(obj.root);
    }
    for (const child of this.stage.children) child.visible = child === obj.root;
    if (id === 0) this.ag?.step(t);
    if (id === 1) {
      const value = clock!.step(new Date(), !!t);
      const label =
        (document.documentElement.lang.startsWith('en')
          ? 'Local time '
          : 'Heure locale ') + value.match(/../g)?.join(':');
      if (this.alt[1].textContent !== label) this.alt[1].textContent = label;
    }
    if (id === 2) this.machine?.step(state.a, this.held ?? state.wa);
    const f = Math.max(
      0,
      1 - Math.max(mix / 0.42, exit / 0.58, j < 1 ? 2 * Math.min(j, 1 - j) : 0)
    );
    const k = sculpturePresence(f);
    this.presence = k;
    const r = editorial
      ? this.band
      : Math.min(innerWidth * [0.159, 0.14, 0.138][id], innerHeight * 0.28);
    if (this.zoom && id === 2 && this.held === null)
      this.slider.valueAsNumber = Math.round(state.wa * 1000);
    const s = this.stage;
    s.visible = true;
    s.scale.setScalar((r * k) / px);
    s.position.x = 0;
    s.position.y = editorial
      ? 0
      : (innerHeight * 0.035 - this.anchor.position.y * unit) / px;
    s.rotation.set(
      [0.12, 0.065, 0.285][id] + pitch * 0.36,
      [-0.32, -0.19, -0.39][id] +
        yaw * 0.46 +
        Math.sin(t * 0.63) * (id === 1 ? 0.036 : 0.13),
      id === 0 ? 0.04 : 0
    );

    return true;
  }
  /** Une seule entrée, choisie par la pièce effectivement affichée. */
  present(piece: string, strength: number, unit: number, group?: Group) {
    if (piece !== this.piece) {
      if (this.zoom) this.dialog.close();
      this.piece = piece;
      this.open.dataset.piece = piece;
      this.open.setAttribute(
        'aria-controls',
        this.entries.has(piece) ? 'inspection-panel' : 'ag-view'
      );
      this.open.hidden = false;
      this.localize();
    }
    const cy = innerHeight / 2 - this.anchor.position.y * unit;
    // La poignée reste fixe pendant le fondu. Seule sa cible change.
    const ready =
      strength > 0.12 &&
      cy > 0 &&
      cy < innerHeight - 45 &&
      !this.entries.get(piece)?.disabled;
    if (this.open.hasAttribute('aria-disabled') === ready) {
      if (ready) this.open.removeAttribute('aria-disabled');
      else this.open.setAttribute('aria-disabled', 'true');
    }
    if (!ready && this.zoom) this.dialog.close();
    if (!this.zoom) return;
    const target = group ?? this.stage;
    const box = this.surface.getBoundingClientRect();
    const px = this.anchor.scale.x * unit;
    if (px <= 0 || !box.width) return;
    const diameter = Math.min(box.width * 0.81, box.height * 0.79);
    const span =
      piece === 'projects-intro'
        ? 4.5
        : piece === 'siteguardian'
          ? 4.6
          : piece === 'contact' || piece === 'imagegeneratorlocal'
            ? 4
            : piece === 'freelance'
              ? 2.45
              : 2.16;
    target.scale.setScalar(
      (diameter * this.size.valueAsNumber) / 100 / (span * px)
    );
    target.position.x =
      ((box.left + box.width / 2 - innerWidth / 2) / unit -
        this.anchor.position.x) /
      this.anchor.scale.x;
    target.position.y =
      ((innerHeight / 2 - box.top - box.height / 2) / unit -
        this.anchor.position.y) /
      this.anchor.scale.x;
    if (piece === 'siteguardian') target.position.y += target.scale.y * 0.31;
    target.rotation.y += (this.yaw.valueAsNumber * Math.PI) / 180;
    target.rotation.x += this.tilt;
  }
  dispose() {
    this.abort.abort();
    this.entries.clear();
    if (this.zoom) this.dialog.close();
    this.open.setAttribute('aria-expanded', 'false');
    this.unsubscribe();
    this.compare?.remove();
    if (this.clock && !this.clock.root.parent) this.stage.add(this.clock.root);
    if (this.prior && !this.prior.root.parent) this.stage.add(this.prior.root);
    this.open.remove();
    this.dialog.remove();
    this.alt.forEach((el) => el.remove());
    this.stage.traverse((n) => {
      if (n instanceof InstancedMesh) n.dispose();
      if (n instanceof Mesh) {
        n.geometry.dispose();
        n.material.dispose();
      }
    });
    this.stage.removeFromParent();
  }
}
