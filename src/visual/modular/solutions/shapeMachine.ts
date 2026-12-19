/**
 * PORT-3D-SOLUTIONS-001-R2 — l'enchaînement des constructions, par intention.
 *
 * Machine d'état pure, pilotée par le temps écoulé : sur un choix du visiteur,
 * le constructeur défait ce qu'il a fait (la matière retourne au magasin, à
 * l'envers de la construction), échange la matière, puis construit la nouvelle
 * réalisation. Un nouveau choix en cours de route réoriente aussitôt : aucune
 * file d'animations obsolètes, on repart de l'avancement courant. Le visiteur
 * peut passer directement à l'état final, ou rejouer. Rien ne démarre seul.
 */
export interface ShapeState {
  a: number;
  b: number;
  k: number;
  wa: number;
  wb: number;
}

export interface Machine {
  state: ShapeState;
  /** Prestation voulue. */
  goal: number;
  /** Rejeu volontaire de la prestation affichée. */
  rebuild: boolean;
  /** Accès direct à l'état final : tout s'accélère jusqu'à la pose finale. */
  skip: boolean;
}

/** Échange de la matière du magasin (ms). */
export const SWAP_MS = 450;
/** Retour de la matière au magasin, de la réalisation terminée à zéro (ms). */
export const RETRACT_MS = 1500;
/** Durée de l'accès direct à l'état final, depuis zéro (ms). */
export const SKIP_MS = 900;
/** Avancement de la Stack à partir duquel la construction peut commencer. */
export const READY_BUILD = 0.98;

export const newMachine = (): Machine => ({
  state: { a: 0, b: 0, k: 0, wa: 0, wb: 0 },
  goal: 0,
  rebuild: false,
  skip: false,
});

/** Vrai tant que le constructeur travaille ou se réoriente (une construction ou un repli est en cours). */
export function isBusy(m: Machine, build: number): boolean {
  const s = m.state;
  if (build < READY_BUILD) return false;
  return s.a !== s.b || s.k > 0 || m.goal !== s.a || m.rebuild || s.wa < 1;
}

/** Demande d'une prestation : `replay` rejoue la prestation affichée, `index` hors bornes est ramené dans [0, count). */
export function choose(
  m: Machine,
  index: number,
  replay: boolean,
  count = 4
): void {
  const goal = ((Math.round(index) % count) + count) % count;
  if (goal !== m.goal) m.skip = false;
  m.goal = goal;
  if (replay) {
    m.rebuild = true;
    m.skip = false;
  }
}

/** Passe directement à l'état final de la prestation voulue. */
export function finish(m: Machine): void {
  m.skip = true;
}

/**
 * Avance la machine de `dt` ms. `build` est l'avancement de la Stack vers
 * Solutions ; `duration(i)` la durée de construction de la prestation i.
 */
export function step(
  m: Machine,
  dt: number,
  animated: boolean,
  build: number,
  duration: (index: number) => number
): void {
  const s = m.state;
  if (!animated) {
    // Mouvement réduit : la prestation voulue est montrée terminée, sans transition.
    s.a = s.b = m.goal;
    s.k = 0;
    s.wa = s.wb = 1;
    m.rebuild = false;
    m.skip = false;
    return;
  }
  const quick = m.skip;
  if (s.a !== s.b || s.k > 0) {
    // Échange de la matière du magasin : bref, le constructeur reste en place.
    s.wa = 0;
    s.wb = 0;
    s.k = Math.min(1, s.k + dt / (quick ? SWAP_MS * 0.35 : SWAP_MS));
    if (s.k >= 1) {
      s.a = s.b;
      s.k = 0;
    }
    return;
  }
  if (m.goal !== s.a || m.rebuild || build < READY_BUILD) {
    // Retour de la matière au magasin, à l'envers de la construction.
    s.wa = Math.max(0, s.wa - dt / (quick ? RETRACT_MS * 0.35 : RETRACT_MS));
    s.wb = s.wa;
    if (s.wa <= 0) {
      if (build >= READY_BUILD) {
        m.rebuild = false;
        if (m.goal !== s.a) {
          s.b = m.goal;
          s.wb = 0;
          s.k = 0.0001;
        }
      } else if (m.goal !== s.a && build <= 0) {
        // R11 : la réalisation ne change d'un coup que tant que rien ne vole (Stack intacte) ; dès que la
        // matière arrive, le choix attend l'échange sur place, sinon ses cubes en vol sauteraient de cible.
        s.a = s.b = m.goal;
      }
    }
    return;
  }
  const rate = quick
    ? Math.max(1 / duration(s.a), 1 / SKIP_MS)
    : 1 / duration(s.a);
  s.wa = Math.min(1, s.wa + dt * rate);
  s.wb = s.wa;
  if (s.wa >= 1) m.skip = false;
}
