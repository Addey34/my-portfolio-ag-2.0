import type { Localized } from '@/i18n/dictionary';

/**
 * Catalogue des projets - SOURCE UNIQUE.
 *
 * Le DOM des sections, la navigation, la palette de commandes et les chapitres
 * animes se derivent de ce tableau. Chaque entree contient aussi une mini etude
 * de cas factuelle : probleme, role, defi et resultat.
 */
interface TechnicalFocus {
  /** Angle de lecture et compétence, dérivés des preuves du dossier. */
  focus: Localized;
  skill: Localized;
}

export interface Project {
  id: string;
  name: string;
  status: Localized;
  visual: 'immersive' | 'generic';
  tagline: Localized;
  /** Idee directrice du chapitre dans la progression globale. */
  thesis: Localized;
  technical: TechnicalFocus & { stages: Localized[] };
  proof: {
    problem: Localized;
    role: Localized;
    challenge: Localized;
    result: Localized;
    /** Choix technique assumé, et ce qu'il évite. */
    decision: Localized;
    /** Preuves vérifiables uniquement ; mentionner les limites connues. */
    evidence: Localized;
  };
  /** Trois faits vérifiés, affichés en puces sous le résultat. */
  highlights: Localized[];
  stack: string[];
  links: { label: Localized; href: string; kind?: 'demo' }[];
  preview: { src: string; height: number; alt: Localized };
  /** Precision honnete lorsque le code ou une demo ne sont pas publics. */
  linkNote?: Localized;
  accent: string;
  chapter: string;
}

const demo: Localized = { fr: 'Voir la démo', en: 'Open live demo' };
const code: Localized = { fr: 'Code source', en: 'Source code' };
const showcase: Localized = {
  fr: 'Présentation technique',
  en: 'Technical overview',
};
const live: Localized = { fr: 'Démo en ligne', en: 'Live demo' };

export const PROJECTS: Project[] = [
  {
    id: 'galaxy',
    name: 'Galaxy',
    technical: {
      focus: {
        fr: 'De la donnée astronomique au rendu 3D',
        en: 'From astronomical data to 3D rendering',
      },
      skill: {
        fr: 'Ingénierie 3D · données scientifiques · stratégie de rendu',
        en: '3D engineering · scientific data · rendering strategy',
      },
      stages: [
        { fr: 'Éphémérides', en: 'Ephemerides' },
        { fr: 'Échelle réelle / pédagogique', en: 'True / educational scale' },
        { fr: 'Niveaux de détail', en: 'Levels of detail' },
      ],
    },
    status: live,
    visual: 'immersive',
    thesis: {
      fr: 'Explorer le système solaire',
      en: 'Explore the solar system',
    },
    tagline: {
      fr: 'Suivez les planètes en temps réel et zoomez jusqu’à voir les détails de leur surface.',
      en: 'Explore the solar system in real time, from planetary orbits down to surface details.',
    },
    proof: {
      problem: {
        fr: 'À l’échelle du système solaire, comment suivre une sonde qui passe tout près d’une planète ?',
        en: 'How do you follow a spacecraft flying close to a planet when the whole solar system is in view?',
      },
      role: {
        fr: 'J’ai développé la scène Three.js, les commandes de navigation et le calcul des positions à la date choisie.',
        en: 'I built the Three.js scene, navigation controls and position calculations for the selected date.',
      },
      challenge: {
        fr: 'Si les distances restent proportionnelles, une planète et ses lunes peuvent se confondre à l’écran.',
        en: 'At true relative distances, a planet and its moons can overlap on screen.',
      },
      result: {
        fr: 'On peut suivre une mission, puis examiner la surface d’un astre. Lorsque les données d’altitude existent, deux points suffisent pour tracer un profil du relief.',
        en: 'You can follow a mission, then inspect a surface. Where elevation data is available, pick two points to plot a terrain profile.',
      },
      decision: {
        fr: 'Le mode Exploration respecte les proportions des distances. Le mode Éducatif rapproche les planètes et écarte les lunes de leur planète en conservant leur ordre.',
        en: 'Exploration mode keeps distances proportional. Educational mode brings planets closer together and spreads moons away from their planet while preserving their order.',
      },
      evidence: {
        fr: 'Un script compare les positions calculées par Galaxy aux données de référence du JPL (Horizons) à plusieurs dates. Il rapporte les écarts en kilomètres pour chaque astre et chaque source.',
        en: 'A script compares positions computed by Galaxy with JPL Horizons at sampled dates. It reports differences in kilometres for each body and data source.',
      },
    },
    highlights: [
      {
        fr: 'Sources astronomiques documentées',
        en: 'Documented astronomical sources',
      },
      { fr: 'Voyage temporel', en: 'Time travel' },
      { fr: 'Code source public', en: 'Public source code' },
    ],
    stack: ['TypeScript', 'Three.js', 'astronomy-engine', 'Playwright', 'Vite'],
    links: [
      { kind: 'demo', label: demo, href: 'https://galaxy.adrianguichard.dev/' },
      { label: code, href: 'https://github.com/Addey34/galaxy-3d' },
      {
        label: { fr: 'Méthodologie', en: 'Methodology' },
        href: 'https://galaxy.adrianguichard.dev/methodology/',
      },
    ],
    accent: '#e7b95c',
    preview: {
      src: '/galaxy-preview.jpg',
      height: 800,
      alt: {
        fr: 'Vue du système solaire interactif Galaxy.',
        en: 'View of the interactive Galaxy solar system.',
      },
    },
    chapter: 'galaxy',
  },
  {
    id: 'ludora',
    name: 'Ludora',
    technical: {
      focus: {
        fr: 'Des jeux isolés, des services partagés',
        en: 'Isolated games, shared services',
      },
      skill: {
        fr: 'Architecture modulaire · temps réel · intégration multijoueur',
        en: 'Modular architecture · real time · multiplayer integration',
      },
      stages: [
        { fr: 'Une page par jeu', en: 'One page per game' },
        {
          fr: 'Profil, scores, progression',
          en: 'Profile, scores, progression',
        },
        { fr: 'Salons Nakama', en: 'Nakama rooms' },
      ],
    },
    status: live,
    visual: 'immersive',
    thesis: {
      fr: 'Jouer et progresser ensemble',
      en: 'Play and progress together',
    },
    tagline: {
      fr: 'Jouez à plusieurs en ligne et gardez votre progression d’un jeu à l’autre.',
      en: 'Switch games without losing your progress and play with others online.',
    },
    proof: {
      problem: {
        fr: 'Un joueur découvre un jeu sans compte. Comment lui permettre de retrouver ses favoris une fois connecté ?',
        en: 'Someone tries a game as a guest. How can they keep their favourites when they sign in?',
      },
      role: {
        fr: 'J’ai développé le catalogue et les services communs aux jeux, puis intégré les salons multijoueurs et la synchronisation des profils avec Nakama.',
        en: 'I built the catalogue and shared game services, then integrated multiplayer rooms and profile sync with Nakama.',
      },
      challenge: {
        fr: 'Un appareil hors ligne peut renvoyer un ancien favori que le joueur a supprimé ailleurs.',
        en: 'An offline device can send an old favourite after the player has removed it elsewhere.',
      },
      result: {
        fr: 'Les favoris de l’invité rejoignent ceux du compte. Après une coupure, les changements en attente sont renvoyés à la reconnexion.',
        en: 'Guest favourites merge into the account. Pending changes are retried when the device reconnects.',
      },
      decision: {
        fr: 'Chaque jeu a sa propre page. Le module commun enregistre chaque ajout ou retrait avec un identifiant et la version du favori connue sur l’appareil.',
        en: 'Each game has its own page. A shared module records each change with an operation ID and the version of the favourite known to that device.',
      },
      evidence: {
        fr: 'Les 16 tests du module serveur couvrent notamment les envois en double, les modifications simultanées et la séparation des comptes. Ils utilisent un stockage simulé.',
        en: 'The 16 server module tests cover duplicate submissions, concurrent changes and account isolation, using simulated storage.',
      },
    },
    highlights: [
      { fr: 'Catalogue en évolution', en: 'Evolving catalogue' },
      {
        fr: 'Création et lancement de salons testés',
        en: 'Room creation and launch tested',
      },
      { fr: 'Vitrine technique publique', en: 'Public technical overview' },
    ],
    stack: ['TypeScript', 'Vite MPA', 'Nakama', 'Canvas', 'PWA'],
    links: [
      { kind: 'demo', label: demo, href: 'https://ludora.adrianguichard.dev/' },
      { label: showcase, href: 'https://github.com/Addey34/ludora-showcase' },
    ],
    linkNote: {
      fr: 'La présentation technique est publique. Le code du client et du serveur reste privé.',
      en: 'The technical overview is public. The client and server code are private.',
    },
    accent: '#7dd3fc',
    preview: {
      src: '/ludora-preview.jpg',
      height: 800,
      alt: { fr: 'Catalogue de jeux de Ludora.', en: 'Ludora game catalogue.' },
    },
    chapter: 'ludora',
  },
  {
    id: 'magnotes',
    name: 'MagNotes',
    technical: {
      focus: {
        fr: 'Un modèle de notes, plusieurs lectures',
        en: 'One note model, multiple perspectives',
      },
      skill: {
        fr: 'Modélisation des données · interactions spatiales · full-stack',
        en: 'Data modelling · spatial interactions · full-stack',
      },
      stages: [
        { fr: 'Notes + liens', en: 'Notes + links' },
        { fr: 'Canvas libre', en: 'Freeform canvas' },
        { fr: 'Kanban, agenda, timeline', en: 'Kanban, calendar, timeline' },
      ],
    },
    status: live,
    visual: 'immersive',
    thesis: {
      fr: 'Organiser et relier ses idées',
      en: 'Organise and connect ideas',
    },
    tagline: {
      fr: 'Reliez vos notes sur un canevas libre, puis organisez-les par statut ou par date.',
      en: 'Connect notes on a freeform canvas, then organise them by status or date.',
    },
    proof: {
      problem: {
        fr: 'Comment essayer un tableau sans compte, puis conserver les cartes créées pendant la démo ?',
        en: 'How can someone try a board without an account and keep the cards they create?',
      },
      role: {
        fr: 'J’ai conçu les vues React, l’API Node.js et le modèle MongoDB qui relie les cartes, leurs positions et leurs connexions.',
        en: 'I designed the React views, Node.js API and MongoDB model for cards, positions and connections.',
      },
      challenge: {
        fr: 'Si le serveur enregistre les cartes mais que sa réponse se perd, une nouvelle tentative risque de tout dupliquer.',
        en: 'If the server saves the cards but its response gets lost, a retry could duplicate the entire board.',
      },
      result: {
        fr: 'On peut reprendre un import interrompu, puis retrouver ses cartes sur le canevas, en Kanban, dans l’agenda ou sur la chronologie.',
        en: 'You can resume an interrupted import, then view your cards on the canvas, Kanban board, calendar or timeline.',
      },
      decision: {
        fr: 'La démo enregistre les cartes dans le navigateur. Si l’import reprend, le serveur reconnaît chaque carte grâce à son identifiant et évite de la recréer.',
        en: 'The demo stores cards in the browser. During import, the server assigns each card the same ID on every retry.',
      },
      evidence: {
        fr: 'Un test Playwright simule une réponse perdue et vérifie l’absence de doublons. Un autre suit l’inscription en français et en anglais, puis vérifie que la première carte créée après l’import reste visible au rechargement.',
        en: 'One Playwright test simulates a lost response and checks for duplicates. Another covers sign-up in French and English and checks that the first card created after import survives a reload.',
      },
    },
    highlights: [
      {
        fr: 'Canvas, Kanban, agenda, timeline',
        en: 'Canvas, Kanban, calendar, timeline',
      },
      { fr: 'Tests E2E et audit axe', en: 'E2E tests and axe audit' },
      {
        fr: 'Contrôle de production documenté',
        en: 'Documented production check',
      },
    ],
    stack: ['React', 'TypeScript', 'MongoDB', 'Docker', 'Node'],
    links: [
      {
        kind: 'demo',
        label: demo,
        href: 'https://magnotes.adrianguichard.dev/',
      },
      { label: code, href: 'https://github.com/Addey34/magnotes-frontend' },
    ],
    linkNote: {
      fr: 'Le code de l’interface est public. Celui de l’API reste privé.',
      en: 'The interface code is public. The API code is private.',
    },
    accent: '#f0a6d8',
    preview: {
      src: '/magnotes-preview.jpg',
      height: 704,
      alt: {
        fr: 'Tableau de notes dans la vue canvas de MagNotes.',
        en: 'A notes board in the MagNotes canvas view.',
      },
    },
    chapter: 'magnotes',
  },
];

/**
 * Etudes de cas complementaires : projets prives presentes sans code ni
 * donnees d'exploitation, hors du parcours principal. Chaque affirmation doit
 * rester verifiable et datee ; ne rien ajouter qui ne soit constate.
 */
export interface CaseStudy {
  id: string;
  name: string;
  status: Localized;
  accent: string;
  summary: Localized;
  technical: TechnicalFocus;
  highlight: Localized;
  problem: Localized;
  role: Localized;
  decision: Localized;
  evidence: Localized;
  limit: Localized;
  stack: string[];
  flow: Localized[];
  links: Project['links'];
  note: Localized;
}

export const CASE_STUDIES: CaseStudy[] = [
  {
    id: 'siteguardian',
    name: 'SiteGuardian',
    technical: {
      focus: {
        fr: 'Un cycle d’incident, pas une simple alerte',
        en: 'An incident lifecycle, beyond an alert',
      },
      skill: {
        fr: 'Modélisation des états · persistance · vérification des régressions',
        en: 'State modelling · persistence · regression verification',
      },
    },
    status: { fr: 'Pilote contrôlé', en: 'Controlled pilot' },
    accent: '#ffb35f',
    summary: {
      fr: 'Détectez les pages en panne et vérifiez leur retour en ligne après correction.',
      en: 'Find broken pages and check that each one comes back online after a fix.',
    },
    highlight: {
      fr: 'Cycle d’incident validé le 1er septembre 2026. Ce test ne décrit pas l’état actuel du site.',
      en: 'Incident lifecycle validated on 1 September 2026 · historical evidence, not a current health status.',
    },
    problem: {
      fr: 'Une alerte seule ne dit ni quelle page corriger, ni si la correction a réellement rétabli le service.',
      en: 'An alert alone says neither which page needs fixing nor whether the fix actually restored service.',
    },
    role: {
      fr: 'Conception produit et réalisation de l’interface, de l’API, de la persistance et du cycle des incidents. Frontend Vite sur Cloudflare Pages ; API Node.js et PostgreSQL sur Oracle Cloud.',
      en: 'Product design and implementation of the interface, API, persistence and incident lifecycle. Vite frontend on Cloudflare Pages; Node.js API and PostgreSQL on Oracle Cloud.',
    },
    decision: {
      fr: 'Reconnaître un incident ne le résout pas. Seule une nouvelle vérification saine de la page concernée confirme le rétablissement.',
      en: 'Acknowledging an incident does not resolve it. Only a fresh, healthy check of the affected page confirms recovery.',
    },
    evidence: {
      fr: 'Code et tests distinguent prise en compte, résolution et régression : un scan partiel ne clôt pas les incidents des pages non revisitées. Le scénario panne → rétablissement → régression est documenté au 01/09/2026. La validation du 02/09/2026 rapporte 260 tests et les builds frontend/API réussis. Rapports partagés révocables et PDF authentifiés sont implémentés.',
      en: 'Code and tests distinguish acknowledgement, resolution and regression: a partial scan cannot close incidents on pages it did not revisit. The failure → recovery → regression scenario is documented on 1 Sep 2026. Validation on 2 Sep 2026 records 260 passing tests and frontend/API builds. Revocable shared reports and authenticated PDFs are implemented.',
    },
    limit: {
      fr: 'Pilote sur des sites autorisés, notifications contrôlées. La démo publique utilise des données fictives, sans scan réseau. Ces validations datées ne constituent ni une garantie de disponibilité actuelle ni une qualification à grande échelle.',
      en: 'Pilot on authorised sites, with controlled notifications. The public demo uses fictional data, without network scans. Dated validations establish neither current availability nor qualification at scale.',
    },
    stack: ['TypeScript', 'Vite', 'Node.js', 'PostgreSQL', 'Playwright'],
    flow: [
      { fr: 'Site autorisé', en: 'Authorised site' },
      { fr: 'Constat + preuve', en: 'Finding + evidence' },
      { fr: 'Notification contrôlée', en: 'Controlled notification' },
      { fr: 'Prise en compte', en: 'Acknowledgement' },
      { fr: 'Nouvelle vérification', en: 'Fresh check' },
      { fr: 'Résolution ou régression', en: 'Resolution or regression' },
    ],
    links: [
      {
        label: {
          fr: 'Explorer la démo fictive',
          en: 'Explore the fictional demo',
        },
        href: 'https://siteguardian.adrianguichard.dev/',
      },
    ],
    note: {
      fr: 'Sources privées examinées ; aucun code, donnée client ou paramètre d’exploitation publié ici.',
      en: 'Private sources reviewed; no code, customer data or operating settings published here.',
    },
  },
  {
    id: 'imagegeneratorlocal',
    name: 'AIGen',
    technical: {
      focus: {
        fr: 'Du navigateur au calcul sur la machine',
        en: 'From the browser to on-device compute',
      },
      skill: {
        fr: 'Orchestration de tâches · distribution de runtimes · intégrité des fichiers',
        en: 'Job orchestration · runtime distribution · file integrity',
      },
    },
    status: { fr: 'Produit en développement', en: 'Product in development' },
    accent: '#a78bfa',
    summary: {
      fr: 'AIGen propose un modèle selon la mémoire graphique et l’espace disque disponibles. Décrivez ensuite votre image dans le navigateur. Votre PC fait le calcul.',
      en: 'AIGen suggests a model based on available graphics memory and disk space. Describe your image in the browser and your PC generates it.',
    },
    highlight: {
      fr: 'Sous Windows, le studio local s’utilise sans compte. Avec un compte, vous pouvez aussi relier votre PC au site.',
      en: 'On Windows, the local studio works without an account. You can also sign in to link your PC to the website.',
    },
    problem: {
      fr: 'Un modèle peut occuper plusieurs gigaoctets. Mieux vaut savoir avant le téléchargement si la machine peut le faire tourner.',
      en: 'A model can take up several gigabytes. It helps to know whether the computer can run it before starting the download.',
    },
    role: {
      fr: 'J’ai développé l’interface TypeScript, l’API Python avec FastAPI et le programme qui exécute les tâches sur le PC. J’intègre des modèles tiers avec PyTorch et Diffusers.',
      en: 'I built the TypeScript interface, the Python API with FastAPI and the program that runs jobs on the PC. I integrate third-party models with PyTorch and Diffusers.',
    },
    decision: {
      fr: 'Le lanceur installe séparément le moteur de calcul et les modèles. Pour une première image sur processeur, AIGen propose un modèle qui génère l’image en quatre étapes.',
      en: 'The launcher installs the engine and models separately. For a first image on a CPU, AIGen recommends a model that generates the image in four steps.',
    },
    evidence: {
      fr: 'Les 13 tests de sélection couvrent notamment le manque de place et le calcul sur processeur. Lors d’un essai local en novembre 2026, le lanceur 386 et DreamShaper LCM ont produit une image de 512 × 512 pixels dans une machine virtuelle Windows 11 sans GPU en 828 s, téléchargements compris. Un second essai a vérifié la réouverture du PNG.',
      en: 'The 13 model selection tests cover low disk space and CPU generation, among other cases. In a local test in November 2026, launcher 386 and DreamShaper LCM produced a 512 × 512 image in a Windows 11 virtual machine without a GPU in 828 s, including downloads. A second test verified that the PNG reopened.',
    },
    limit: {
      fr: 'Ces essais ne mesurent ni le service public ni les performances sur GPU. En mode connecté, demandes et résultats passent par le serveur. En mode local, ils restent sur le PC. Le téléchargement des moteurs et modèles nécessite Internet.',
      en: 'These tests do not measure public service or GPU performance. In connected mode, requests and results pass through the server. In local mode they stay on the PC. Downloading engines and models requires internet access.',
    },
    stack: ['Python', 'FastAPI', 'PyTorch', 'Diffusers', 'TypeScript'],
    flow: [
      { fr: 'Navigateur', en: 'Browser' },
      { fr: 'API + tâches persistantes', en: 'API + persistent jobs' },
      { fr: 'Agent local associé', en: 'Paired local agent' },
      { fr: 'Runtime + modèles tiers', en: 'Runtime + third-party models' },
    ],
    links: [
      {
        label: {
          fr: 'Ouvrir AIGen',
          en: 'Open AIGen',
        },
        href: 'https://app.adrianguichard.dev/',
      },
    ],
    note: {
      fr: 'Code source privé.',
      en: 'Private source code.',
    },
  },
];

// Les études complémentaires sont indépendantes des trois chapitres principaux.
export const PUBLIC_STUDIES = CASE_STUDIES.filter(
  (study) => study.id === 'imagegeneratorlocal'
);
