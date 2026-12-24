import type { Localized } from '@/i18n/dictionary';

/**
 * Contributions open source - SOURCE UNIQUE.
 *
 * Chaque entrée dit ce qui a été trouvé, ce que le projet en a fait, et mène à
 * la discussion publique. Un correctif écrit par un mainteneur est présenté
 * comme tel : aucun commit amont ne nous est attribué. Statuts relus sur GitHub
 * le 24/12/2026. Pour les revoir, chercher `involves:Addey34` et pas seulement
 * `author:` (une enquête peut répondre au signalement d'un autre), puis lire les
 * notes des versions publiées.
 */
export interface Contribution {
  id: string;
  project: string;
  /** Livré, corrigé mais pas encore publié, ou encore ouvert. */
  outcome: 'shipped' | 'upcoming' | 'open';
  status: Localized;
  title: Localized;
  text: Localized;
  links: { label: Localized; href: string }[];
}

const report: Localized = { fr: 'Signalement', en: 'Report' };
const fix: Localized = { fr: 'Correctif', en: 'Fix' };

export const CONTRIBUTIONS: Contribution[] = [
  {
    id: 'three-void-calls',
    project: 'Three.js',
    outcome: 'shipped',
    status: { fr: 'Corrigé dans r188', en: 'Fixed in r188' },
    title: {
      fr: 'Un appel de shader disparaissait sans erreur',
      en: 'A shader call vanished without an error',
    },
    text: {
      fr: 'Le compilateur de shaders pouvait oublier l’appel d’une fonction qui ne renvoie rien. J’ai proposé un correctif et ses tests ; le projet a retenu une version écrite par son équipe.',
      en: 'The shader compiler could drop the call to a function that returns nothing. I proposed a fix with its tests; the project kept a version written by its own team.',
    },
    links: [
      {
        label: { fr: 'Ma proposition', en: 'My proposal' },
        href: 'https://github.com/mrdoob/three.js/pull/35848',
      },
      { label: fix, href: 'https://github.com/mrdoob/three.js/pull/35933' },
    ],
  },
  {
    id: 'playwright-rotated-click',
    project: 'Playwright',
    outcome: 'shipped',
    status: { fr: 'Corrigé dans la 1.66', en: 'Fixed in 1.66' },
    title: {
      fr: 'Un clic échouait sur un bouton incliné',
      en: 'A click failed on a rotated button',
    },
    text: {
      fr: 'Si le bouton dépassait de l’écran, le clic expirait sur les trois moteurs. J’ai publié un cas minimal ; le correctif de l’équipe a été fusionné le jour même.',
      en: 'When the button ran past the edge of the screen, the click timed out in all three engines. I published a minimal case; the team’s fix was merged the same day.',
    },
    links: [
      {
        label: report,
        href: 'https://github.com/microsoft/playwright/issues/44598',
      },
      {
        label: fix,
        href: 'https://github.com/microsoft/playwright/pull/44608',
      },
    ],
  },
  {
    id: 'webkit-certificate-dates',
    project: 'WebKit',
    outcome: 'shipped',
    status: {
      fr: 'Corrigé dans Playwright 1.66.1',
      en: 'Fixed in Playwright 1.66.1',
    },
    title: {
      fr: 'Des dates de certificat décalées d’une heure',
      en: 'Certificate dates off by one hour',
    },
    text: {
      fr: 'Sous Windows, l’heure d’été faussait ces dates. L’équipe de Playwright a corrigé WebKit, puis j’ai vérifié le résultat sur mon PC : 36 comparaisons, aucun écart.',
      en: 'On Windows, daylight saving time skewed these dates. The Playwright team fixed WebKit, then I checked the result on my PC: 36 comparisons, no difference.',
    },
    links: [
      {
        label: report,
        href: 'https://github.com/microsoft/playwright/issues/44578',
      },
      // Le ticket annonce la 1.67 ; les notes de la 1.66.1 citent bien r2410.
      { label: fix, href: 'https://bugs.webkit.org/show_bug.cgi?id=334792' },
    ],
  },
  {
    id: 'molstar-crystal-symmetry',
    project: 'Mol*',
    outcome: 'shipped',
    status: { fr: 'Corrigé dans la 5.14', en: 'Fixed in 5.14' },
    title: {
      fr: 'Des atomes s’affichaient au mauvais endroit',
      en: 'Atoms were drawn in the wrong place',
    },
    text: {
      fr: 'Un nom de symétrie n’était plus reconnu dans certains fichiers de cristaux. J’ai trouvé la cause et testé un correctif ; l’équipe l’a repris et me remercie dans ses notes de version.',
      en: 'One symmetry name was no longer recognized in some crystal files. I found the cause and tested a fix; the team picked it up and thanks me in its release notes.',
    },
    links: [
      // D'abord les notes, qui prouvent la publication : le ticket reste ouvert.
      {
        label: { fr: 'Notes de version', en: 'Release notes' },
        href: 'https://github.com/molstar/molstar/releases/tag/v5.14.0',
      },
      {
        label: { fr: 'Mon analyse', en: 'My analysis' },
        href: 'https://github.com/molstar/molstar/issues/2090',
      },
    ],
  },
];
