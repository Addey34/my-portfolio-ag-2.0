import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SmoothScroll } from '@/core/SmoothScroll';
import { initPrinting } from '@/core/printing';
import { ScrollChoreographer } from '@/core/ScrollChoreographer';
import { initHero } from '@/core/heroAnim';
import { initHeroLight } from '@/core/heroLight';
import { holdArrival, preserveReading } from '@/core/readingPosition';
import { initReveals } from '@/core/reveals';
import { initScrollScenes } from '@/core/scrollScenes';
import { SectionTransitions } from '@/core/sectionTransitions';
import { firstPaint, nextFrame, nextTask } from '@/core/turns';
import { VisualDirector } from '@/visual/VisualDirector';
import { bindCatalog } from '@/content/renderProjects';
import { initI18n, initLocaleNavigation, initLocaleToggle } from '@/i18n';
import { initBootLoader } from '@/ui/BootLoader';
import { CommandPalette } from '@/ui/CommandPalette';
import { initContactEmail, initContactForm } from '@/ui/ContactForm';
import { ControlPanel } from '@/ui/ControlPanel';
import { Colophon } from '@/ui/Colophon';
import { SectionRail } from '@/ui/SectionRail';
import { initFolio } from '@/ui/Folio';
import { initObjectExploration } from '@/ui/ObjectExploration';

/** Indications du navigateur sur l'appareil ; absentes hors Chromium. */
type DeviceHints = Navigator & {
  connection?: { saveData?: boolean };
  deviceMemory?: number;
};

/**
 * Exécute `task` quand le navigateur est disponible (ou après `patience` ms au plus).
 * Ce n'est pas une boucle d'animation : l'horloge unique reste le ticker GSAP.
 */
function whenIdle(task: () => void, patience: number): void {
  if ('requestIdleCallback' in window)
    window.requestIdleCallback(task, { timeout: patience });
  else setTimeout(task, 200);
}

/** Les volets natifs changent la hauteur de la page : les repères se remesurent. */
function initDisclosureRefresh(): void {
  document.querySelectorAll('details').forEach((details) => {
    details.addEventListener('toggle', () => {
      gsap.delayedCall(0.05, () => ScrollTrigger.refresh());
    });
  });
}

/**
 * Les polices et les volets changent la hauteur du récit sans redimensionnement :
 * les repères se remesurent, mais seulement si la hauteur a vraiment changé.
 */
function followStorySize(root: HTMLElement): () => void {
  let measured = 0;
  const remember = () => (measured = root.offsetHeight);
  ScrollTrigger.addEventListener('refresh', remember);
  const size = new ResizeObserver(() => {
    if (root.offsetHeight !== measured) ScrollTrigger.refresh(true);
  });
  size.observe(root);
  return () => {
    size.disconnect();
    ScrollTrigger.removeEventListener('refresh', remember);
  };
}

/**
 * Branche le monde 3D quand le décor est voulu ; main.ts en a déjà demandé le
 * téléchargement. Renvoie la commande qui l'active ou le met en pause.
 */
function initWorld(
  canvas: HTMLCanvasElement,
  visual: VisualDirector,
  scroll: SmoothScroll,
  { saveData, ready }: { saveData: boolean; ready: () => void }
): (enabled: boolean) => void {
  const page = document.documentElement;
  let enabled = false;
  let started = false;
  // Les bandes réservées aux sculptures n'existent qu'avec elles.
  const reserve = (on: boolean) => {
    if (page.hasAttribute('data-journey') !== on)
      preserveReading(scroll, () => page.toggleAttribute('data-journey', on));
  };
  const abandon = () => {
    canvas.hidden = true;
    reserve(false);
    ready();
  };
  const load = async () => {
    // La page se dessine d'abord ; lire le module et construire la scène suivent.
    await Promise.all([firstPaint(), nextFrame()]);
    if (!enabled || started) return;
    started = true;
    try {
      const { StoryWorld3D } = await import('@/visual/StoryWorld3D');
      await nextTask();
      visual.attachField(new StoryWorld3D(canvas, { saveData }));
      // Un contexte graphique indisponible masque la toile sans lever d'erreur.
      if (canvas.hidden) abandon();
    } catch {
      // Une erreur de chargement laisse le récit HTML complet.
      abandon();
    }
  };
  return (next) => {
    enabled = next;
    canvas.toggleAttribute('data-paused', !enabled);
    if (!canvas.hidden) reserve(enabled);
    if (!enabled) ready();
    else if (!started) void load();
  };
}

/**
 * Racine de composition. Ordre : contenu → i18n → smooth-scroll → décor →
 * reveals → UI → boucle maîtresse. Tout ce qui doit tourner par frame passe par
 * le ticker GSAP, jamais par un requestAnimationFrame séparé : une seule horloge
 * pour scroll, animations et sculptures = pas de désynchronisation ni
 * de jank en scroll rapide.
 */
function boot(): void {
  const root = document.getElementById('scroll-root');
  const canvas = document.getElementById(
    'world-3d'
  ) as HTMLCanvasElement | null;

  // 1. Contenu et langue courante.
  bindCatalog();
  initI18n();
  initDisclosureRefresh();
  initContactEmail();
  initFolio();
  initPrinting();
  const colophon = new Colophon();
  const langBtn = document.getElementById('lang-toggle');
  if (langBtn) initLocaleToggle(langBtn);

  // 2. Scroll lissé (installe Lenis sur le ticker GSAP, sauf reduced-motion).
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
  // Les chapitres s'aimantent quand le scroll se pose à proximité, jamais pendant le geste.
  const choreographer = new ScrollChoreographer(scroll);
  initHero(scroll);
  initHeroLight();

  // 3. État visuel du récit et vue 3D ouverte par le visiteur.
  const visual = new VisualDirector();
  const { connection, deviceMemory = 8 } = navigator as DeviceHints;
  const saveData = !!connection?.saveData;
  // Ailleurs, la définition suit la cadence réellement mesurée (voir FrameGovernor).
  visual.setLiteMode(
    saveData || deviceMemory <= 2 || navigator.hardwareConcurrency <= 2
  );
  const stopObjectExploration = initObjectExploration(visual);
  // À l'ouverture, arrêter une aimantation engagée sans suspendre le défilement.
  const hold = (event: Event) => {
    const { detail } = event as CustomEvent<number | undefined>;
    scroll.scrollTo(detail ?? window.scrollY, 0, { immediate: true });
  };
  window.addEventListener('lens-open', hold);

  // 4. L'écran d'attente ne sert qu'à l'accueil (main.ts) : un chapitre ouvert
  // par son lien, ou une page affichée après trop d'attente, se lit déjà.
  if (root) holdArrival(scroll, root);
  const isRead = document.documentElement.dataset.opening !== 'home';
  if (isRead) document.getElementById('boot-loader')?.remove();
  const dismissLoader = initBootLoader(!!canvas);
  const setWorld =
    canvas &&
    initWorld(canvas, visual, scroll, { saveData, ready: dismissLoader });

  // 5. Reveals, parallaxe du héros et passages entre les actes.
  initReveals(isRead);
  initScrollScenes();
  const transitions = new SectionTransitions();
  const stopStorySize = root ? followStorySize(root) : undefined;

  // 6. Réglages visuels (⚙), navigation et palette (Ctrl/⌘+K).
  const controls = new ControlPanel({
    visual,
    transitions,
    onBackgroundChange: (enabled) => setWorld?.(enabled),
  });
  const controlsBtn = document.getElementById('controls-open');
  if (controlsBtn) controls.attachTrigger(controlsBtn);
  const rail = new SectionRail(scroll, visual);
  whenIdle(() => {
    const palette = new CommandPalette(scroll, colophon);
    const paletteBtn = document.getElementById('palette-open');
    if (paletteBtn) palette.attachTrigger(paletteBtn);
  }, 1200);

  // 7. Boucle maîtresse : tout le rendu par frame, sur le MÊME ticker que le scroll.
  gsap.ticker.add(() => {
    const now = performance.now();
    visual.render(now);
    if (!visual.getState().exploration.kind && !rail.isOpen)
      choreographer.update(now);
  });
  // Sonde de cadence, absente du site publié : ajouter ?fps à l'adresse.
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('fps'))
    void import('@/utils/FPSCounter').then((probe) => probe.mountFPSCounter());

  // Un mailto peut déclencher beforeunload sans quitter la page.
  // Une page en cache de navigation doit aussi conserver sa scène et ses commandes.
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    stopStorySize?.();
    scroll.destroy();
    transitions.destroy();
    choreographer.destroy();
    stopObjectExploration();
    visual.destroy();
    rail.destroy();
  });
}

/** Anime la page. En cas d'échec, le contenu statique complet est restauré. */
export function start(): void {
  const page = document.documentElement;
  const staticMarkup = document.body.innerHTML;
  try {
    page.classList.replace('no-js', 'js');
    boot();
  } catch (error) {
    document.body.innerHTML = staticMarkup;
    // Le balisage restauré contient l'écran d'attente : sans démarrage, plus
    // rien ne le retirerait. Le contenu statique doit rester seul à l'écran.
    document.getElementById('boot-loader')?.remove();
    page.removeAttribute('data-journey');
    page.classList.replace('js', 'no-js');
    console.error('Échec du démarrage du portfolio :', error);
  }
}
