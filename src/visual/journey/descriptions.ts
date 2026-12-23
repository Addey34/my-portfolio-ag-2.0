import { onLocaleChange, t } from '@/i18n';
import type { PieceId } from './story';

/** Sculptures décrites en texte, pour les lecteurs d'écran. */
const DESCRIBED: readonly PieceId[] = [
  'top',
  'intro',
  'freelance',
  'projects-intro',
  'ludora',
  'magnotes',
  'imagegeneratorlocal',
  'opensource',
];

/** Une pièce peut vivre dans un chapitre qui ne porte pas son nom. */
export const chapterOf = (piece: PieceId): HTMLElement | null =>
  document.getElementById(piece === 'imagegeneratorlocal' ? 'studies' : piece);

/**
 * Descriptions ajoutées avec la scène : elles n'existent que si les sculptures
 * sont réellement affichées. L'horloge y donne l'heure en toutes lettres.
 */
export class SculptureDescriptions {
  private readonly nodes = new Map<PieceId, HTMLElement>();
  private readonly stop: () => void;
  private time = '';

  constructor() {
    for (const piece of DESCRIBED) {
      const chapter = chapterOf(piece);
      if (!chapter) continue;
      const node = document.createElement('span');
      node.className = 'visually-hidden';
      chapter.append(node);
      this.nodes.set(piece, node);
    }
    this.localize();
    this.stop = onLocaleChange(() => this.localize());
  }

  setTime(reading: string): void {
    if (reading === this.time) return;
    this.time = reading;
    const node = this.nodes.get('intro');
    if (node) node.textContent = `${t('sculpture.alt.intro')} ${reading}`;
  }

  dispose(): void {
    this.stop();
    for (const node of this.nodes.values()) node.remove();
  }

  private localize(): void {
    for (const [piece, node] of this.nodes)
      node.textContent = `${t(`sculpture.alt.${piece}`)}${
        piece === 'intro' ? ` ${this.time}` : ''
      }`.trim();
  }
}
