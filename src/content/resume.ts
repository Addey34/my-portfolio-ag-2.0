import { DICTIONARIES, type Locale, type Localized } from '@/i18n/dictionary';

/**
 * CV — SOURCE UNIQUE des deux PDF, un par langue.
 *
 * Le reste vient du catalogue : noms, dates, adresses et outils des projets,
 * compétences, contributions. Après toute modification : `node tools/cv.mjs`,
 * sans quoi `resume.test.ts` échoue. Document public : ni téléphone, ni adresse
 * personnelle, et rien qui ne soit vérifiable dans les projets.
 */
export interface ResumeProject {
  id: string;
  subject: Localized;
  points: Localized[];
}

export interface Resume {
  title: Localized;
  profile: Localized;
  projects: ResumeProject[];
  /** Qui a écrit les correctifs : aucun commit amont ne nous est attribué. */
  openSource: Localized;
  education: { year: string; text: Localized }[];
}

/** Adresse publique du document, celle des liens de la page. */
export const resumePath = (locale: Locale): string =>
  DICTIONARIES[locale]['cv.href'];

export const RESUME: Resume = {
  title: {
    fr: 'Développeur full-stack TypeScript et Python',
    en: 'Full-stack TypeScript and Python developer',
  },
  profile: {
    fr: 'Autodidacte depuis 2023, je conçois des produits web et des systèmes interactifs, de l’interface au serveur. Je pilote des agents IA avec des missions écrites, des critères d’acceptation et une revue séparée : je relis, je vérifie et je décide. Je cherche un poste ou des missions de développement full-stack, à Montpellier ou à distance.',
    en: 'Self-taught since 2023, I build web products and interactive systems, from interface to server. I direct AI agents with written assignments, acceptance criteria and a separate review: I read, check and decide. I am looking for a full-stack role or freelance projects, in Montpellier (France) or remote.',
  },
  projects: [
    {
      id: 'galaxy',
      subject: {
        fr: 'Système solaire 3D en temps réel',
        en: 'Real-time 3D solar system',
      },
      points: [
        {
          fr: 'Scène Three.js, navigation et calcul des positions à la date choisie : 3,55 km d’écart moyen avec les données de la NASA pour Saturne, de 1900 à 2100.',
          en: 'Three.js scene, navigation and positions computed for any date: an average gap of 3.55 km with NASA data for Saturn, from 1900 to 2100.',
        },
        {
          fr: 'Plus de 100 astres et sondes, plus de 25 visites guidées, quatre langues.',
          en: 'More than 100 worlds and spacecraft, more than 25 guided tours, four languages.',
        },
      ],
    },
    {
      id: 'ludora',
      subject: {
        fr: 'Plateforme de jeux en ligne',
        en: 'Online games platform',
      },
      points: [
        {
          fr: 'Plus de 150 jeux, tous en solo et à plusieurs. Salons, classements et profils sur un serveur Nakama que j’héberge.',
          en: 'More than 150 games, all solo and multiplayer. Rooms, leaderboards and profiles on a Nakama server that I host.',
        },
        {
          fr: 'Plus de 8 000 tests automatisés et 300 pages générées en deux langues.',
          en: 'More than 8,000 automated tests and 300 pages generated in two languages.',
        },
      ],
    },
    {
      id: 'magnotes',
      subject: { fr: 'Tableau de notes visuel', en: 'Visual notes board' },
      points: [
        {
          fr: 'Vues React, API Node.js et base MongoDB : canevas, Kanban, agenda et chronologie. Imports Trello, Notion et Markdown.',
          en: 'React views, Node.js API and MongoDB database: canvas, Kanban, calendar and timeline. Trello, Notion and Markdown imports.',
        },
        {
          fr: 'Démo sans compte, enregistrée dans le navigateur ; un import interrompu reprend sans créer de doublon.',
          en: 'Account-free demo stored in the browser; an interrupted import resumes without creating duplicates.',
        },
      ],
    },
    {
      id: 'imagegeneratorlocal',
      subject: { fr: 'Studio d’IA sur PC', en: 'AI studio on your PC' },
      points: [
        {
          fr: 'Interface TypeScript, API FastAPI et programme Windows qui exécute les modèles sur la machine de l’utilisateur, choisis selon sa mémoire et son disque.',
          en: 'TypeScript interface, FastAPI service and Windows program that runs models on the user’s machine, chosen for its memory and disk space.',
        },
      ],
    },
  ],
  openSource: {
    fr: 'Bugs trouvés ou analysés dans des outils que j’utilise. Les correctifs publiés ont été écrits par l’équipe de chaque projet.',
    en: 'Bugs I found or analysed in tools I use. The published fixes were written by each project’s own team.',
  },
  education: [
    {
      year: '2023',
      text: {
        fr: 'Apprentissage du développement full-stack en autodidacte, toujours en cours',
        en: 'Self-directed full-stack development practice, ongoing',
      },
    },
    {
      year: '2020',
      text: {
        fr: 'L3 (STEE)',
        en: 'Third year of a bachelor’s degree (L3, STEE)',
      },
    },
    {
      year: '2017',
      text: {
        fr: 'Baccalauréat STI2D',
        en: 'French technological baccalauréat (STI2D)',
      },
    },
  ],
};
