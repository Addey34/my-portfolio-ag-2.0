import { DICTIONARIES, type Locale, type Localized } from '@/i18n/dictionary';

/**
 * CV — SOURCE UNIQUE des deux PDF, un par langue.
 *
 * Noms, dates, adresses et outils des projets viennent du catalogue, comme les
 * contributions. Les compétences sont écrites ici : un CV nomme aussi les
 * langages et les méthodes, que la page montre autrement. Après toute
 * modification : `node tools/cv.mjs`, sans quoi `resume.test.ts` échoue.
 * Document public : ni téléphone, ni adresse personnelle, et rien qui ne soit
 * vérifié. Un chiffre dit exactement ce qu'il mesure.
 */
export interface ResumeProject {
  id: string;
  subject: Localized;
  points: Localized[];
}

export interface Resume {
  title: Localized;
  profile: Localized;
  skills: { label: Localized; items: Localized }[];
  projects: ResumeProject[];
  /** Qui a écrit les correctifs : aucun commit amont ne nous est attribué. */
  openSource: Localized;
  /** Le défaut et mon apport, en termes techniques ; le statut vient du catalogue. */
  contributions: Record<string, Localized>;
  /** Ce qui a précédé le développement, hors du catalogue de projets. */
  other: { period: Localized; text: Localized };
  education: { period: Localized; text: Localized }[];
}

/** Adresse publique du document, celle des liens de la page. */
export const resumePath = (locale: Locale): string =>
  DICTIONARIES[locale]['cv.href'];

/** Texte identique dans les deux langues : noms de technologies, années. */
const same = (text: string): Localized => ({ fr: text, en: text });

export const RESUME: Resume = {
  title: {
    fr: 'Développeur logiciel full-stack : JavaScript, TypeScript, Python',
    en: 'Full-stack software developer: JavaScript, TypeScript, Python',
  },
  profile: {
    fr: 'Autodidacte depuis 2023, je conçois, développe et maintiens des applications web, des API et des visualisations 3D en temps réel. Je privilégie l’architecture logicielle, la fiabilité et les performances. Mes workflows sont assistés par IA : je fixe les spécifications et les critères d’acceptation, puis je relis, teste et valide. Disponible pour un poste ou des missions, à Montpellier ou à distance.',
    en: 'Self-taught since 2023, I design, build and maintain web applications, APIs and real-time 3D visualizations, with a focus on software architecture, reliability and performance. My workflows are AI-assisted: I set the specifications and acceptance criteria, then review, test and approve. Open to a position or freelance work, in Montpellier (France) or remotely.',
  },
  skills: [
    {
      label: { fr: 'Langages', en: 'Languages' },
      items: {
        fr: 'JavaScript natif, TypeScript, Python, SQL, GLSL, HTML, CSS',
        en: 'Vanilla JavaScript, TypeScript, Python, SQL, GLSL, HTML, CSS',
      },
    },
    {
      label: same('Front-end'),
      items: same('React, Vue 3, Vite, Tailwind CSS, GSAP, PWA, i18n'),
    },
    {
      label: { fr: 'Back-end et données', en: 'Back-end and data' },
      items: {
        fr: 'Node.js, Express, FastAPI, API REST, WebSocket, MongoDB, SQLite, Nakama (PostgreSQL)',
        en: 'Node.js, Express, FastAPI, REST APIs, WebSocket, MongoDB, SQLite, Nakama (PostgreSQL)',
      },
    },
    {
      label: {
        fr: '3D et données scientifiques',
        en: '3D and scientific data',
      },
      items: {
        fr: 'Three.js, WebGL, Canvas 2D, Blender (Python), éphémérides NASA/JPL, tuiles et relief planétaires',
        en: 'Three.js, WebGL, Canvas 2D, Blender (Python), NASA/JPL ephemerides, planetary tiles and terrain',
      },
    },
    {
      label: { fr: 'IA locale', en: 'Local AI' },
      items: {
        fr: 'Intégration de modèles PyTorch et Diffusers, quantification 4 bits, exécution sur GPU ou processeur',
        en: 'PyTorch and Diffusers model integration, 4-bit quantization, GPU and CPU inference',
      },
    },
    {
      label: { fr: 'Tests et qualité', en: 'Testing and quality' },
      items: {
        fr: 'Vitest, Jest, pytest, Playwright (Chromium, WebKit), axe-core, tests de régression et de performance',
        en: 'Vitest, Jest, pytest, Playwright (Chromium, WebKit), axe-core, regression and performance tests',
      },
    },
    {
      label: {
        fr: 'Déploiement et maintenance',
        en: 'Deployment and maintenance',
      },
      items: {
        fr: 'Git, Docker, Linux, GitHub Actions, CI/CD, Cloudflare, surveillance de production',
        en: 'Git, Docker, Linux, GitHub Actions, CI/CD, Cloudflare, production monitoring',
      },
    },
  ],
  projects: [
    {
      id: 'galaxy',
      subject: {
        fr: 'Système solaire 3D en temps réel',
        en: 'Real-time 3D solar system',
      },
      points: [
        {
          fr: 'Positions NASA/JPL interpolées dans le navigateur : 3,92 km d’écart moyen pour Saturne (1900 – 2100).',
          en: 'NASA/JPL positions interpolated in the browser, with a mean error of 3.92 km for Saturn (1900 – 2100).',
        },
        {
          fr: 'Plus de 100 astres et sondes, plus de 25 visites guidées, quatre langues. Site contrôlé automatiquement chaque jour.',
          en: 'Over 100 celestial bodies and spacecraft, over 25 guided tours, four languages. Daily automated checks.',
        },
      ],
    },
    {
      id: 'ludora',
      subject: {
        fr: 'Plateforme de jeux en ligne',
        en: 'Online gaming platform',
      },
      points: [
        {
          fr: 'Plus de 150 jeux en solo, tous avec un mode en ligne : tour par tour, course, quiz ou défi de score.',
          en: 'Over 150 single-player games, each with an online mode: turn-based, race, quiz or score challenge.',
        },
        {
          fr: 'Salons, classements et profils sur mon serveur Nakama. Plus de 11 000 tests automatisés. Plus de 300 pages au total, en français et en anglais.',
          en: 'Rooms, leaderboards and profiles on a self-hosted Nakama server. Over 11,000 automated tests. Over 300 pages in total, in French and English.',
        },
      ],
    },
    {
      id: 'magnotes',
      subject: {
        fr: 'Tableau de notes visuel',
        en: 'Visual note-taking board',
      },
      points: [
        {
          fr: 'Canevas, Kanban, agenda et chronologie sur les mêmes cartes. Imports Trello, Notion et Markdown.',
          en: 'Canvas, Kanban, calendar and timeline views of the same cards. Imports from Trello, Notion and Markdown.',
        },
        {
          fr: 'Démo sans compte ; un import interrompu reprend sans créer de doublon. Plus de 1 000 tests automatisés.',
          en: 'Demo without an account; interrupted imports resume without creating duplicates. Over 1,000 automated tests.',
        },
      ],
    },
    {
      id: 'imagegeneratorlocal',
      subject: { fr: 'Studio d’IA locale', en: 'Local AI studio' },
      points: [
        {
          fr: 'Interface web, API et programme Windows : l’image est calculée sur le PC de l’utilisateur, avec un modèle choisi selon sa mémoire et son disque.',
          en: 'Web interface, API and Windows app: images are generated on the user’s PC, using a model selected to fit its memory and disk space.',
        },
      ],
    },
  ],
  openSource: {
    fr: 'Défauts reproduits ou diagnostiqués dans des logiciels open source. Les correctifs publiés sont ceux des mainteneurs.',
    en: 'Defects I reproduced or diagnosed in open source software. The released fixes are the maintainers’ own.',
  },
  contributions: {
    'three-void-calls': {
      fr: 'Appels de fonctions void perdus par le compilateur TSL. Correctif et tests proposés',
      en: 'TSL shader compiler dropped calls to void functions. Proposed a fix with regression tests',
    },
    'playwright-rotated-click': {
      fr: 'Échec de click() sur un élément pivoté en partie hors écran. Cas minimal fourni',
      en: 'click() timed out on rotated elements partly off-screen. Provided a minimal reproduction',
    },
    'webkit-certificate-dates': {
      fr: 'Dates de certificats décalées d’une heure sous Windows. Correctif testé',
      en: 'TLS certificate validity dates off by one hour on Windows. Verified the fix',
    },
    'molstar-crystal-symmetry': {
      fr: 'Groupe d’espace P-1 non reconnu dans des fichiers CIF. Cause trouvée, correctif testé',
      en: 'Space group P-1 not recognized in CIF files. Found the root cause and tested a fix',
    },
  },
  other: {
    period: same('2020 – 2021'),
    text: {
      fr: 'Projet familial de reprise d’un bar-restaurant : étude de marché, offre, devis, équipement et permis d’exploitation. Projet arrêté avant l’ouverture.',
      en: 'Family project to take over a bar-restaurant: market research, service offering, quotes, equipment and operating license. Ended before opening.',
    },
  },
  education: [
    {
      period: { fr: 'Depuis 2023', en: 'Since 2023' },
      text: {
        fr: 'Développement full-stack en autodidacte',
        en: 'Self-taught full-stack development',
      },
    },
    {
      period: same('2017 – 2020'),
      text: {
        fr: 'Études universitaires : L1 STEE (2017 – 2018), L1 économie (2019 – 2020)',
        en: 'University studies: first year in STEE (2017 – 2018), first year in economics (2019 – 2020)',
      },
    },
    {
      period: same('2017'),
      text: {
        fr: 'Baccalauréat technologique STI2D, spécialité énergies et environnement',
        en: 'French technological baccalauréat (STI2D), specializing in energy and environment',
      },
    },
  ],
};
