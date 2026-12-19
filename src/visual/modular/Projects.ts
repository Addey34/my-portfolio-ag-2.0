import { Group, Mesh, MeshBasicMaterial, type Vector3 } from 'three';
import { sculpturePresence } from './grounding';
import { selection, magnotes } from './ProjectForms';
import { loom } from './Island';
import { bonsai } from './Bloom';
import type { Live } from './magnotes/model';
import { getLocale, onLocaleChange } from '@/i18n';
import { indexArt, knowledge, drumArt } from './Editions';
export class Projects {
  private versions = [3, 1, 3];
  private drum?: ReturnType<typeof drumArt>;
  private indexes = new Map<
    number,
    ReturnType<typeof indexArt> | ReturnType<typeof loom>
  >();
  private maps = new Map<
    number,
    ReturnType<typeof knowledge> | ReturnType<typeof bonsai>
  >();
  private compareId = 0;
  private next?: HTMLButtonElement;
  private preview = 0;
  private choices: HTMLButtonElement[] = [];
  private nav: HTMLButtonElement[] = [];
  private highlight(id: number) {
    this.compareId = id;
    if (this.next) this.next.hidden = id !== 0;
    this.choices.forEach((b, j) => {
      b.textContent = j ? (id === 0 ? 'Tissage' : 'Bonsaï') : '005';
      b.hidden = id === 1;
      b.setAttribute(
        'aria-pressed',
        String((this.versions[id] === 3) === Boolean(j))
      );
    });
    this.nav.forEach((b, j) =>
      b.setAttribute('aria-pressed', String(j === id))
    );
  }
  presence = 1;
  readonly stage = new Group();
  private index?: ReturnType<typeof selection>;
  private notes?: ReturnType<typeof magnotes>;
  private bar?: HTMLElement;
  private alt: HTMLElement[] = [];
  private off: () => void;
  before = false;
  private localize() {
    const en = getLocale() === 'en';
    const descriptions = en
      ? [
          'Focus a project to change the loom. Galaxy synchronizes threads, Ludora alternates groups and MagNotes weaves branching links.',
          'Three games share a rotating frame. Four connected discs win, taking the last object wins Nim and each Lights Out press flips a cross until all lights are off.',
          'Signals rise from suspended roots. Three branches carry the notes Observe, Connect and Share. They stay linked across the canvas, status columns and timeline.',
        ]
      : [
          'Au survol ou au focus, Galaxy synchronise les fils, Ludora alterne les groupes et MagNotes tisse des ramifications.',
          'Trois jeux sur un mécanisme rotatif. Aligner quatre jetons, prendre le dernier objet à Nim ou éteindre toute la grille par inversions en croix.',
          'Des signaux remontent des racines suspendues. Les branches du bonsaï portent les notes Observer, Relier et Transmettre. Leurs liens subsistent sur le canevas, par statut et par jour.',
        ];
    if (this.versions[0] !== 3)
      descriptions[0] = en
        ? 'Focus a project to preview its symbol.'
        : 'Placez le focus sur un projet pour découvrir son symbole.';
    if (this.versions[2] !== 3)
      descriptions[2] = en
        ? 'The three notes move by position, status or day.'
        : 'Trois notes se déplacent selon leur position, leur statut ou leur jour.';
    this.alt.forEach((a, i) => (a.textContent = descriptions[i]));
  }
  constructor(private anchor: Group) {
    anchor.add(this.stage);
    const ids = ['projects-intro', 'ludora', 'magnotes'];
    for (const id of ids) {
      const a = document.createElement('span');
      a.style.cssText =
        'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)';
      document.getElementById(id)?.append(a);
      this.alt.push(a);
    }
    this.localize();
    this.off = onLocaleChange(() => this.localize());
    if (import.meta.env.DEV && location.pathname === '/atelier') {
      const bar = (this.bar = document.createElement('nav'));
      bar.className = 'trio-compare compare005';
      bar.setAttribute('aria-label', 'Revue Tissage et Bonsaï');
      const button = (name: string, handler: () => void) => {
        const b = document.createElement('button');
        b.textContent = name;
        b.onclick = handler;
        bar.append(b);
        return b;
      };
      this.nav = ['Sélection', 'Ludora', 'MagNotes'].map((name, i) =>
        button(name, () => {
          this.highlight(i);
          // La marge de défilement éditoriale décalerait le cadre sur WebKit.
          const target = document.getElementById(ids[i]);
          if (target)
            window.scrollTo({
              top: window.scrollY + target.getBoundingClientRect().top,
              behavior: 'instant',
            });
        })
      );
      this.choices = ['005', 'Tissage et Bonsaï'].map((name, i) =>
        button(name, () => {
          this.versions[this.compareId] = i ? 3 : this.compareId === 0 ? 2 : 1;
          this.highlight(this.compareId);
          this.localize();
        })
      );
      this.next = button('→', () => {
        const links = document.querySelectorAll<HTMLAnchorElement>(
          '.project-threshold__list a'
        );
        links[this.preview]?.focus({ preventScroll: true });
        this.preview = (this.preview + 1) % links.length;
      });
      this.next.setAttribute('aria-label', 'Prévisualiser le projet suivant');
      document.body.append(bar);
      this.highlight(Math.max(0, ids.indexOf(location.hash.slice(1))));
      if (!location.hash) this.nav[0].click();
    }
    if (import.meta.env.DEV && location.pathname === '/projets') {
      this.versions = [0, 1, 0];
      const bar = (this.bar = document.createElement('nav'));
      bar.className = 'trio-compare compare004';
      bar.setAttribute('aria-label', 'Comparaison des projets');
      for (const [i, name] of [
        'Avant',
        'Après',
        'Sélection',
        'Ludora',
        'MagNotes',
      ].entries()) {
        const b = document.createElement('button');
        b.textContent = name;
        if (i < 2) b.setAttribute('aria-pressed', String(i === 1));
        b.onclick = () => {
          if (i >= 2) {
            document
              .getElementById(ids[i - 2])
              ?.scrollIntoView({ behavior: 'instant' });
            return;
          }
          this.before = i === 0;
          document.documentElement.toggleAttribute(
            'data-before004',
            this.before
          );
          for (let j = 0; j < 2; j++)
            bar.children[j].setAttribute('aria-pressed', String(i === j));
        };
        bar.append(b);
      }
      document.body.append(bar);
      if (!location.hash)
        document
          .getElementById(ids[0])
          ?.scrollIntoView({ behavior: 'instant' });
    }
  }
  show(f: {
    eye: Vector3;
    exit: number;
    leave: number;
    dep2: number;
    dep3: number;
    galaxy: number;
    t: number;
    animated: boolean;
    unit: number;
    scale: number;
    wide: boolean;
    short: boolean;
    weight: number;
    radius: number;
    selected: number;
    amount: number;
    turn: number;
    yaw: number;
    pitch: number;
    focus: number[];
    proj: number;
    live?: Live;
    from?: Live;
    k: number;
  }) {
    const s = this.stage;
    s.visible = false;
    if (
      this.before ||
      f.exit < 0.58 ||
      f.galaxy >= 0.42 ||
      f.dep3 >= 0.5 ||
      f.scale <= 0
    )
      return false;
    const id = f.leave < 0.5 ? 0 : f.dep2 < 0.5 ? 1 : 2;
    const k =
      id === 0
        ? Math.min((f.exit - 0.58) / 0.42, 1 - f.galaxy / 0.42)
        : id === 1
          ? Math.min(1 - f.galaxy / 0.42, 1 - f.dep2 * 2)
          : Math.min(f.dep2 * 2 - 1, 1 - f.dep3 * 2);
    if (this.choices.length && this.compareId !== id) this.highlight(id);
    const version = this.versions[id];
    if (id === 0 && version && !this.indexes.has(version))
      this.indexes.set(version, version === 3 ? loom() : indexArt(version));
    if (id === 2 && version && !this.maps.has(version))
      this.maps.set(version, version === 3 ? bonsai() : knowledge(version));
    const index = this.indexes.get(version),
      notes = this.maps.get(version);
    const root =
      id === 0
        ? (index ?? (this.index ??= selection())).root
        : id === 1
          ? (this.drum ??= drumArt()).root
          : (notes ?? (this.notes ??= magnotes())).root;
    if (!root.parent) {
      root.traverse((o) => (o.userData.duoPrototype = true));
      s.add(root);
    }
    for (const child of s.children) child.visible = child === root;
    const w = f.weight;
    if (id === 0) (index ?? this.index)?.step(f.t, f.focus);
    if (id === 1) this.drum?.step(f.t, w > 0.1 ? f.selected : -1, f.animated);
    if (id === 2)
      (notes ?? this.notes)?.step(f.t, f.proj, f.live, f.from, f.k, f.amount);
    const px = f.scale * f.unit;
    // Réserver la ligne de titre lorsque le focus décale la liste sur écran tactile.
    const portraitLoom = id === 0 && version === 3 && !f.wide && !f.short;
    const radius = f.wide
      ? Math.min(innerWidth * 0.172, innerHeight * 0.27)
      : f.short
        ? Math.min(innerWidth * 0.161, innerHeight * 0.302)
        : Math.min(
            innerWidth * 0.392,
            innerHeight * (portraitLoom ? 0.128 : 0.14),
            154
          );
    const cx = f.short ? innerWidth * 0.775 : innerWidth * 0.5;
    s.visible = true;
    s.position.set(
      f.wide
        ? 0
        : ((cx - innerWidth / 2 - this.anchor.position.x * f.unit) * (1 - w)) /
            px,
      f.wide || f.short
        ? ((innerHeight * 0.045 - this.anchor.position.y * f.unit) * (1 - w)) /
            px
        : portraitLoom
          ? (radius * 0.16 * (1 - w)) / px
          : 0,
      0
    );
    s.rotation.set(
      (id === 1 ? 0.245 : 0) + f.pitch * (1 - w),
      ((f.wide ? -0.26 : 0) + f.yaw) * (1 - w) +
        f.turn * w +
        (id === 1 ? -0.32 : 0),
      0
    );
    this.presence = sculpturePresence(k);
    s.scale.setScalar(
      (((1 - w) * radius + w * f.radius * (0.88 + 0.19 * f.amount)) *
        this.presence) /
        (px * (id === 1 ? 2.36 : 2.08))
    );
    if (id === 1) this.drum?.orient(f.eye);
    return true;
  }
  dispose() {
    this.stage.traverse((n) => {
      if (n instanceof Mesh) {
        n.geometry.dispose();
        if (n.material instanceof MeshBasicMaterial) n.material.map?.dispose();
        n.material.dispose();
      }
    });
    this.alt.forEach((a) => a.remove());
    this.off();
    this.bar?.remove();
    this.stage.removeFromParent();
    document.documentElement.removeAttribute('data-before004');
  }
}
