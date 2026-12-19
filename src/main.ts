import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SmoothScroll } from '@/core/SmoothScroll';
import { ScrollChoreographer } from '@/core/ScrollChoreographer';
import { prefersReducedMotion } from '@/core/motion';
import { initHero } from '@/core/heroAnim';
import {
  readStudioReflection,
  studioTransferFits,
} from '@/visual/studioReflection';
import { initHeroLight } from '@/core/heroLight';
import { initReveals } from '@/core/reveals';
import { initScrollScenes } from '@/core/scrollScenes';
import { SectionTransitions } from '@/core/sectionTransitions';
import { VisualDirector } from '@/visual/VisualDirector';
import { bootFoundation } from '@/visual/foundations/foundationBoot';
import type { SceneLab } from '@/visual/SceneLab';
import { FPSCounter } from '@/utils/FPSCounter';
import { bindCatalog } from '@/content/renderProjects';
import { initI18n, initLocaleNavigation, initLocaleToggle, t } from '@/i18n';
import { CommandPalette } from '@/ui/CommandPalette';
import { ControlPanel } from '@/ui/ControlPanel';
import { Colophon } from '@/ui/Colophon';
import { SectionRail } from '@/ui/SectionRail';
import { initFolio } from '@/ui/Folio';
import { initObjectExploration } from '@/ui/ObjectExploration';
import { CONTACT_EMAIL } from '@/content/contact';

/**
 * Racine de composition. Ordre : contenu → i18n → smooth-scroll → décors →
 * reveals → UI → boucle maîtresse. Tout ce qui doit tourner par frame passe par
 * le ticker GSAP, jamais par un requestAnimationFrame séparé : une seule horloge
 * pour scroll, animations et chapitres = pas de désynchronisation ni
 * de jank en scroll rapide.
 */
function initContactForm(scroll: SmoothScroll): void {
  const form = document.getElementById('contact-form');
  if (!(form instanceof HTMLFormElement)) return;

  const fields = form.querySelector('fieldset');
  const nameInput = form.querySelector('#contact-name');
  const emailInput = form.querySelector('#contact-email');
  const messageInput = form.querySelector('#contact-message');
  if (
    !(fields instanceof HTMLFieldSetElement) ||
    !(nameInput instanceof HTMLInputElement) ||
    !(emailInput instanceof HTMLInputElement) ||
    !(messageInput instanceof HTMLTextAreaElement)
  )
    return;

  const draft = form.closest('details');
  const toggle = draft?.querySelector('summary');
  const paper = toggle?.querySelector<HTMLElement>('.contact__paper');
  const label = toggle?.querySelector<HTMLElement>('.contact__form-open');
  const title = draft?.querySelector<HTMLElement>('.contact__draft-title');
  const letter = draft?.closest('.contact__letter');
  const intro = letter?.querySelector('.contact__intro');
  const around = Array.from(
    letter?.querySelectorAll<HTMLElement>(
      '.contact__intro, .contact__footer'
    ) ?? []
  );
  let motion: gsap.core.Timeline | undefined;

  const alignIntro = () => {
    if (!intro) return;
    const inset =
      parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) ||
      parseFloat(getComputedStyle(intro).scrollMarginTop);
    scroll.scrollTo(
      Math.round(scrollY + intro.getBoundingClientRect().top - inset),
      0,
      { immediate: true }
    );
  };

  // En accès direct, les bandes 3D mobiles peuvent décaler la lettre après le clic.
  // Cesser de suivre le texte dès le prochain geste de lecture.
  const keepIntroOnLoad = () => {
    if (
      !intro ||
      innerWidth > 980 ||
      document.documentElement.style.getPropertyValue('--journey-pad')
    )
      return;
    const controller = new AbortController();
    const stop = () => controller.abort();
    for (const event of [
      'wheel',
      'touchstart',
      'pointerdown',
      'keydown',
      'pagehide',
    ]) {
      window.addEventListener(event, stop, {
        passive: true,
        signal: controller.signal,
      });
    }
    window.addEventListener(
      'journey-layout',
      () => {
        stop();
        if (!draft?.open) return;
        motion?.progress(1);
        alignIntro();
      },
      { once: true, signal: controller.signal }
    );
  };

  // Mesurer les deux états du même bouton. Seule la surface change d'échelle.
  const expand = (open: boolean) => {
    if (!draft || !toggle || !paper || !label || !title) return;
    const before = paper.getBoundingClientRect();
    const origin = (open ? label : title).getBoundingClientRect();
    const positions = around.map((node) => node.getBoundingClientRect().top);
    motion?.progress(1);
    draft.open = open;
    if (open) keepIntroOnLoad();
    toggle.focus({ preventScroll: true });
    const bounds = draft.getBoundingClientRect();
    // Garder le début de la lettre sous les commandes quand le formulaire grandit.
    if (
      intro &&
      (intro.getBoundingClientRect().top < 65 ||
        (open && bounds.bottom > innerHeight - 22))
    ) {
      alignIntro();
    } else if (!open) {
      toggle.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    }
    const after = paper.getBoundingClientRect();
    if (prefersReducedMotion() || !before.width || !after.width) return;
    const caption = open ? title : label;
    const target = caption.getBoundingClientRect();
    const duration = open ? 0.52 : 0.4;
    motion = gsap.timeline({ defaults: { duration, ease: 'power3.inOut' } });
    motion.fromTo(
      paper,
      {
        x: before.left - after.left,
        y: before.top - after.top,
        scaleX: before.width / after.width,
        scaleY: before.height / after.height,
      },
      { x: 0, y: 0, scaleX: 1, scaleY: 1, clearProps: 'transform' },
      0
    );
    motion.fromTo(
      caption,
      {
        x: origin.left - target.left,
        y: origin.top + origin.height / 2 - target.top - target.height / 2,
      },
      { x: 0, y: 0, clearProps: 'transform' },
      0
    );
    around.forEach((node, i) => {
      motion?.fromTo(
        node,
        { y: positions[i] - node.getBoundingClientRect().top },
        { y: 0, clearProps: 'transform' },
        0
      );
    });
    const items = open
      ? draft.querySelectorAll(
          '.contact__close-icon, .contact__context, .contact__fields > *'
        )
      : toggle.querySelectorAll('.contact__compose-icon');
    motion.fromTo(
      items,
      { opacity: 0, y: open ? 6 : 0 },
      {
        opacity: 1,
        y: 0,
        duration: 0.17,
        ease: 'power2.out',
        stagger: 0.032,
        clearProps: 'transform,opacity',
      },
      duration * 0.7
    );
  };
  toggle?.addEventListener('click', (event) => {
    if (!draft) return;
    event.preventDefault();
    expand(!draft.open);
  });
  draft?.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.isComposing || !draft.open) return;
    event.preventDefault();
    expand(false);
  });

  // La nature de la demande et la prestation précisent l’objet du courriel.
  type Intent = 'mission' | 'role' | 'other';
  let intent: Intent | null = null;
  const intentButtons = Array.from(
    form.querySelectorAll<HTMLButtonElement>('[data-intent]')
  );
  const selectIntent = (next: Intent | null): void => {
    intent = next;
    intentButtons.forEach((button) =>
      button.setAttribute(
        'aria-pressed',
        String(button.dataset.intent === next)
      )
    );
  };
  intentButtons.forEach((button) =>
    button.addEventListener('click', () => {
      const value = button.dataset.intent as Intent;
      selectIntent(intent === value ? null : value);
    })
  );
  // Les appels à l'action des solutions préparent le formulaire avant le défilement.
  document
    .querySelectorAll<HTMLAnchorElement>('[data-contact-intent]')
    .forEach((link) =>
      link.addEventListener('click', () => {
        selectIntent(link.dataset.contactIntent as Intent);
        if (draft) draft.open = true;
      })
    );

  const note = form.querySelector<HTMLElement>('.contact__form-note');
  if (!note) return;
  const status = (key: string) => {
    note.dataset.i18n = key;
    note.textContent = t(key);
  };
  form.addEventListener('input', () => {
    if (!fields.disabled && note.dataset.i18n !== 'contact.privacy')
      status('contact.privacy');
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (fields.disabled || !form.reportValidity()) return;
    const name = nameInput.value.trim();
    const email = emailInput.value.trim();
    const message = messageInput.value.trim();
    if (!name || !message) {
      status('contact.invalid');
      (name ? messageInput : nameInput).focus();
      return;
    }
    const subject = [
      t(intent ? `contact.subject.${intent}` : 'contact.subject'),
      form.dataset.serviceTitle,
    ]
      .filter(Boolean)
      .join(' / ');
    fields.disabled = true;
    status('contact.sending');
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, message, subject }),
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) {
        status(
          response.status === 429
            ? 'contact.limited'
            : response.status === 400
              ? 'contact.invalid'
              : 'contact.failed'
        );
        return;
      }
      const result: unknown = await response.json();
      if (
        !result ||
        typeof result !== 'object' ||
        !('sent' in result) ||
        result.sent !== true
      ) {
        status('contact.failed');
        return;
      }
      form.reset();
      status('contact.sent');
    } catch {
      status('contact.failed');
    } finally {
      fields.disabled = false;
    }
  });
  fields.disabled = false;
}

function initDisclosureRefresh(): void {
  document.querySelectorAll('details').forEach((details) => {
    details.addEventListener('toggle', () => {
      gsap.delayedCall(0.05, () => ScrollTrigger.refresh());
    });
  });
}

/** L’adresse et le lien de messagerie restent indépendants du formulaire. */
function initContactEmail(): void {
  const link = document.querySelector<HTMLAnchorElement>(
    '[data-contact-email]'
  );
  const copy = document.querySelector<HTMLButtonElement>('[data-copy-email]');
  if (link) {
    link.href = `mailto:${CONTACT_EMAIL}`;
    link.textContent = CONTACT_EMAIL;
  }
  let resetCopy = 0;
  copy?.addEventListener('click', async () => {
    let feedback = 'contact.copied';
    try {
      await navigator.clipboard.writeText(CONTACT_EMAIL);
    } catch {
      const selection = window.getSelection();
      if (!link || !selection) return;
      const range = document.createRange();
      range.selectNodeContents(link);
      selection.removeAllRanges();
      selection.addRange(range);
      feedback = 'contact.copy.manual';
    }
    copy.dataset.i18n = feedback;
    copy.textContent = t(feedback);
    window.clearTimeout(resetCopy);
    resetCopy = window.setTimeout(() => {
      copy.dataset.i18n = 'contact.copy';
      copy.textContent = t('contact.copy');
    }, 1800);
  });
}

/**
 * Exécute `task` quand le navigateur est disponible (ou après 1,2 s au plus).
 * Ce n'est pas une boucle d'animation : l'horloge unique reste le ticker GSAP.
 */
function whenIdle(task: () => void): void {
  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(task, { timeout: 1200 });
  } else {
    setTimeout(task, 200);
  }
}

/**
 * Écran d'attente : retiré après préparation initiale du héros (`world-settled`),
 * ou sur demande, après 12 s au plus tard, ou si la 3D est indisponible.
 */
function initBootLoader(hasWorld: boolean): () => void {
  const loader = document.getElementById('boot-loader');
  if (!loader) return () => {};
  const skip = loader.querySelector<HTMLButtonElement>('[data-boot-skip]');
  const focusContent = () =>
    document.querySelector<HTMLAnchorElement>('.hero__cta--primary')?.focus();
  const dismiss = (): void => {
    if (loader.classList.contains('is-done')) return;
    const restoreFocus = loader.contains(document.activeElement);
    loader.classList.add('is-done');
    if (skip) skip.disabled = true;
    if (restoreFocus) focusContent();
    loader.setAttribute('aria-hidden', 'true');
    window.setTimeout(() => loader.remove(), 700);
  };
  // L'accès au HTML ne supprime ni la préparation 3D, ni sa fermeture automatique.
  if (skip) {
    skip.disabled = false;
    skip.addEventListener(
      'click',
      () => {
        dismiss();
        focusContent();
      },
      { once: true }
    );
  }
  if (!hasWorld) {
    dismiss();
    return dismiss;
  }
  // On attend la fin du chargement de fond (objets analysés, shaders et pièces
  // amorcés) : c'est lui qui faisait saccader les premières secondes de défilement.
  const earlyBootExperiment =
    (import.meta.env.DEV || import.meta.env.MODE === 'startup-experiment') &&
    new URLSearchParams(window.location.search).has('early-boot');
  window.addEventListener(
    earlyBootExperiment ? 'world-ready' : 'world-settled',
    dismiss,
    { once: true }
  );
  window.setTimeout(dismiss, 12000);
  return dismiss;
}

function createFpsProbe(): FPSCounter {
  const el = document.createElement('div');
  el.className = 'fps';
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  return new FPSCounter(el);
}

function boot(): void {
  // Exploration des fondations : sans ?fondation=, ne fait strictement rien.
  bootFoundation();
  bindCatalog();

  // 2. i18n : applique la langue courante à tout le DOM (statique + dynamique).
  initI18n();
  initDisclosureRefresh();
  initContactEmail();
  initFolio();
  const colophon = new Colophon();
  const langBtn = document.getElementById('lang-toggle');
  if (langBtn) initLocaleToggle(langBtn);

  // 3. Scroll lissé (installe Lenis sur le ticker GSAP, sauf reduced-motion).
  const scroll = new SmoothScroll();
  initContactForm(scroll);
  initLocaleNavigation(({ id, fraction }) => {
    ScrollTrigger.refresh();
    const section = document.getElementById(id);
    if (!section) return;
    const position =
      window.scrollY +
      section.getBoundingClientRect().top +
      fraction * section.offsetHeight;
    scroll.scrollTo(position, 0, { immediate: true });
    ScrollTrigger.update();
  });

  // 3a. Diaporama intelligent : les chapitres s'aimantent quand le scroll se
  // pose à proximité — jamais pendant que l'utilisateur bouge.
  const choreographer = new ScrollChoreographer(scroll);

  // 3b. Animation inaugurale du héros (split-text + badges + CTAs).
  initHero(scroll);
  initHeroLight();

  // 4. Monde 3D continu, piloté par l'état visuel du récit.
  const canvas = document.getElementById(
    'world-3d'
  ) as HTMLCanvasElement | null;
  const visual = new VisualDirector();
  const stopObjectExploration = initObjectExploration(visual);
  const settleTrio = () =>
    scroll.scrollTo(window.scrollY, 0, { immediate: true });
  window.addEventListener('trio-focus', settleTrio);
  let wasExploring = false;
  const stopExplorationScroll = visual.onExplorationChange(() => {
    const active = !!visual.getState().exploration?.kind;
    // Arrêter une aimantation déjà engagée, sans suspendre le scroll volontaire.
    if (active && !wasExploring)
      scroll.scrollTo(window.scrollY, 0, { immediate: true });
    wasExploring = active;
  });
  // Sur petit écran, les dossiers opaques passent devant le décor pendant la lecture.
  const storyRoot = document.getElementById('scroll-root');
  const stopStudyComposition = visual.onSceneChange((scene) => {
    storyRoot?.classList.toggle('is-reading-studies', scene === 'studies');
  });
  // Diagnostic mécanique du constructeur : développement local uniquement, absent du bundle de production.
  if (import.meta.env.DEV && location.pathname === '/comparateur') {
    void import('@/visual/modular/solutions/diag/mode').then((mode) =>
      mode.installMecaniqueDiagnostics()
    );
  }
  let sceneLab: SceneLab | null = null;
  if (
    import.meta.env.DEV &&
    location.pathname === '/comparateur' &&
    new URLSearchParams(window.location.search).has('scene-lab')
  ) {
    void import('@/visual/SceneLab').then(({ SceneLab }) => {
      sceneLab = new SceneLab(scroll, visual);
    });
  }
  const connection = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  const liteMode = Boolean(
    connection?.saveData ||
    (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) ||
    window.innerWidth < 480
  );
  visual.setLiteMode(liteMode);
  document.documentElement.classList.toggle('lite-mode', liteMode);

  // Le contenu, les ancres et les contrôles démarrent avant le téléchargement
  // de Three.js. Le monde rejoint ensuite l'état visuel courant, même si le
  // visiteur a déjà navigué ou modifié ses préférences.
  const deepEntry = document.getElementById(location.hash.slice(1));
  // L'ancre native peut être résolue avant les polices et les bandes du parcours.
  // Une navigation historique ou le moindre geste du visiteur reste prioritaire.
  const arrival = new AbortController();
  let trackFragment: (() => void) | undefined;
  let readingMarker: { element: Element; top: number } | undefined;
  const rememberReadingPosition = () => {
    if (
      readingMarker ||
      arrival.signal.aborted ||
      !deepEntry?.matches('.chapter')
    )
      return;
    if (deepEntry.getBoundingClientRect().top >= -2) return;
    for (const element of deepEntry.querySelectorAll('a, button, h2, p')) {
      const { top, bottom } = element.getBoundingClientRect();
      if (top >= 0 && bottom <= innerHeight && bottom > top) {
        readingMarker = { element, top };
        break;
      }
    }
  };
  const navigation = performance.getEntriesByType('navigation')[0] as
    PerformanceNavigationTiming | undefined;
  // Le studio décale les sections précédentes même sur grand écran.
  // Une lecture déjà engagée à l'intérieur du chapitre reste prioritaire.
  // En portrait, réserver la bande de la sculpture avant la première lecture.
  // Les volets repliés raccourcissent les fiches après le saut natif.
  // MagNotes suit Ludora : la bande des sculptures précédentes s'allonge après le saut.
  const directChapter =
    innerWidth > 980 &&
    navigation?.type === 'navigate' &&
    deepEntry?.matches(
      '.chapter, #freelance, #projects-intro, #studies, .study, #contact'
    );
  const alignedEntry =
    directChapter ||
    deepEntry?.matches('#stack, #galaxy') ||
    (innerWidth <= 980 &&
      navigation?.type === 'navigate' &&
      deepEntry?.matches('#intro, #freelance, #ludora, #magnotes'))
      ? deepEntry
      : null;
  let alignment: AbortController | undefined;
  const alignChapter = (node: HTMLElement) => {
    alignment?.abort();
    const controller = new AbortController();
    alignment = controller;
    const stop = () => controller.abort();
    const restore = () => {
      const top = node.getBoundingClientRect().top;
      if (Math.abs(top) > 1)
        scroll.scrollTo(Math.round(scrollY + top), 0, { immediate: true });
    };
    for (const event of [
      'wheel',
      'touchstart',
      'pointerdown',
      'keydown',
      'hashchange',
      'popstate',
      'pagehide',
    ])
      window.addEventListener(event, stop, {
        passive: true,
        signal: controller.signal,
      });
    // ScrollTrigger remet temporairement le défilement à zéro pour mesurer.
    // Couvrir son rafraîchissement différé sans capturer le geste suivant.
    ScrollTrigger.addEventListener('refresh', restore);
    const release = gsap.delayedCall(0.85, stop);
    controller.signal.addEventListener(
      'abort',
      () => {
        release.kill();
        ScrollTrigger.removeEventListener('refresh', restore);
      },
      { once: true }
    );
    restore();
  };
  const alignEntry = () => {
    if (!alignedEntry || arrival.signal.aborted) return;
    const top = alignedEntry.getBoundingClientRect().top;
    // WebKit peut placer le titre de Ludora en haut en sautant la bande 3D.
    // Ne jamais remonter une fiche dont le titre est déjà passé.
    const title =
      alignedEntry.id === 'ludora'
        ? alignedEntry.querySelector('.chapter__name')
        : null;
    const inBand = title && title.getBoundingClientRect().top >= 0;
    if (
      (top < -2 && !inBand && !directChapter) ||
      (top > innerHeight && navigation?.type !== 'navigate')
    )
      return;
    alignChapter(alignedEntry);
  };
  if (alignedEntry) {
    for (const event of [
      'wheel',
      'touchstart',
      'pointerdown',
      'keydown',
      'hashchange',
      'popstate',
      'pagehide',
    ])
      window.addEventListener(event, () => arrival.abort(), {
        passive: true,
        signal: arrival.signal,
      });
    window.addEventListener('world-ready', alignEntry, {
      once: true,
      signal: arrival.signal,
    });
    window.addEventListener('journey-layout', alignEntry, {
      once: true,
      signal: arrival.signal,
    });
  }
  if (
    !alignedEntry &&
    innerWidth <= 980 &&
    deepEntry?.matches(
      '.chapter, #projects-intro, #studies, #siteguardian, #contact, .offer-card'
    ) &&
    navigation?.type === 'navigate'
  ) {
    const cancel = () => arrival.abort();
    for (const event of [
      'wheel',
      'touchstart',
      'pointerdown',
      'keydown',
      'hashchange',
      'popstate',
      'pagehide',
    ])
      window.addEventListener(event, cancel, {
        passive: true,
        signal: arrival.signal,
      });
    window.addEventListener('journey-before-layout', rememberReadingPosition, {
      once: true,
      signal: arrival.signal,
    });
    window.addEventListener(
      'journey-layout',
      () => {
        // WebKit peut réappliquer le fragment lors d'un changement de feuille
        // de style. Reconnaître uniquement le saut natif vers sa marge exacte
        // depuis l'intérieur de cette fiche, avant toute commande du visiteur.
        if (deepEntry.matches('.chapter')) {
          let previousY = window.scrollY;
          trackFragment = () => {
            const y = window.scrollY;
            if (previousY > y + innerHeight) {
              const rect = deepEntry.getBoundingClientRect();
              const margin =
                parseFloat(getComputedStyle(deepEntry).scrollMarginTop) +
                (parseFloat(
                  getComputedStyle(document.documentElement).scrollPaddingTop
                ) || 0);
              if (
                Math.abs(rect.top - margin) <= 1 &&
                previousY < y + rect.bottom
              ) {
                scroll.scrollTo(previousY, 0, { immediate: true });
                ScrollTrigger.update();
              }
            }
            previousY = window.scrollY;
          };
          arrival.signal.addEventListener(
            'abort',
            () => {
              trackFragment = undefined;
            },
            { once: true }
          );
        }
        if (readingMarker) {
          const { element, top } = readingMarker;
          const delta = element.getBoundingClientRect().top - top;
          scroll.scrollTo(window.scrollY + delta, 0, { immediate: true });
          ScrollTrigger.update();
          return;
        }
        if (!trackFragment) cancel();
        const margin = deepEntry.matches('.offer-card')
          ? 88
          : deepEntry.id === 'siteguardian'
            ? parseFloat(getComputedStyle(deepEntry).scrollMarginTop)
            : 0;
        // Une commande d'accessibilité peut avoir déjà avancé dans la fiche.
        const position = deepEntry.getBoundingClientRect().top;
        if (position < -2 && deepEntry.id !== 'contact') return;
        const top = window.scrollY + position - margin;
        scroll.scrollTo(Math.round(top), 0, { immediate: true });
        ScrollTrigger.update();
      },
      { once: true, signal: arrival.signal }
    );
  }
  /**
   * Garde de lecture pendant l'installation du parcours. Le monde 3D arrive
   * après le contenu et ajoute les bandes des sculptures au-dessus du texte.
   * WebKit n'ancre pas le défilement, et Chrome y renonce quand le rembourrage
   * d'un ancêtre change. Une fois que le visiteur a pris la main, le texte au
   * centre de l'écran reste donc à sa place jusqu'à la fin de l'installation.
   */
  if (storyRoot && typeof ResizeObserver !== 'undefined') {
    let anchor: { element: Element; top: number } | undefined;
    let lastY = Number.NaN;
    const capture = () => {
      lastY = window.scrollY;
      const element = document.elementFromPoint(
        innerWidth / 2,
        innerHeight / 2
      );
      anchor = element?.closest('main')
        ? {
            element,
            top: element.getBoundingClientRect().top + window.scrollY,
          }
        : undefined;
    };
    // Suivi sur l'horloge unique, sans écouteur de défilement.
    const follow = () => {
      if (window.scrollY !== lastY) capture();
    };
    // Avant le premier geste, l'arrivée (ancre, position restaurée) reste maître.
    let touched = false;
    const gestures = new AbortController();
    for (const event of ['wheel', 'touchstart', 'pointerdown', 'keydown'])
      window.addEventListener(
        event,
        () => {
          touched = true;
          gestures.abort();
        },
        { passive: true, signal: gestures.signal }
      );
    const keep = new ResizeObserver(() => {
      // Une glissade de Lenis vise déjà sa destination et la remesure à l'arrivée
      // (SmoothScroll) : un recalage immédiat l'interromprait.
      const gliding = scroll.lenis?.isScrolling === 'smooth';
      if (touched && !gliding && anchor?.element.isConnected) {
        const shift =
          anchor.element.getBoundingClientRect().top +
          window.scrollY -
          anchor.top;
        if (Math.abs(shift) > 1) {
          scroll.scrollTo(Math.round(window.scrollY + shift), 0, {
            immediate: true,
          });
          ScrollTrigger.update();
        }
      }
      capture();
    });
    keep.observe(storyRoot);
    gsap.ticker.add(follow);
    let ended = false;
    const end = () => {
      if (ended) return;
      ended = true;
      keep.disconnect();
      gestures.abort();
      gsap.ticker.remove(follow);
    };
    window.addEventListener('world-settled', () => setTimeout(end, 1500), {
      once: true,
    });
    // Décor désactivé ou indisponible : rien ne s'installera.
    setTimeout(end, 20_000);
  }
  if (deepEntry?.closest('main') && deepEntry.id !== 'top')
    document.getElementById('boot-loader')?.remove();
  const dismissLoader = initBootLoader(Boolean(canvas));
  let backgroundChanged: ((enabled: boolean) => void) | undefined;
  /**
   * Réactiver le décor insère les bandes des sculptures au-dessus de la lecture
   * (surtout en portrait) : sans recalage, la page remonterait de plusieurs
   * chapitres. On retient un repère visible et on le maintient à sa place tant
   * que le visiteur ne reprend pas la main (12 s au plus).
   */
  const holdReading = () => {
    const marker = [
      ...document.querySelectorAll<HTMLElement>(
        'main :is(h2, h3, p, a, button)'
      ),
    ].find((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      return top >= 0 && bottom <= innerHeight && bottom > top;
    });
    if (!marker) return;
    const top = marker.getBoundingClientRect().top;
    const hold = new AbortController();
    const release = () => hold.abort();
    const keys = new Set([
      'ArrowUp',
      'ArrowDown',
      'PageUp',
      'PageDown',
      'Home',
      'End',
      ' ',
    ]);
    window.addEventListener('wheel', release, {
      passive: true,
      signal: hold.signal,
    });
    window.addEventListener('touchmove', release, {
      passive: true,
      signal: hold.signal,
    });
    // Une autre commande (sommaire, lien, palette) reprend la main ; le panneau
    // de réglages, d'où vient la réactivation, peut se refermer sans l'annuler.
    window.addEventListener(
      'pointerdown',
      (event) => {
        if (
          !(event.target as Element | null)?.closest(
            '#visual-controls, #controls-open'
          )
        )
          release();
      },
      { passive: true, signal: hold.signal }
    );
    window.addEventListener('hashchange', release, { signal: hold.signal });
    window.addEventListener(
      'keydown',
      (event) => {
        if (keys.has(event.key)) release();
      },
      { signal: hold.signal }
    );
    const restore = () => {
      const delta = marker.getBoundingClientRect().top - top;
      if (Math.abs(delta) <= 1) return;
      scroll.scrollTo(Math.round(window.scrollY + delta), 0, {
        immediate: true,
      });
      ScrollTrigger.update();
    };
    const size = new ResizeObserver(restore);
    if (storyRoot) size.observe(storyRoot);
    window.addEventListener('journey-layout', restore, { signal: hold.signal });
    hold.signal.addEventListener('abort', () => size.disconnect(), {
      once: true,
    });
    window.setTimeout(release, 12_000);
  };
  if (canvas) {
    let enabled = false;
    let started = false;
    // Le premier appel applique la préférence enregistrée, sans geste du visiteur.
    let configured = false;
    const loadWorld = () => {
      if (!enabled || started) return;
      started = true;
      let atlas: Uint16Array | undefined;
      const read = new AbortController();
      const world = import('@/visual/StoryWorld3D');
      const entry = performance.getEntriesByName(
        import.meta.url,
        'resource'
      )[0] as PerformanceResourceTiming | undefined;
      if (!connection?.saveData && studioTransferFits(entry)) {
        void readStudioReflection(read.signal).then(
          (pixels) => (atlas = pixels)
        );
      }
      void world
        .then(({ StoryWorld3D }) => {
          read.abort();
          // WebKit ne conserve pas le texte visible lors de l'insertion des bandes.
          rememberReadingPosition();
          alignEntry();
          visual.attachField(
            new StoryWorld3D(
              canvas,
              atlas,
              visual.getState().scene,
              connection?.saveData
            )
          );
          // Un contexte indisponible masque le canvas sans lever d'erreur.
          alignEntry();
          if (canvas.hidden) dismissLoader();
        })
        .catch(() => {
          read.abort();
          // Une erreur de chargement laisse le récit HTML utilisable.
          canvas.hidden = true;
          dismissLoader();
        });
    };
    const scheduleWorld = () => {
      if ('requestIdleCallback' in window) {
        window.requestIdleCallback(loadWorld, { timeout: 2500 });
      } else {
        setTimeout(loadWorld, 250);
      }
    };
    backgroundChanged = (next) => {
      if (configured && next && !enabled) holdReading();
      configured = true;
      enabled = next;
      canvas.toggleAttribute('data-paused', !enabled);
      if (!enabled) {
        dismissLoader();
        window.removeEventListener('load', scheduleWorld);
      } else if (!started) {
        if (document.readyState === 'complete') scheduleWorld();
        else window.addEventListener('load', scheduleWorld, { once: true });
      }
    };
  }

  // 6. Reveals + parallaxe du héros.
  initReveals();
  initScrollScenes();
  const transitions = new SectionTransitions();
  // Les polices, les bandes 3D et le repli sans WebGL changent la hauteur
  // du récit après la création des déclencheurs, même sans redimensionnement.
  const storySize = new ResizeObserver(() => ScrollTrigger.refresh(true));
  // Ne recaler qu'une arrivée exacte après rotation, jamais une lecture en cours.
  const alignDuo = (event: Event) => {
    const target = document.getElementById(
      (event as CustomEvent<string>).detail
    );
    if (target) alignChapter(target);
  };
  window.addEventListener('journey-align', alignDuo);
  if (storyRoot) storySize.observe(storyRoot);
  transitions.onModeChange((mode) => visual.setCinematic(mode === 'story'));

  // 8. Panneau de réglages visuels (⚙) : fond, souris, chapitres.
  const controls = new ControlPanel({
    hero: visual,
    onBackgroundChange: (enabled) => backgroundChanged?.(enabled),
    chapters: visual,
    transitions,
  });
  const controlsBtn = document.getElementById('controls-open');
  if (controlsBtn) controls.attachTrigger(controlsBtn);

  // La navigation tactile doit être prête dès que le masque de chargement disparaît.
  const rail = new SectionRail(scroll, visual);

  // Charger la palette au premier temps libre.
  whenIdle(() => {
    // 7. Command palette (Ctrl/⌘+K) + son déclencheur dans le HUD.
    const palette = new CommandPalette(scroll, colophon);
    const paletteBtn = document.getElementById('palette-open');
    if (paletteBtn) palette.attachTrigger(paletteBtn);
  });

  // 10. Boucle maîtresse : tout le rendu par frame, sur le MÊME ticker que le scroll.
  // La sonde FPS n'existe que pour le développeur : ajouter ?fps à l'URL.
  const fps =
    import.meta.env.DEV &&
    location.pathname === '/comparateur' &&
    new URLSearchParams(window.location.search).has('fps')
      ? createFpsProbe()
      : null;
  gsap.ticker.add(() => {
    trackFragment?.();
    const now = performance.now();
    visual.render(now);
    sceneLab?.update(now);
    if (!visual.getState().exploration?.kind && !rail.isOpen)
      choreographer.update(now);
    fps?.tick(now);
  });

  // Un mailto peut déclencher beforeunload sans quitter la page.
  // Une page en cache de navigation doit aussi conserver sa scène et ses commandes.
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    arrival.abort();
    alignment?.abort();
    storySize.disconnect();
    window.removeEventListener('journey-align', alignDuo);
    scroll.destroy();
    transitions.destroy();
    choreographer.destroy();
    stopStudyComposition();
    stopObjectExploration();
    stopExplorationScroll();
    window.removeEventListener('trio-focus', settleTrio);
    visual.destroy();
    sceneLab?.destroy();
    rail.destroy();
  });
}

// En cas d'échec synchrone au démarrage, restaurer le contenu statique complet.
function enhanceDocument(): void {
  const staticMarkup = document.body.innerHTML;
  try {
    if (
      import.meta.env.DEV &&
      new URLSearchParams(window.location.search).has('compact-mobile')
    ) {
      document.documentElement.classList.add('compact-mobile');
    }
    document.documentElement.classList.replace('no-js', 'js');
    boot();
  } catch (error) {
    document.body.innerHTML = staticMarkup;
    // Le balisage restauré contient l'écran d'attente : sans démarrage, plus
    // rien ne le retirerait. Le contenu statique doit rester seul à l'écran.
    document.getElementById('boot-loader')?.remove();
    document.documentElement.classList.remove('compact-mobile');
    document.documentElement.classList.replace('js', 'no-js');
    console.error('Échec du démarrage du portfolio :', error);
  }
}

if (document.readyState === 'loading')
  document.addEventListener('DOMContentLoaded', enhanceDocument, {
    once: true,
  });
else enhanceDocument();
