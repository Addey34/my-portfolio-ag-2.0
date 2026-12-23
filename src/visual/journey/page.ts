import { chapterOf } from './descriptions';
import { BAND_GAP, BAND_HEADER, type Slot, type StageFrame } from './layout';
import { PIECE_IDS, type PieceId, type StoryTops } from './story';

/** Bloc dont la marge intérieure réserve la place, quand ce n'est pas le chapitre lui-même. */
const HOLDERS: Partial<Record<PieceId, string>> = {
  'projects-intro': '.project-threshold__inner',
  galaxy: '.chapter__inner',
  ludora: '.chapter__inner',
  magnotes: '.chapter__inner',
};

export interface PageMap {
  tops: StoryTops;
  /** Place réservée à chaque sculpture, en bande seulement. */
  slots: Partial<Record<PieceId, Slot>>;
}

/** Haut d'un élément dans la page, sans les transformations d'apparition. */
function pageTop(element: HTMLElement): number {
  let top = 0;
  let node: HTMLElement | null = element;
  while (node) {
    top += node.offsetTop;
    node = node.offsetParent instanceof HTMLElement ? node.offsetParent : null;
  }
  return top;
}

const paddingTop = (element: HTMLElement): number =>
  Number.parseFloat(getComputedStyle(element).paddingTop) || 0;

/** Lit une fois la page : position des chapitres et places laissées par la mise en page. */
export function measurePage(frame: StageFrame): PageMap {
  const { arrangement, width, height } = frame;
  const tops: StoryTops = {};
  const slots: PageMap['slots'] = {};
  for (const id of PIECE_IDS) {
    const chapter = chapterOf(id);
    if (!chapter) continue;
    const top = pageTop(chapter);
    tops[id] = top;
    if (arrangement !== 'band') continue;
    if (id === 'top') {
      const text = chapter.querySelector<HTMLElement>('.hero__inner');
      const hud = document.querySelector<HTMLElement>('.hud');
      const margin = Math.max(12, Math.min(28, 0.04 * Math.min(width, height)));
      const header = hud ? hud.getBoundingClientRect().bottom : BAND_HEADER;
      const from = Math.max(0, header) + margin;
      slots.top = {
        top: from,
        bottom: Math.max(from + 64, (text ? pageTop(text) : 0) - margin),
      };
      continue;
    }
    const selector = HOLDERS[id];
    const holder =
      (selector && chapter.querySelector<HTMLElement>(selector)) || chapter;
    const from = pageTop(holder);
    slots[id] = {
      top: from + BAND_HEADER,
      bottom: from + paddingTop(holder) - BAND_GAP,
    };
  }
  return { tops, slots };
}
