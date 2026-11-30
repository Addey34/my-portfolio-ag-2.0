export type CinematicHandoff = 'selection-galaxy' | 'studies-contact';

const unit = (value: number): number => Math.max(0, Math.min(1, value));
const ease = (value: number): number => {
  const t = unit(value);
  return t * t * (3 - 2 * t);
};

/** Sur mobile, le dossier sortant libère d'abord la fenêtre de sculpture. */
export function handoffProgress(
  kind: CinematicHandoff,
  progress: number,
  compact: boolean
): number {
  return unit(
    kind === 'studies-contact' && compact ? (progress - 0.45) / 0.55 : progress
  );
}

export interface HandoffFrame {
  out: number;
  incoming: number;
  arc: number;
  spread: number;
  fold: number;
}

/** Le scroll détermine entièrement la pose : aucun état temporel à rattraper. */
export function writeHandoff(
  frame: HandoffFrame,
  kind: CinematicHandoff,
  progress: number,
  index: number
): void {
  const p = unit(progress);
  const delay = kind === 'selection-galaxy' ? index * 0.055 : index * 0.035;
  frame.out = ease((p - 0.08 - delay) / (0.68 - delay));
  frame.incoming = ease((p - 0.2 - delay) / (0.8 - delay));
  frame.arc = Math.sin(Math.PI * frame.out);
  frame.spread = Math.sin(Math.PI * frame.incoming);
  frame.fold = 1 - frame.incoming;
}

/** Le relais reste visible sur une vraie plage, pas seulement au point de permutation. */
export function handoffVisibility(progress: number, incoming: boolean): number {
  return incoming
    ? ease((progress - 0.12) / 0.58)
    : 1 - ease((progress - 0.46) / 0.44);
}
