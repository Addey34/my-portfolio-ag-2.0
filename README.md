# Portfolio — Adrian Guichard

Un récit à faire défiler, en français et en anglais, accompagné d’une seule scène 3D. Chacun des onze chapitres a sa sculpture : un monogramme, un chronomètre à l’heure, une baie de serveurs, un métier à tisser, une galaxie…

**Site : [www.adrianguichard.dev](https://www.adrianguichard.dev/)**

- **Un seul moteur 3D, aucun modèle téléchargé.** Les sculptures sont écrites en TypeScript et construites pièce par pièce dans le navigateur.
- **Le contenu d’abord.** Les deux pages arrivent complètes du serveur. Elles se lisent sans JavaScript ni WebGL.
- **Une seule horloge.** Le défilement, les animations et la 3D avancent sur le même ticker GSAP.
- **Un geste par passage.** Entre deux chapitres, chaque sculpture entre et sort à sa façon : l’ascenseur, la toupie, la page qu’on tourne…
- **Aucun service tiers côté visiteur.** Ni mesure d’audience, ni police distante, ni script externe.
- **Un dossier prêt à envoyer.** Un CV d’une page, en français et en anglais, reprend le contenu du site. Imprimée, la page elle-même devient un document de trois ou quatre feuilles, détails des projets et adresses compris.

## Démarrer

Node.js 22 ou plus, et pnpm.

```bash
pnpm install
pnpm dev        # ouvrir l’adresse affichée par Vite
```

| Commande | Rôle |
| --- | --- |
| `pnpm dev` | Serveur de développement, avec la route locale du formulaire |
| `pnpm build` puis `pnpm preview` | Construire le site dans `dist/`, puis le servir |
| `pnpm verify` | Tests unitaires, Prettier, ESLint, TypeScript et build |
| `pnpm test:e2e` | Parcours Playwright sur ordinateur, Android et iPhone émulés |
| `pnpm test:ios` | Parcours sur iPhone réels par BrowserStack (identifiants dans `.env`) |
| `node tools/measure.mjs [url] [essais]` | Mesurer un build : affichage, blocage, cadence par chapitre |
| `node tools/share-images.mjs [url]` | Refaire l’aperçu de partage et les icônes depuis le site |
| `node tools/previews.mjs [projet]` | Refaire les aperçus des projets depuis leurs sites, en français et en anglais |
| `node tools/cv.mjs` | Refaire les deux CV en PDF depuis le contenu du site |
| `pnpm deploy:pages` | Publier sur Cloudflare Pages |

Avant la première campagne Playwright : `pnpm exec playwright install chromium webkit`.

## Architecture

```
index.html, 404.html        Gabarit commun aux deux langues, page introuvable
src/
├── main.ts                 Premier script : écran d’attente, puis application et 3D en parallèle
├── app.ts                  Composition : assemble les modules sur le ticker unique
├── content/                Projets, compétences, contributions : sources uniques
├── i18n/                   Textes FR/EN, bascule de langue, métadonnées
├── core/                   Défilement, apparitions, passages entre chapitres
├── ui/                     Sommaire, palette de commandes, réglages, formulaire
├── visual/
│   ├── VisualDirector.ts   Seule source de l’état visuel
│   ├── StoryWorld3D.ts     Seul moteur de rendu : tampon, caméra, préparation
│   ├── journey/            Mise en scène : récit, mise en page, poses, lumière
│   └── sculptures/         Les onze sculptures et leurs formes communes
├── style.css, styles/      Jetons de design, puis une feuille par sujet, impression comprise
└── utils/                  Sonde de cadence, en développement seulement
tools/                      Génération des pages, mesures, publication
functions/, cloudflare/     Service d’envoi du formulaire
public/_headers             Politique de sécurité et cache
```

### Le trajet d’une image

1. [`SmoothScroll`](src/core/SmoothScroll.ts) lisse le défilement et fait avancer Lenis, ScrollTrigger et la 3D sur `gsap.ticker`. Aucun chapitre n’écoute le défilement pour son compte.
2. [`story.ts`](src/visual/journey/story.ts) traduit la position dans la page en une sculpture et une phase : arrivée, lecture, départ.
3. [`layout.ts`](src/visual/journey/layout.ts) place la sculpture à côté du texte sur grand écran et en paysage, au-dessus en portrait : toujours hors de la colonne de lecture. [`gestures.ts`](src/visual/journey/gestures.ts) donne à chaque passage son mouvement, nul pendant la lecture et rejoué à l’envers en remontant.
4. [`FrameGovernor`](src/visual/journey/FrameGovernor.ts) choisit la cadence et la définition d’après le temps de calcul mesuré.
5. [`StoryWorld3D`](src/visual/StoryWorld3D.ts) dessine, et prépare les sculptures suivantes pendant les moments calmes.

En développement, `?fps` affiche la cadence de la page et celle de la 3D pendant qu’on défile. `?trace` ouvre `window.__journey`, la lecture de l’état de la scène utilisée par les tests.

### Faire évoluer le contenu

| Ajouter | Où |
| --- | --- |
| Un projet | Une entrée dans [`projects.ts`](src/content/projects.ts) ; le chapitre, la palette et les données structurées en découlent. Sa sculpture va dans `visual/sculptures/`, puis dans [`pieces.ts`](src/visual/journey/pieces.ts). |
| Une compétence | [`skills.ts`](src/content/skills.ts) ; la page et la baie de serveurs la reprennent. |
| Une contribution open source | [`contributions.ts`](src/content/contributions.ts), avec les liens qui la prouvent. |
| Une ligne du CV | [`resume.ts`](src/content/resume.ts). Projets, compétences et contributions y sont repris. |
| Un texte d’interface | Une clé par langue dans [`dictionary.ts`](src/i18n/dictionary.ts). |

Après un changement qui touche le CV, lancer `node tools/cv.mjs` : `pnpm verify` échoue tant que les PDF ne correspondent plus au contenu.

## Performances

Mesures du 23 décembre 2026. « Avant » est la version précédente ([`486a5a0`](https://github.com/Addey34/my-portfolio-ag-2.0/commit/486a5a0)), mesurée au même endroit et en alternance.

| En ligne, Lighthouse 12 mobile | Avant | Après |
| --- | ---: | ---: |
| Note de performance | 60 | 91 |
| Premier affichage | 2,66 s | 2,49 s |
| Temps de blocage | 1 975 ms | 185 ms |
| Décalage de mise en page (CLS) | 0,129 | 0 |
| Poids chargé | 763 Ko | 389 Ko |

| En local, images 3D par seconde en défilant | Avant | Après |
| --- | ---: | ---: |
| Pixel 7 émulé, sans bride | 14 | 43 |
| Ordinateur, 1440 × 900 | 35 | 60 |

L’accessibilité, les bonnes pratiques et le référencement obtiennent 100.

Lighthouse note l’affichage du texte et la réactivité. Le visiteur, lui, attend l’ouverture : l’accueil avec sa sculpture. La version actuelle l’avance encore par rapport à [`9d1a72f`](https://github.com/Addey34/my-portfolio-ag-2.0/commit/9d1a72f), celle de la colonne « Après ».

| En local, HTTP/2, de l’adresse à l’ouverture | `9d1a72f` | Actuelle |
| --- | ---: | ---: |
| Pixel 7 émulé, processeur ÷ 4, 4G lente | 3,05 s | 2,61 s |
| Pixel 7 émulé, processeur ÷ 4, 10 Mb/s | 1,89 s | 1,65 s |
| Ordinateur, sans bride | 0,32 s | 0,28 s |

Ces chiffres comparent deux versions sur un même ordinateur : ils ne prédisent pas la cadence d’un vrai téléphone. `node tools/measure.mjs` refait les mesures locales.

Ce qui y contribue :

- Un premier script de moins de 4 Ko passe avant la première image et y place l’écran d’attente. L’application se télécharge avec les styles ; la 3D part dès que cette image est à l’écran, sans la retarder.
- Un lien vers un chapitre l’ouvre aussitôt, sans écran d’attente et dans sa mise en page finale. Sa sculpture le rejoint.
- Les sculptures se préparent une à une, en étapes courtes : d’abord celle du chapitre affiché, puis les autres pendant les moments calmes.
- Le tampon est limité à 3,7 millions de pixels (1 million en économie de données). La définition baisse d’un palier si l’appareil ne suit pas.
- Au repos, la scène passe à une image sur deux. Un onglet masqué ne dessine rien.
- Les animations de la page n’utilisent que `transform` et `opacity`.
- Rien ne se décale au chargement : la place des commandes est réservée dès le HTML, et les polices de secours ont la largeur des nôtres.

## Accessibilité

- Navigation complète au clavier, focus visible. La palette (`Ctrl K` ou `⌘ K`) trouve une section, un projet ou une technologie, avec ou sans accents. Un lien interne emmène aussi le focus au titre de sa destination.
- `prefers-reduced-motion` : défilement natif, textes immédiats, sculptures immobiles dont l’heure reste juste.
- Chaque sculpture a une description textuelle ; le canvas lui-même est ignoré des lecteurs d’écran.
- Sans WebGL, la page garde tout son contenu et toutes ses commandes.

## Langues et référencement

`index.html` est le gabarit commun. Le plugin Vite appelle [`localizedHtml.ts`](tools/localizedHtml.ts) pour produire `dist/index.html` et `dist/en/index.html`, avec les mêmes fichiers. L’adresse seule décide de la langue. Le lien FR/EN fonctionne sans JavaScript ; avec, il conserve la scène, les réglages et la position de lecture.

Le build génère aussi les données structurées, `sitemap.xml` et `/.well-known/security.txt`, datés de la version. Une adresse inconnue reçoit `404.html` avec le bon statut.

## Sécurité

[`public/_headers`](public/_headers) définit la politique appliquée par Cloudflare : scripts, styles, polices et requêtes limités au site, aucun script en ligne, aucune intégration dans une autre page. Les tests chargent le site sous cette politique. Le serveur de développement ne l’applique pas.

Signaler un problème : [contact@adrianguichard.dev](mailto:contact@adrianguichard.dev).

## Formulaire de contact

| Action | Effet |
| --- | --- |
| Cliquer sur l’adresse | Ouvre la messagerie du visiteur. Fonctionne sans JavaScript. |
| « Écrire un message » | Déplie le formulaire. La saisie est conservée si on le referme. |
| « Envoyer le message » | Vérifie les champs, puis appelle `POST /api/contact`. |

En production, la route est servie par la fonction Cloudflare Pages [`contact.js`](cloudflare/functions/api/contact.js), qui envoie un courriel en texte brut par l’API de Brevo. L’adresse du visiteur figure dans `Reply-To`. Les règles sont communes à tous les services ([`mail.js`](functions/mail.js)) : champs, origine, taille, cinq demandes par minute et par adresse IP.

| Réponse | Sens |
| --- | --- |
| `200` | Le service d’envoi a accepté le message. |
| `400` | Un champ est vide ou mal formé. |
| `403` | La demande vient d’un autre site. |
| `429` | Trop de demandes : attendre une minute. |
| `503` | Envoi indisponible. La saisie reste en place, l’adresse aussi. |

### Garder la clé d’envoi active

Brevo désactive une clé restée 90 jours sans appel réussi, et un formulaire de portfolio peut attendre plus longtemps que cela. Chaque lundi, [`contact-key.yml`](.github/workflows/contact-key.yml) interroge `GET /api/health` ([`health.js`](cloudflare/functions/api/health.js)), qui confie à Brevo un envoi d’essai par le même chemin que le formulaire. Brevo le valide sans l’expédier, et la réponse ne dit que `ready: true` ou `false`. En cas de refus, la tâche échoue et GitHub prévient par courriel ; le motif s’affiche dans les journaux en temps réel du déploiement, sur Cloudflare.

La clé n’a besoin que d’un accès restreint : la ressource « Transactional email », au niveau All.

GitHub suspend les tâches planifiées d’un dépôt public après 60 jours sans activité. Il prévient avant ; un bouton de l’onglet Actions la relance.

### Tester en local

```bash
npm ci --prefix functions
npm test --prefix functions
pnpm dev
```

Sans configuration, une demande valide renvoie `503`. Pour un véritable essai, définir `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER` et `SMTP_PASSWORD` dans l’environnement **avant** de lancer Vite (voir [`.env.example`](.env.example)). Ne jamais les préfixer par `VITE_` ni les ajouter au dépôt.

## Tests

- **Vitest** couvre les règles : récit, mise en page, géométrie, contenu, pages générées, règles des jeux.
- **Playwright** rejoue les parcours sur Chromium ordinateur, Chromium Android et WebKit iPhone : lecture, clavier, langues, formulaire, vue 3D, perte du contexte graphique, mouvement réduit. `E2E_BASE_URL` cible un site déjà servi, `E2E_HARDWARE=1` utilise la carte graphique, `E2E_REPORT_DIR` écrit les rapports JUnit et JSON.
- **GitHub Actions** ([`ci.yml`](.github/workflows/ci.yml)) lance `pnpm verify`, l’audit des dépendances et la recherche de secrets. Les parcours Playwright sont joués en local avant fusion.

L’émulation ne remplace pas un téléphone : la fluidité réelle se vérifie avec `pnpm test:ios` ou sur l’appareil.

## Publication

Depuis `main`, sans modification en attente :

1. `pnpm deploy:pages:preview` publie une prévisualisation, non indexée.
2. `pnpm deploy:pages` met le site en ligne.

[`deploy-pages.mjs`](tools/deploy-pages.mjs) lance Wrangler depuis `cloudflare/`, pour qu’il ignore le dossier `functions/` de Firebase. Le secret `BREVO_API_KEY` se définit dans Cloudflare (Workers & Pages → portfolio → Paramètres → Variables et secrets).

[`functions/index.js`](functions/index.js) et [`firebase.json`](firebase.json) restent disponibles si le site passait sur Firebase Hosting.

## Licence

**Tous droits réservés.** Le code est public pour être lu et évalué, mais aucune
licence n’est accordée : copie, modification, republication ou réutilisation
(y compris pour un portfolio personnel) interdites sans autorisation écrite.
Détails dans [LICENSE](LICENSE). Les versions antérieures étaient publiées sous
PolyForm Noncommercial 1.0.0.
