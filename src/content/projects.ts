import type { Localized } from '@/i18n/dictionary';

/** Premier commit du projet : le mois pour les machines, la phrase pour la page. */
export interface Start {
  month: string;
  text: Localized;
}

/**
 * Catalogue des projets - SOURCE UNIQUE.
 *
 * Le DOM des sections, la navigation, la palette de commandes et les chapitres
 * animes se derivent de ce tableau. Chaque entree contient aussi une mini etude
 * de cas factuelle : probleme, role, defi et resultat.
 */
export interface Project {
  id: string;
  name: string;
  status: Localized;
  tagline: Localized;
  /** Idee directrice du chapitre dans la progression globale. */
  thesis: Localized;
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
  stack: string[];
  /** Une adresse par langue quand le produit en propose une. */
  links: { label: Localized; href: string | Localized; kind?: 'demo' }[];
  /** Captures de 1280 × 800 refaites par `tools/previews.mjs`, une par langue. */
  preview: { src: Localized; alt: Localized };
  start: Start;
  /**
   * Trois chiffres vérifiables, relevés le 24/12/2026. Un minimum plutôt qu'un
   * compte exact : la phrase reste vraie quand le produit grandit. Un écart, lui,
   * se reprend tel que publié : l'arrondir vers le bas le flatterait.
   */
  figures: { value: string | Localized; label: Localized }[];
  /** Precision honnete lorsque le code ou une demo ne sont pas publics. */
  linkNote?: Localized;
  accent: string;
}

const demo: Localized = { fr: 'Voir la démo', en: 'Open live demo' };
const code: Localized = { fr: 'Code source', en: 'Source code' };
const showcase: Localized = {
  fr: 'Présentation technique',
  en: 'Technical overview',
};
const live: Localized = { fr: 'Démo en ligne', en: 'Live demo' };
const preview = (id: string, alt: Localized): Project['preview'] => ({
  src: { fr: `/previews/${id}-fr.webp`, en: `/previews/${id}-en.webp` },
  alt,
});

export const PROJECTS: Project[] = [
  {
    id: 'galaxy',
    name: 'Galaxy',
    status: live,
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
    stack: ['TypeScript', 'Three.js', 'astronomy-engine', 'Playwright', 'Vite'],
    links: [
      // La démo s'ouvre sur Saturne, racontée ; l'accueil commence par un tutoriel.
      // L'anglais de Galaxy est à la racine : /en/ n'y est pas une adresse.
      {
        kind: 'demo',
        label: demo,
        href: {
          fr: 'https://galaxy.adrianguichard.dev/fr/?tour=cassini-saturn-titan',
          en: 'https://galaxy.adrianguichard.dev/?tour=cassini-saturn-titan',
        },
      },
      { label: code, href: 'https://github.com/Addey34/galaxy-3d' },
      {
        label: { fr: 'Méthodologie', en: 'Methodology' },
        href: {
          fr: 'https://galaxy.adrianguichard.dev/fr/methodology/',
          en: 'https://galaxy.adrianguichard.dev/methodology/',
        },
      },
    ],
    accent: '#e7b95c',
    preview: preview('galaxy', {
      fr: 'Saturne et ses anneaux dans Galaxy, avec la fiche de la planète.',
      en: 'Saturn and its rings in Galaxy, next to the planet’s data sheet.',
    }),
    start: {
      month: '2025-04',
      text: { fr: 'Depuis avril 2025', en: 'Since April 2025' },
    },
    figures: [
      // Page « Méthodologie » de Galaxy, tableau « Ce que montre l'application » :
      // 48 dates de 1900 à 2100, positions JPL embarquées (une tous les 4 jours),
      // interpolées puis comparées au JPL. Ne pas prendre les 3,55 km du tableau
      // détaillé : c'est une autre série de dates, plus flatteuse.
      {
        value: { fr: '3,92 km', en: '3.92 km' },
        label: {
          fr: 'd’écart moyen pour Saturne, positions NASA interpolées',
          en: 'average error for Saturn, interpolated from NASA data',
        },
      },
      // 107 fiches dans son plan du site.
      {
        value: '100+',
        label: {
          fr: 'astres et sondes à explorer',
          en: 'worlds and spacecraft to explore',
        },
      },
      // 30 récits dans son registre.
      { value: '25+', label: { fr: 'visites guidées', en: 'guided tours' } },
    ],
  },
  {
    id: 'ludora',
    name: 'Ludora',
    status: live,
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
    stack: ['TypeScript', 'Vite MPA', 'Nakama', 'Canvas', 'PWA'],
    links: [
      {
        kind: 'demo',
        label: demo,
        href: {
          fr: 'https://ludora.adrianguichard.dev/fr/',
          en: 'https://ludora.adrianguichard.dev/',
        },
      },
      { label: showcase, href: 'https://github.com/Addey34/ludora-showcase' },
    ],
    linkNote: {
      fr: 'La présentation technique est publique. Le code du client et du serveur reste privé.',
      en: 'The technical overview is public. The client and server code are private.',
    },
    accent: '#7dd3fc',
    preview: preview('ludora', {
      fr: 'Catalogue de jeux de Ludora.',
      en: 'Ludora game catalogue.',
    }),
    start: {
      month: '2026-06',
      text: { fr: 'Depuis juin 2026', en: 'Since June 2026' },
    },
    figures: [
      // 152 jeux sur la page d'accueil, chacun avec un mode en ligne : 56 au tour
      // par tour, 51 défis de score, 30 courses, 14 quiz et un duel en direct.
      {
        value: '150+',
        label: {
          fr: 'jeux en solo, tous avec un mode en ligne',
          en: 'solo games, each with an online mode',
        },
      },
      // 11 911 tests Vitest réussis, rejoués le 24/12/2026.
      {
        value: { fr: '11 000+', en: '11,000+' },
        label: { fr: 'tests automatisés', en: 'automated tests' },
      },
      // 316 adresses dans son plan du site, la moitié en français.
      {
        value: '300+',
        label: {
          fr: 'pages au total, en deux langues',
          en: 'pages in total, in two languages',
        },
      },
    ],
  },
  {
    id: 'magnotes',
    name: 'MagNotes',
    status: live,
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
    stack: ['React', 'TypeScript', 'MongoDB', 'Docker', 'Node'],
    links: [
      {
        kind: 'demo',
        label: demo,
        href: {
          fr: 'https://magnotes.adrianguichard.dev/app/?demo=1&lang=fr',
          en: 'https://magnotes.adrianguichard.dev/app/?demo=1&lang=en',
        },
      },
      { label: code, href: 'https://github.com/Addey34/magnotes-frontend' },
    ],
    linkNote: {
      fr: 'Le code de l’interface est public. Celui de l’API reste privé.',
      en: 'The interface code is public. The API code is private.',
    },
    accent: '#f0a6d8',
    preview: preview('magnotes', {
      fr: 'Tableau de notes dans la vue canvas de MagNotes.',
      en: 'A notes board in the MagNotes canvas view.',
    }),
    start: {
      month: '2025-08',
      text: { fr: 'Depuis août 2025', en: 'Since August 2025' },
    },
    figures: [
      // Canvas, Kanban, agenda et chronologie.
      {
        value: '4',
        label: { fr: 'vues des mêmes cartes', en: 'views of the same cards' },
      },
      {
        value: '3',
        label: {
          fr: 'imports : Trello, Notion, Markdown',
          en: 'imports: Trello, Notion, Markdown',
        },
      },
      // 749 tests Jest dans l'interface et 220 dans l'API, rejoués le 24/12/2026,
      // et 236 scénarios de navigateur (Playwright), comptés sans être rejoués.
      {
        value: { fr: '1 000+', en: '1,000+' },
        label: { fr: 'tests automatisés', en: 'automated tests' },
      },
    ],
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
  highlight: Localized;
  problem: Localized;
  role: Localized;
  decision: Localized;
  evidence: Localized;
  limit: Localized;
  stack: string[];
  links: Project['links'];
  note: Localized;
  start?: Start;
}

/** Dossier conservé, mais retiré de la page publique. */
const SITEGUARDIAN: CaseStudy = {
  id: 'siteguardian',
  name: 'SiteGuardian',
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
};

const AIGEN: CaseStudy = {
  id: 'imagegeneratorlocal',
  name: 'AIGen',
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
  links: [
    {
      label: {
        fr: 'Ouvrir AIGen',
        en: 'Open AIGen (in French)',
      },
      href: 'https://app.adrianguichard.dev/',
    },
  ],
  note: {
    fr: 'Code source privé.',
    en: 'Private source code.',
  },
  start: {
    // Premiers fichiers du projet : 19/12/2025. Le premier commit conservé
    // (05/09/2026) ne date que la remise sous Git, après un changement de PC.
    month: '2025-12',
    text: { fr: 'Depuis décembre 2025', en: 'Since December 2025' },
  },
};

/** Tous les dossiers, publiés ou non : le site n'importe que `PUBLIC_STUDIES`. */
export const CASE_STUDIES: readonly CaseStudy[] = [SITEGUARDIAN, AIGEN];
export const PUBLIC_STUDIES: readonly CaseStudy[] = [AIGEN];
