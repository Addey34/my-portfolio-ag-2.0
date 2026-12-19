/**
 * Compétences — SOURCE UNIQUE de la section Compétences et du serveur 3D.
 *
 * Ajouter une technologie = ajouter une ligne dans `skills`. La page la liste
 * (HTML statique généré au build), et les baies 3D la font défiler dans leurs
 * logements. Les six premières de chaque famille forment la façade de base :
 * c'est elle que lisent le filtre « par produit », la sélection d'un logement
 * et le cube modulaire. Les suivantes tournent dans les logements non
 * principaux, puis la façade revient à sa base dès qu'on inspecte ou filtre.
 *
 * Les libellés de famille et leurs phrases restent dans le dictionnaire
 * (`stack.part.<id>`, `stack.family.<id>`).
 */

export type SkillFamilyId = 'interface' | 'realtime' | 'data' | 'deploy';

export interface Skill {
  name: string;
  /** Pratique en cours d'exploration : signalée dans la page et sur la baie. */
  exploring?: boolean;
}

export interface SkillFamily {
  id: SkillFamilyId;
  /** Repère court gravé sur la baie, identique dans les deux langues. */
  badge: string;
  /** Nombre de technologies principales, en tête de liste et fixes sur la baie. */
  primary: number;
  /** Au moins six : les six premières forment la façade de base. */
  skills: readonly Skill[];
  /** Ancres des réalisations qui en apportent la preuve. */
  proofs: readonly { id: string; label: string }[];
}

/** Nombre de logements d'une baie : la façade de base de chaque famille. */
export const SKILL_SLOTS = 6;

const MAGNOTES = { id: 'magnotes', label: 'MagNotes' };
const LUDORA = { id: 'ludora', label: 'Ludora' };
const GALAXY = { id: 'galaxy', label: 'Galaxy' };

export const SKILL_FAMILIES: readonly SkillFamily[] = [
  {
    id: 'interface',
    badge: 'UI',
    primary: 3,
    skills: [
      { name: 'TypeScript' },
      { name: 'React' },
      { name: 'Vite' },
      { name: 'HTML / CSS' },
      { name: 'GSAP' },
      { name: 'i18n' },
      { name: 'Tailwind CSS' },
      { name: 'Vue 3' },
    ],
    proofs: [MAGNOTES, LUDORA],
  },
  {
    id: 'realtime',
    badge: '3D',
    primary: 1,
    skills: [
      { name: 'Three.js' },
      { name: 'WebGL' },
      { name: 'GLSL' },
      { name: 'Canvas 2D' },
      { name: 'astronomy-engine' },
      { name: 'Blender' },
      { name: 'satellite.js' },
      { name: 'WebXR', exploring: true },
    ],
    proofs: [GALAXY, LUDORA],
  },
  {
    id: 'data',
    badge: 'DATA',
    primary: 1,
    skills: [
      { name: 'Node.js' },
      { name: 'FastAPI' },
      { name: 'Nakama' },
      { name: 'MongoDB' },
      { name: 'SQLite' },
      { name: 'Python' },
      { name: 'PostgreSQL' },
      { name: 'PyTorch' },
    ],
    proofs: [MAGNOTES, LUDORA],
  },
  {
    id: 'deploy',
    badge: 'CI/CD',
    primary: 1,
    skills: [
      { name: 'Docker' },
      { name: 'Playwright' },
      { name: 'GitHub Actions' },
      { name: 'Vitest' },
      { name: 'ESLint' },
      { name: 'pnpm' },
      { name: 'Cloudflare' },
      { name: 'Linux' },
    ],
    proofs: [MAGNOTES, GALAXY],
  },
];

/** Façade de base d'une famille : ses six premiers noms. */
export const baseSkills = (family: SkillFamily): string[] =>
  family.skills.slice(0, SKILL_SLOTS).map((skill) => skill.name);

/**
 * Noms des six logements après `swaps` échanges. Un échange ne touche qu'un
 * logement : à tour de rôle, le logement libre affiché depuis le plus
 * longtemps cède sa place à la prochaine technologie cachée. Les principales
 * ne bougent jamais. Forme close (aucune simulation), fonction pure : la
 * fenêtre visible reste une suite de technologies consécutives, donc sans
 * doublon.
 */
export function slotNames(family: SkillFamily, swaps: number): string[] {
  const fixed = family.skills.slice(0, family.primary).map((s) => s.name);
  const pool = family.skills.slice(family.primary).map((s) => s.name);
  const free = SKILL_SLOTS - fixed.length;
  const n = pool.length > free ? Math.max(0, Math.floor(swaps)) : 0;
  return [
    ...fixed,
    ...Array.from({ length: free }, (_, j) => {
      if (n < j + 1) return pool[j];
      // Dernier échange m ≤ n qui a touché le logement j : m ≡ j + 1 (mod free).
      const m = j + 1 + free * Math.floor((n - 1 - j) / free);
      return pool[(free + m - 1) % pool.length];
    }),
  ];
}

/** Une famille défile seulement si elle a plus de technologies que de logements. */
export const rotates = (family: SkillFamily): boolean =>
  family.skills.length > SKILL_SLOTS;

export const isExploring = (name: string): boolean =>
  SKILL_FAMILIES.some((family) =>
    family.skills.some((skill) => skill.name === name && skill.exploring)
  );
