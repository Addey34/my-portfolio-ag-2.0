import type { LudoraSyncModel } from './ludoraSyncModel';
import type {
  MagnotesKnowledgeModel,
  NoteId,
  NoteStatus,
} from './magnotesKnowledgeModel';
import type { AigenExecutionModel } from './aigenExecutionModel';
import type { SiteguardianResilienceModel } from './siteguardianResilienceModel';

export type SculptureProjection =
  | {
      readonly scene: 'studies';
      readonly kind: 'aigen';
      readonly tasks: ReturnType<AigenExecutionModel['snapshot']>['tasks'];
      readonly active: string | null;
    }
  | {
      readonly scene: 'studies';
      readonly kind: 'siteguardian';
      readonly diagnostic: ReturnType<SiteguardianResilienceModel['snapshot']>;
    }
  | { readonly scene: 'galaxy'; readonly radii: readonly number[] }
  | {
      readonly scene: 'ludora';
      readonly versions: readonly number[];
      readonly remaining: number;
      readonly busy: readonly boolean[];
      readonly phase: 'idle' | 'sent' | 'accepted' | 'rejected' | 'received';
      readonly rejected: boolean;
    }
  | {
      readonly scene: 'magnotes';
      readonly view: KnowledgeView;
      readonly notes: ReadonlyArray<{
        readonly id: NoteId;
        readonly x: number;
        readonly y: number;
        readonly z: number;
        /** Propriétés du modèle de l'atelier : la sculpture modulaire les relit (statut, jour, case de la grille 3 × 3). */
        readonly status: NoteStatus;
        readonly day: number;
        readonly gx: number;
        readonly gy: number;
      }>;
    };
/** Projections de l'atelier de MagNotes, dans l'ordre de la sculpture (canvas, Kanban, chronologie). */
export const KNOWLEDGE_VIEWS = ['graph', 'kanban', 'timeline'] as const;
export type KnowledgeView = (typeof KNOWLEDGE_VIEWS)[number];

/** Les instantanés sont des copies du modèle autoritaire, sans règle recopiée. */
export function executionProjection(
  state: ReturnType<AigenExecutionModel['snapshot']>
): SculptureProjection {
  return {
    scene: 'studies',
    kind: 'aigen',
    tasks: state.tasks,
    active: state.active,
  };
}

export function resilienceProjection(
  state: ReturnType<SiteguardianResilienceModel['snapshot']>
): SculptureProjection {
  return { scene: 'studies', kind: 'siteguardian', diagnostic: state };
}

export function activeSculpture(
  scene: string,
  projection: SculptureProjection | undefined,
  open: boolean,
  visible: boolean
): SculptureProjection | undefined {
  return open && visible && projection?.scene === scene
    ? projection
    : undefined;
}

/** Contrats de lecture seulement : aucun moteur métier, aucune dépendance 3D. */
export function syncProjection(
  state: ReturnType<LudoraSyncModel['snapshot']>
): SculptureProjection {
  const last = state.events[state.events.length - 1];
  const decision = [...state.events]
    .reverse()
    .find((e) => e.kind === 'accepted' || e.kind === 'rejected');
  return {
    scene: 'ludora',
    versions: [
      state.clients.A.version,
      state.server.version,
      state.clients.B.version,
    ],
    remaining: state.server.remaining,
    busy: [state.busy.A, state.busy.B],
    phase: last.kind === 'reset' ? 'idle' : last.kind,
    rejected: decision?.kind === 'rejected',
  };
}

export function knowledgeProjection(
  state: ReturnType<MagnotesKnowledgeModel['snapshot']>,
  view: KnowledgeView
): SculptureProjection {
  return {
    scene: 'magnotes',
    view,
    notes: state.notes.map((note, index) => ({
      id: note.id,
      status: note.status,
      day: note.day,
      gx: note.x,
      gy: note.y,
      x:
        view === 'graph'
          ? (note.x - 1) * 0.75
          : view === 'kanban'
            ? (['explore', 'working', 'clear'].indexOf(note.status) - 1) * 0.8
            : (note.day - 4) * 0.26,
      y:
        view === 'graph'
          ? 1 - note.y * 0.5
          : view === 'kanban'
            ? 0.2 + index * 0.24
            : 0.2 + index * 0.25,
      z: view === 'timeline' ? index * 0.28 : index * 0.06,
    })),
  };
}

/** Le DOM transporte une projection déjà dérivée, jamais des commandes métier. */
export function publishSculpture(
  mount: HTMLElement,
  projection: SculptureProjection
): void {
  mount.dispatchEvent(
    new CustomEvent<SculptureProjection>('sculpture-projection', {
      bubbles: true,
      detail: projection,
    })
  );
}
