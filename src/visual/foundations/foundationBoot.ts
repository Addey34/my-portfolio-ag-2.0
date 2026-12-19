/**
 * Exploration PORT-3D-FOUNDATIONS-001 — point d'entrée léger, sans Three.js.
 *
 * Le paramètre d'URL `?fondation=a|b|c|final` choisit l'environnement du monde
 * 3D. Sans paramètre, le portfolio reste strictement celui du candidat FINAL :
 * aucun style n'est injecté et aucun écouteur n'est posé.
 */

import { gsap } from 'gsap';
import { readHeroMode } from '@/visual/hero/heroBoot';

export type FoundationMode = 'final' | 'a' | 'b' | 'c';

/** Diagnostic lu par le comparateur : cadence réelle et coût de rendu. */
export interface FoundationDiagnostics {
  mode: FoundationMode;
  fps: number;
  frameMs: number;
  /** Commandes du Hero contemporain (PORT-3D-HERO-001), si actif. */
  hero?: {
    replay(): void;
    freeze(value: number | null): void;
    progress(): number;
    view(value: { yaw: number; pitch: number; zoom: number } | null): void;
    /** Parcours modulaire (PORT-3D-MODULAR-001) : fige l'avancement, 0 Hero, 1 Approche, 2 Stack. */
    journey?(value: number | null): void;
    /** Ancrage au sol (PORT-3D-GROUNDING-001) : enfoncement corrigé (unités du groupe), relèvement monde et plan visé. */
    ground?(): { dip: number; lift: number; floor: number };
    /** Cadre écran (px) de la matière : la mise en page ne doit pas le faire chevaucher le texte. */
    box?(): { left: number; right: number; top: number; bottom: number };
    state?(): {
      journey: number;
      exit: number;
      leave?: number;
      open: number;
      focus?: readonly number[];
    };
    /** Sélection (PORT-3D-SELECTION-001) : fige formation, départ et mise en avant ; `null` rend la main. */
    selection?(
      value: {
        exit?: number;
        leave?: number;
        focus?: number;
        project?: number;
      } | null
    ): void;
  };
  /** Hauteur monde du plan du sol du studio (null quand le studio est effacé). */
  floor?: () => number | null;
  stats: () => {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
    pixelRatio: number;
  } | null;
}

declare global {
  interface Window {
    __fondation?: FoundationDiagnostics;
  }
}

export function readFoundationMode(search: string = ''): FoundationMode | null {
  const value = new URLSearchParams(search).get('fondation');
  // Le Hero contemporain vit toujours dans le studio de la fondation A.
  if (value === null) return readHeroMode(search) ? 'a' : null;
  const mode = value.toLowerCase();
  return mode === 'a' || mode === 'b' || mode === 'c' ? mode : 'final';
}

interface GotoMessage {
  type:
    | 'fondation-goto'
    | 'fondation-hero-replay'
    | 'fondation-hero-view'
    | 'fondation-hero-freeze'
    | 'fondation-journey';
  /** Valeur figée (messages `fondation-hero-freeze` et `fondation-journey`), `null` rend la main. */
  value?: number | null;
  /** Vue détaillée du Hero (message `fondation-hero-view`). */
  view?: { yaw: number; pitch: number; zoom: number } | null;
  /** Identifiant de section (ex. `galaxy`). */
  id?: string;
  /** Décalage en pixels CSS depuis le haut de la section. */
  offset?: number;
  /** Défilement absolu (prioritaire sur `id`). */
  y?: number;
  /** Avec `id` : fraction du trajet entre le haut de page et la section (0 à 1). */
  ratio?: number;
}

function isGoto(data: unknown): data is GotoMessage {
  return (
    typeof data === 'object' &&
    data !== null &&
    ((data as { type?: unknown }).type === 'fondation-goto' ||
      (data as { type?: unknown }).type === 'fondation-hero-replay' ||
      (data as { type?: unknown }).type === 'fondation-hero-view' ||
      (data as { type?: unknown }).type === 'fondation-hero-freeze' ||
      (data as { type?: unknown }).type === 'fondation-journey')
  );
}

/** À appeler tout en haut de main.ts, avant la création des ScrollTrigger. */
export function bootFoundation(): FoundationMode | null {
  const mode = readFoundationMode();
  if (!mode) return null;
  document.documentElement.dataset.fondation = mode;
  const hero = readHeroMode();
  if (hero) document.documentElement.dataset.hero = hero;
  // Cadence mesurée sur le ticker GSAP unique : aucune boucle supplémentaire.
  const diagnostics: FoundationDiagnostics = {
    mode,
    fps: 0,
    frameMs: 0,
    stats: () => null,
  };
  window.__fondation = diagnostics;
  let last = 0;
  let frames = 0;
  let elapsed = 0;
  gsap.ticker.add((time) => {
    if (last) {
      elapsed += time - last;
      frames += 1;
      if (elapsed >= 1) {
        diagnostics.fps = frames / elapsed;
        diagnostics.frameMs = (elapsed / frames) * 1000;
        frames = 0;
        elapsed = 0;
      }
    }
    last = time;
  });
  // Le comparateur pilote chaque cadre : défilement direct, sans écouteur scroll.
  if (!import.meta.env.DEV || location.pathname !== '/comparateur') return mode;
  window.addEventListener('message', (event) => {
    if (event.origin !== window.location.origin || !isGoto(event.data)) return;
    if (event.data.type === 'fondation-hero-replay') {
      window.__fondation?.hero?.replay();
      return;
    }
    if (event.data.type === 'fondation-hero-freeze') {
      window.__fondation?.hero?.freeze(event.data.value ?? null);
      return;
    }
    if (event.data.type === 'fondation-journey') {
      window.__fondation?.hero?.journey?.(event.data.value ?? null);
      return;
    }
    if (event.data.type === 'fondation-hero-view') {
      window.__fondation?.hero?.view(event.data.view ?? null);
      return;
    }
    const { id, offset = 0, y, ratio } = event.data;
    let target = y;
    if (target === undefined && id) {
      const element = document.getElementById(id);
      if (!element) return;
      const top = element.getBoundingClientRect().top + window.scrollY;
      target =
        ratio === undefined
          ? top + offset
          : ratio * Math.max(0, top - 0.1 * window.innerHeight);
    }
    if (target !== undefined)
      window.scrollTo({ top: Math.max(0, target), behavior: 'instant' });
  });
  return mode;
}
