# Portfolio — Adrian Guichard (v2)

Portfolio scrollytelling **Vite + TypeScript strict**. Une scène Three.js persistante accompagne le récit sous une lampe fixe : du pendentif AG et de l'horloge jusqu'aux objets des projets et au contact.

**🌐 Site :** [www.adrianguichard.dev](https://www.adrianguichard.dev/)

## Documents français et anglais

`index.html` est le gabarit commun. Le plugin Vite utilise `tools/localizedHtml.ts`
et parse5 (build uniquement) pour produire `dist/index.html` en français et
`dist/en/index.html` en anglais, avec les mêmes bundles et assets. Les textes
viennent de `src/i18n/dictionary.ts` et `src/content/projects.ts` ; les métadonnées,
l’identité Person et les URLs sont centralisées dans `src/i18n/seo.ts`.
Le sitemap est généré depuis cette même configuration, sans fichier public concurrent.
Le serveur de développement rend également les deux documents explicitement.

L’URL fait autorité sur le stockage et la langue du navigateur. Le lien FR/EN
fonctionne sans JavaScript ; son amélioration progressive conserve le monde 3D,
les réglages et une position dans le récit. Précédent/suivant suit la langue de l’URL.

Cloudflare Pages doit recevoir tout `dist/`, y compris `en/index.html` et `404.html`.
Les chemins inconnus disposent ainsi d’une vraie 404 plutôt que du fallback SPA.
Aucune règle `_redirects` ajoutée : la normalisation native de `/en`, `/en/` et
`/en/index.html` reste à qualifier sur Cloudflare avant publication. Vite Preview
ne reproduit pas toutes ses règles. Les tests CSP appliquent localement la politique
existante de `public/_headers` ; ils ne prouvent pas la prise en compte du JSON-LD
par un moteur de recherche.

Validation ciblée : `pnpm verify`, puis `pnpm exec playwright test
e2e/seo-i18n.spec.ts e2e/visitor-entry.spec.ts --workers=1`. Pour contrôler le build,
servir `dist` avec `pnpm preview` et définir `E2E_BASE_URL` sur son URL exacte.
Les vingt captures de revue du récit sont activables avec `SEO_VISUAL_CAPTURE=1` ;
les assertions fonctionnelles restent actives sans cette option, notamment en CI.

GitHub Actions (`.github/workflows/ci.yml`) exécute `pnpm verify`, l'audit des
dépendances de production et l'analyse de secrets (Gitleaks) sur tout l'historique.
Les campagnes Playwright (desktop, Android Pixel 7, iPhone 13 WebKit) sont qualifiées
en local avant fusion. `E2E_REPORT_DIR` active les rapports JUnit/JSON ; les traces
DOM/réseau et la capture automatique sont conservées seulement en cas d'échec, sans
vidéo, sources Git ou retry automatique.
Les scénarios de liens linguistiques utilisent le bouton d’accès anticipé et gardent
les téléchargements GLB en attente pendant leurs interactions. Le test distinct
de bascule 3D charge les vrais modèles et contrôle le canvas et le ticker.
Les traversées complètes FR et EN ont chacune un cas et un budget indépendants ;
elles chargent les vrais modèles depuis Galaxy puis visitent les dix sections,
du héros au contact. Le budget individuel de 180 secondes reste inchangé.

## Formulaire de contact

**État de la version locale** — Le formulaire et le service ont été testés avec des
courriels simulés. Le routage public, la configuration SMTP et la réception réelle
restent à valider avant de considérer l’envoi comme opérationnel.

| Action | Comportement |
| --- | --- |
| Cliquer sur l’adresse ou le lien @ | Ouvre la messagerie du visiteur via `mailto:`. Le visiteur y confirme l’envoi. Ce lien reste disponible sans JavaScript. |
| Cliquer sur « Écrire un message » | Déplie les champs dans le bouton doré. Fermer puis rouvrir le formulaire conserve la saisie sur la page. |
| Cliquer sur « Envoyer le message » | Valide le nom, l’adresse et le message, puis transmet le formulaire au serveur sans ouvrir de messagerie. |

Le navigateur appelle `POST /api/contact` sur le domaine de la page. Le serveur
vérifie les champs et envoie un courriel en texte brut. [L’adresse commune](functions/address.json)
`contact@adrianguichard.dev` sert d’expéditeur et de destinataire. L’adresse
du visiteur figure dans `Reply-To` pour lui répondre depuis la boîte de contact.
L’objet reprend le type de demande et, le cas échéant, la prestation choisie.

### Préparer et tester en local

Depuis la racine du dépôt, utiliser Node.js 22 pour le service. Les dépendances
du site et celles de la fonction ont des fichiers de verrouillage distincts.

```bash
pnpm install
npm ci --prefix functions
npm test --prefix functions
pnpm dev
```

Ouvrir l’URL affichée par Vite avec le fragment `#contact` sur `localhost` ou
`127.0.0.1`. Les serveurs de développement et de prévisualisation Vite exposent
la route locale. Sans configuration SMTP, une demande valide renvoie `503` et
la saisie reste disponible. Les tests du service simulent le transport SMTP.
Les tests Playwright interceptent les demandes via [captureContact](e2e/entry-module.ts).
La commande `pnpm verify` et les tests du service se lancent séparément.

Pour un essai avec un serveur mail, définir les variables suivantes dans
l’environnement du processus **avant** de lancer Vite. Les noms figurent dans
[.env.example](.env.example). Garder les identifiants côté serveur, sans préfixe
`VITE_` et hors du dépôt.

| Variable | Valeur attendue |
| --- | --- |
| `SMTP_HOST` | Nom d’hôte du serveur d’envoi |
| `SMTP_PORT` | `465` par défaut avec TLS immédiat, ou `587` avec STARTTLS obligatoire |
| `SMTP_USER` | Identifiant du compte autorisé à envoyer depuis l’adresse de contact |
| `SMTP_PASSWORD` | Mot de passe du compte SMTP |

### Raccorder le domaine public

En production, `POST /api/contact` est servi par la fonction Cloudflare Pages
[cloudflare/functions/api/contact.js](cloudflare/functions/api/contact.js). Elle
applique les mêmes règles que le service local ([functions/mail.js](functions/mail.js)) :
champs, origines, taille, limite de cinq demandes par minute et par adresse IP.
Elle envoie le courriel par l’API transactionnelle de Brevo, où le domaine
`adrianguichard.dev` est authentifié (SPF et DKIM `brevo1`/`brevo2`).

1. Dans Brevo, créer une clé API (SMTP & API → Clés API). Si la restriction
   « Adresses IP autorisées » est active, la désactiver pour l’API : les appels
   partent des serveurs Cloudflare, dont l’adresse varie.
2. Dans Cloudflare (Workers & Pages → portfolio → Paramètres → Variables et secrets),
   ajouter le secret `BREVO_API_KEY` en production, et en prévisualisation pour
   les essais. Ne jamais le placer dans le dépôt ni dans `.env.example`.
3. Publier avec `pnpm deploy:pages` (ou `pnpm deploy:pages:preview`). Le script
   lance Wrangler depuis `cloudflare/`, pour qu’il ne compile pas le dossier
   `functions/` de Firebase. Les prévisualisations `*.portfolio-4co.pages.dev`
   acceptent le formulaire depuis leur propre origine.
4. Lors d’un essai réel autorisé, vérifier la confirmation à l’écran, la réception
   dans la boîte de contact et le destinataire proposé par « Répondre ».

La fonction Firebase [contact](functions/index.js) et la réécriture de
[firebase.json](firebase.json) restent une alternative si le site passe sur
Firebase Hosting (mot de passe SMTP en secret `SMTP_PASSWORD`).

### Interpréter le résultat

| Résultat | Effet |
| --- | --- |
| `200` avec `{"sent":true}` | Le serveur SMTP a accepté le destinataire. Les champs sont vidés. La réception dans la boîte reste à vérifier séparément. |
| `400` | Vérifier les champs, notamment les valeurs vides et le format du courriel. |
| `429` | Attendre une minute. La limite habituelle est de cinq tentatives par adresse IP et par instance sur cette période. |
| `503`, erreur réseau ou réponse inattendue | Le formulaire conserve la saisie. Vérifier la route et la clé Brevo (ou les paramètres SMTP en local). L’adresse reste accessible sous le formulaire. |

## Le parti pris technique : un scroll coordonné

La fluidité dépend notamment de l'appareil et du coût de la scène. Deux choix structurent le parcours :

1. **Lenis** lisse le défilement et **le ticker GSAP** pilote Lenis, ScrollTrigger et le monde 3D. Les chapitres ne possèdent pas leur propre écouteur de scroll.
2. Les animations DOM privilégient **`transform` et `opacity`** ; les déclarations temporaires `will-change` sont retirées après usage.

Voir [`src/core/SmoothScroll.ts`](src/core/SmoothScroll.ts) — c'est la pièce maîtresse.

## Stack

| Lib                  | Rôle                                                    |
| -------------------- | ------------------------------------------------------- |
| Vite                 | Build, développement et route locale du formulaire     |
| Firebase Functions   | Fonction HTTP de contact configurée dans le dépôt      |
| Nodemailer           | Envoi SMTP côté serveur                               |
| TypeScript           | Typage strict (`noUnusedLocals` / `noUnusedParameters`) |
| Three.js             | Un seul monde WebGL et des objets 3D par chapitre       |
| `VisualDirector`     | État visuel commun piloté par les sections et le scroll |
| GSAP + ScrollTrigger | Scrub des chapitres, reveals batchés, ticker maître     |
| Lenis                | Smooth-scroll normalisé (anti-jank)                     |
| View Transitions API | Cross-fade du contenu au changement de langue           |

Le contenu HTML, les liens et la navigation restent accessibles si WebGL n'est pas disponible. Le monde 3D respecte `prefers-reduced-motion` et les réglages de l'utilisateur.

## Le cœur du design : une chaîne de métamorphoses

La lampe reste fixe tandis que les objets se succèdent et se transforment. Les formes de projet évoquent leur sujet sans recopier leurs interfaces :

- **Galaxy** — astrolabe et orbites.
- **Ludora** — dé ancien et tuiles de plateau.
- **MagNotes** — grimoire et notes en lévitation.

Le héros ouvre sur le pendentif AG, puis révèle l'horloge éditable dans Blender. Ses pièces s'écartent et deviennent les quatre modules du cube des stacks, associés à 24 technologies dans le HTML. Suivent le monolithe Solutions, les sceaux des projets, leurs objets, les artefacts des études et la lettre de contact. Le texte reste lisible indépendamment du décor.

### Direction des prochaines itérations

- Varier le geste du scroll selon chaque passage ; éviter un morphing identique répété partout.
- Affiner la lisibilité des quatre familles de stacks et de leurs liens aux projets.
- Travailler le trajet inverse, la lumière, la taille mobile et le coût GPU sur de vrais appareils.
- Préserver la reconnaissance des projets sans faux raccord ni reproduction factice de leurs UI.

## Commandes

```bash
pnpm install
pnpm dev            # serveur de dev ; ouvrir l'URL imprimée par Vite
pnpm build          # tsc --noEmit puis build de production → dist/
pnpm preview        # servir le build localement
pnpm typecheck      # vérification de types seule
pnpm test           # tests unitaires Vitest
pnpm exec playwright install chromium webkit  # une fois sur le poste
pnpm test:e2e       # parcours responsive desktop, Android et iPhone émulés
pnpm lint           # ESLint (flat config) ; lint:fix pour corriger
pnpm format         # Prettier
pnpm verify         # tests + format:check + lint + typecheck + build
```

`src/chapters/`, `src/visual/SignalField.ts` et `src/ui/MagneticCursor.ts` conservent les prototypes Canvas et curseur. Ils ne sont pas chargés par le parcours public actuel.

Pour contrôler une prévisualisation publiée, définir `E2E_BASE_URL` avec son URL
avant `pnpm test:e2e` ; Playwright utilise alors cette adresse sans lancer Vite.

## Architecture

```
src/
├── main.ts                 # Racine de composition : câble tout sur la boucle unique
├── style.css               # Design tokens + styles
├── core/
│   ├── SmoothScroll.ts      # Lenis + ticker GSAP + pont ScrollTrigger (anti-jank)
│   ├── reveals.ts           # Reveals à l'entrée du viewport (ScrollTrigger.batch)
│   ├── scrollScenes.ts      # Parallaxe du héros (scrub)
│   └── motion.ts            # Garde-fou prefers-reduced-motion
├── i18n/
│   ├── dictionary.ts        # Dictionnaire FR/EN — SOURCE UNIQUE des textes d'UI
│   └── index.ts             # t()/tl(), toggle, registre dynamique, View Transition
├── visual/
│   ├── VisualDirector.ts    # État artistique global + transitions entre univers
│   ├── StoryWorld3D.ts      # Renderer WebGL unique, géométries et formes projet
│   └── types.ts             # Contrat VisualState partagé par tous les rendus
├── ui/
│   ├── CommandPalette.ts    # Palette Ctrl/⌘+K : navigation, langue, liens
│   ├── ControlPanel.ts      # Réglages ⚙ : décor, pointeur, mouvement (persistés)
│   └── SectionRail.ts       # Navigation et progression entre les sections
├── content/
│   ├── projects.ts          # Catalogue des projets — SOURCE UNIQUE
│   └── renderProjects.ts    # Construit le DOM des chapitres depuis la source unique
└── utils/
    └── FPSCounter.ts        # Sonde FPS (dev only) — détecte les chutes de perf
```

### Ajouter une langue

Une entrée par clé dans `src/i18n/dictionary.ts` (les nœuds `[data-i18n]` du HTML
et tout le contenu localisé `{ fr, en }` de `projects.ts` suivent automatiquement).

### Ajouter un projet (le chemin évolutif)

1. Ajouter une entrée dans `PROJECTS` (`src/content/projects.ts`) : contenu, liens, navigation et palette en dérivent.
2. Ajouter sa signature abstraite dans `StoryWorld3D` et sa cible dans `VisualDirector`, puis vérifier les transitions aller et retour.

## Budget performance (les garde-fous « œil aguerri »)

- Le renderer partage un seul canvas et limite sa surface à 1,6 million de pixels (1 million en mode léger). Le DPR est plafonné à 1,5 sur grand écran, 2 en compact et 1 en mode léger. La cadence vise 45 i/s hors horloge visible, 20 i/s en mode léger ; l'horloge visible n'a pas ce plafond de 45 i/s.
- `prefers-reduced-motion` : Lenis désactivé, reveals instantanés et une composition fixe par scène.
- Le build sépare Three.js du code applicatif. Des mesures sur appareils réels ont été réalisées en octobre 2026 ; elles ne remplacent pas un contrôle après de futurs changements.
- Sonde FPS visible en dev avec `?fps` pour repérer les chutes du ticker JS.

## Fonctionnalités

- **Un monde 3D continu** — une lampe et des objets liés par les transitions du récit.
- **i18n FR/EN** — bascule instantanée (HUD ou palette), persistée, sans framework
  ; le contenu se cross-fade via la View Transitions API.
- **Panneau de réglages ⚙** — visibilité du décor, réaction au pointeur et mouvement 3D persistés.
- **Direction visuelle unifiée** — le pendentif AG devient une horloge, puis ses pièces ouvrent la suite du récit.
- **Command palette Ctrl/⌘+K** — navigation vers sections/projets, changement de
  langue, liens externes ; filtrage et navigation clavier, focus restauré (a11y).
- **[Formulaire de contact](#formulaire-de-contact)** — saisie et confirmation en français et en anglais, avec un lien de messagerie indépendant.

## Pistes suivantes

- Affiner les formes, matériaux et mouvements propres à chaque chapitre ; mesurer les performances sur mobile.
- Vérifier régulièrement les parcours accessibles, les transitions inverses et les appareils mobiles après les changements visuels.

## Intégration GitHub

Le portfolio utilise l’API REST publique de GitHub pour afficher des informations
à jour sur le profil `Addey34` et son activité publique récente.

- API : `https://api.github.com`
- Données : profil public + dépôts publics appartenant au compte
- Authentification : aucune, uniquement des données publiques
- Cache navigateur : 30 minutes pour limiter les requêtes

L’intégration est conçue avec un fallback silencieux : une indisponibilité ou un
rate-limit GitHub n’empêche jamais le portfolio de fonctionner.

## Licence

**Tous droits réservés.** Le code est public pour être lu et évalué, mais aucune
licence n’est accordée : copie, modification, republication ou réutilisation
(y compris pour un portfolio personnel) interdites sans autorisation écrite.
Détails dans [LICENSE](LICENSE). Les versions antérieures étaient publiées sous
PolyForm Noncommercial 1.0.0.
