import type { SmoothScroll } from '@/core/SmoothScroll';
import { travel } from '@/core/travel';
import { CONTACT_EMAIL } from '@/content/contact';
import { PROJECTS, PUBLIC_STUDIES } from '@/content/projects';
import { SKILL_FAMILIES } from '@/content/skills';
import { onLocaleChange, t, toggleLocale } from '@/i18n';
import type { Colophon } from '@/ui/Colophon';

interface Command {
  id: string;
  group: 'nav' | 'projects' | 'actions';
  label: () => string;
  /** Alias façon terminal, affiché à droite et reconnu par le filtre. */
  alias?: string;
  /** Technologies qui mènent aussi à cette entrée. */
  techs?: readonly string[];
  run: () => void;
}

/** Sans casse ni accents : « competences » trouve « Compétences ». */
const plain = (text: string): string =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * Palette de commandes : la navigation au clavier, façon Raycast.
 *
 * Elle s'ouvre avec Ctrl/⌘ + K ou le bouton du bandeau, filtre à la frappe,
 * suit les flèches, Entrée et Échap, puis rend le focus à la fermeture.
 */
export class CommandPalette {
  private readonly root: HTMLDivElement;
  private readonly input: HTMLInputElement;
  private readonly list: HTMLUListElement;
  private readonly commands: Command[];
  private filtered: Command[] = [];
  private active = 0;
  private open = false;
  private trigger?: HTMLElement;
  private lastFocused: HTMLElement | null = null;
  private readonly onDocumentKeydown = (event: KeyboardEvent): void => {
    if (!this.open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable: HTMLElement[] = [
      this.input,
      ...Array.from(this.list.querySelectorAll<HTMLElement>('.palette__item')),
    ];
    const index = focusable.indexOf(document.activeElement as HTMLElement);
    const next = event.shiftKey
      ? index <= 0
        ? focusable.length - 1
        : index - 1
      : (index + 1) % focusable.length;
    event.preventDefault();
    focusable[next].focus();
  };

  constructor(
    private readonly scroll: SmoothScroll,
    private readonly colophon?: Pick<Colophon, 'open' | 'available'>
  ) {
    this.commands = this.buildCommands();
    this.root = this.buildDom();
    this.input = this.root.querySelector('.palette__input') as HTMLInputElement;
    this.list = this.root.querySelector('.palette__list') as HTMLUListElement;
    document.body.appendChild(this.root);
    this.bind();
    onLocaleChange(() => this.syncLocale());
    this.syncLocale();
  }

  private buildCommands(): Command[] {
    const nav: Command[] = [
      {
        id: 'top',
        group: 'nav',
        label: () => t('rail.top'),
        alias: 'cd ~',
        run: () => this.go('#top'),
      },
      {
        id: 'intro',
        group: 'nav',
        label: () => t('nav.intro'),
        alias: 'whoami',
        run: () => this.go('#intro'),
      },
      {
        id: 'stack',
        group: 'nav',
        label: () => t('rail.stack'),
        alias: 'stack',
        techs: SKILL_FAMILIES.flatMap((family) =>
          family.skills.map((skill) => skill.name)
        ),
        run: () => this.go('#stack'),
      },
      {
        id: 'freelance',
        group: 'nav',
        label: () => t('nav.freelance'),
        alias: 'services',
        run: () => this.go('#freelance'),
      },
      {
        id: 'projects',
        group: 'nav',
        label: () => t('nav.projects'),
        alias: 'ls projects',
        run: () => this.go('#projects'),
      },
      {
        id: 'opensource',
        group: 'nav',
        label: () => t('rail.opensource'),
        alias: 'git bisect',
        run: () => this.go('#opensource'),
      },
      {
        id: 'contact',
        group: 'nav',
        label: () => t('nav.contact'),
        alias: 'mail',
        run: () => this.go('#contact'),
      },
    ];

    const projects: Command[] = PROJECTS.map((p) => ({
      id: 'project-' + p.id,
      group: 'projects',
      label: () => p.name,
      techs: p.stack,
      run: () => this.go('#' + p.id),
    }));
    const studies: Command[] = PUBLIC_STUDIES.map((study) => ({
      id: `study-${study.id}`,
      group: 'projects',
      label: () => study.name,
      techs: study.stack,
      run: () => this.go('#studies'),
    }));

    const actions: Command[] = [
      ...(this.colophon?.available
        ? [
            {
              id: 'colophon',
              group: 'actions' as const,
              label: () => t('palette.colophon'),
              alias: 'cat README',
              run: () => this.colophon?.open(),
            },
          ]
        : []),
      {
        id: 'lang',
        group: 'actions',
        label: () => t('action.lang'),
        run: toggleLocale,
      },
      {
        id: 'cv',
        group: 'actions',
        label: () => t('action.cv'),
        alias: 'open cv.pdf',
        run: () => window.open(t('cv.href'), '_blank', 'noopener'),
      },
      {
        id: 'github',
        group: 'actions',
        label: () => t('action.github'),
        alias: 'git remote',
        run: () =>
          window.open('https://github.com/Addey34', '_blank', 'noopener'),
      },
      {
        id: 'linkedin',
        group: 'actions',
        label: () => t('action.linkedin'),
        run: () =>
          window.open(
            'https://www.linkedin.com/in/adrianguichard/',
            '_blank',
            'noopener'
          ),
      },
      {
        id: 'email',
        group: 'actions',
        label: () => t('action.email'),
        run: () => (window.location.href = `mailto:${CONTACT_EMAIL}`),
      },
      {
        // Mise en page du document : src/styles/print.css.
        id: 'print',
        group: 'actions',
        label: () => t('action.print'),
        alias: 'lpr portfolio.pdf',
        run: () => window.print(),
      },
    ];

    return [...nav, ...projects, ...studies, ...actions];
  }

  private buildDom(): HTMLDivElement {
    const root = document.createElement('div');
    root.className = 'palette';
    root.hidden = true;
    root.innerHTML = `
      <div class="palette__backdrop" data-close></div>
      <div id="command-dialog" class="palette__panel" role="dialog" aria-modal="true">
        <input
          class="palette__input"
          type="text"
          autocomplete="off"
          spellcheck="false"
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
        />
        <ul class="palette__list" id="palette-list" role="listbox"></ul>
      </div>`;
    return root;
  }

  private bind(): void {
    // Raccourci global d'ouverture.
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        this.toggle();
      }
    });
    document.addEventListener('keydown', this.onDocumentKeydown);

    this.root
      .querySelector('[data-close]')
      ?.addEventListener('click', () => this.close());

    this.input.addEventListener('input', () => {
      this.active = 0;
      this.filter();
    });

    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') return this.close();
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        this.move(1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        this.move(-1);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        this.runActive();
      }
    });
  }

  /** Bouton du bandeau ; le raccourci affiché suit le clavier de l'appareil. */
  attachTrigger(el: HTMLElement): void {
    this.trigger = el;
    const hint = el.querySelector('kbd');
    if (hint && /Mac|iPhone|iPad/.test(navigator.platform))
      hint.textContent = '⌘ K';
    el.addEventListener('click', () => this.toggle());
  }

  private toggle(): void {
    if (this.open) this.close();
    else this.show();
  }

  private show(): void {
    this.open = true;
    this.trigger?.setAttribute('aria-expanded', 'true');
    this.lastFocused = document.activeElement as HTMLElement | null;
    this.root.hidden = false;
    this.input.value = '';
    this.active = 0;
    this.filter();
    this.input.focus({ preventScroll: true });
  }

  private close(): void {
    if (!this.open) return;
    this.open = false;
    this.trigger?.setAttribute('aria-expanded', 'false');
    this.root.hidden = true;
    // Un saut natif désynchroniserait l'origine de Lenis avant la commande.
    this.lastFocused?.focus({ preventScroll: true });
  }

  private syncLocale(): void {
    const panel = this.root.querySelector<HTMLElement>('.palette__panel');
    panel?.setAttribute('aria-label', t('palette.hint'));
    this.input.placeholder = t('palette.placeholder');
    this.input.setAttribute('aria-label', t('palette.placeholder'));
    if (this.open) this.filter();
  }

  private filter(): void {
    const query = plain(this.input.value.trim());
    const found = new Map<Command, string | undefined>();
    for (const command of this.commands) {
      const named = [command.label(), command.alias ?? ''].some((text) =>
        plain(text).includes(query)
      );
      const tech = named
        ? undefined
        : command.techs?.find((name) => plain(name).includes(query));
      if (named || tech) found.set(command, tech);
    }
    this.filtered = [...found.keys()];
    this.renderList(found);
  }

  /** `techs` : pour chaque entrée, la technologie qui l'a fait ressortir. */
  private renderList(techs: ReadonlyMap<Command, string | undefined>): void {
    const labels: Record<Command['group'], string> = {
      nav: t('palette.group.nav'),
      projects: t('palette.group.projects'),
      actions: t('palette.group.actions'),
    };

    if (this.filtered.length === 0) {
      this.input.removeAttribute('aria-activedescendant');
      this.list.innerHTML = `<li class="palette__empty">${t('palette.empty')}</li>`;
      return;
    }

    this.list.innerHTML = '';
    let lastGroup = '';
    this.filtered.forEach((cmd, i) => {
      if (cmd.group !== lastGroup) {
        lastGroup = cmd.group;
        const head = document.createElement('li');
        head.className = 'palette__group';
        head.textContent = labels[cmd.group];
        head.setAttribute('aria-hidden', 'true');
        this.list.appendChild(head);
      }
      const li = document.createElement('li');
      li.className = 'palette__item';
      li.id = 'palette-option-' + i;
      li.tabIndex = -1;
      li.textContent = cmd.label();
      const tech = techs.get(cmd);
      if (tech) {
        const reason = document.createElement('span');
        reason.className = 'palette__tech';
        reason.textContent = tech;
        li.append(' ', reason);
      } else if (cmd.alias) {
        const alias = document.createElement('code');
        alias.className = 'palette__alias';
        alias.textContent = cmd.alias;
        alias.setAttribute('aria-hidden', 'true');
        li.append(alias);
      }
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === this.active));
      if (i === this.active) li.classList.add('is-active');
      li.addEventListener('mousemove', () => {
        this.active = i;
        this.syncActive();
      });
      li.addEventListener('click', () => {
        this.active = i;
        this.runActive();
      });
      this.list.appendChild(li);
    });
    this.syncActive();
  }

  private move(delta: number): void {
    const n = this.filtered.length;
    if (n === 0) return;
    this.active = (this.active + delta + n) % n;
    this.syncActive();
  }

  private syncActive(): void {
    const items = this.list.querySelectorAll<HTMLElement>('.palette__item');
    items.forEach((el, i) => {
      const on = i === this.active;
      el.classList.toggle('is-active', on);
      el.setAttribute('aria-selected', String(on));
      if (on) {
        this.input.setAttribute('aria-activedescendant', el.id);
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  }

  private runActive(): void {
    const cmd = this.filtered[this.active];
    if (!cmd) return;
    this.close();
    cmd.run();
  }

  private go(hash: string): void {
    travel(this.scroll, hash);
  }
}
