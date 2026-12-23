# Atelier Blender

**État (décembre 2026).** Les sculptures du site sont écrites en TypeScript dans `src/visual/sculptures/`. Le site ne charge aucun modèle Blender. Les sources `.blend` et leurs exports restent dans `assets/blender/`, hors de la publication. Ce guide sert à les consulter, à les reprendre ou à créer un nouvel objet.

Il s'adresse à Adrian comme aux agents (Codex, Claude Code, OpenCode). La source de vérité d'un objet Blender est son fichier `.blend`. Le `.glb` en est un export. Les PNG servent à discuter de la direction visuelle, pas à prouver le rendu WebGL.

## Démarrage

Sur ce PC, Blender 5.2 LTS est installé dans `C:\Program Files\Blender Foundation\Blender 5.2\blender.exe`. L'outil cherche aussi `blender.exe` dans le `PATH`. Après un déplacement ou une mise à jour, définir `BLENDER_EXE` avec le nouveau chemin.

Depuis la racine du dépôt, dans PowerShell :

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\blender.ps1 doctor
```

La politique d'exécution PowerShell de ce PC bloque l'appel direct à un `.ps1` ; cette commande ne change pas la politique du système. Le résultat contient `BLENDER_BRIDGE_JSON` avec la version de Blender et de Python.

## Commandes

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\blender.ps1 inspect -BlendFile assets/blender/clock.blend
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\blender.ps1 render -BlendFile assets/blender/clock.blend -Output docs/private/clock-preview.png
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\blender.ps1 export -BlendFile assets/blender/clock.blend -Output assets/blender/exports/clock.glb
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\tools\blender.ps1 script -BlendFile assets/blender/clock.blend -Script tools/edit_clock.py
```

- `inspect` énumère objets, matériaux, collections, animations et images externes manquantes.
- `render` utilise la caméra et les réglages de rendu enregistrés dans le `.blend`.
- `export` prend la collection `WEB_EXPORT` et exclut caméras et lumières.
- `script` lance un script `bpy`. Sans `-BlendFile`, il part du fichier de démarrage de Blender.

Les commandes affichent le chemin et la taille du fichier créé. Une erreur Python fait échouer la commande.

## Règles d'une scène

- Un seul `.blend` éditable par scène, dans `assets/blender/`.
- Une collection nommée exactement `WEB_EXPORT`, avec uniquement les objets destinés au site. Caméras, lumières et fonds restent dehors.
- Les images des matériaux sont empaquetées dans le `.blend`, ou conservées avec lui sous des chemins relatifs.
- Un script qui change la source l'enregistre explicitement (`bpy.ops.wm.save_as_mainfile`). Il est conservé s'il décrit la construction reproductible de l'objet ; pas de script jetable dans le dépôt.
- Un script `build_*` **recrée** sa source : ne jamais le relancer sur un fichier retouché à la main. Un script `edit_*` affine la source existante et peut être relancé.

## Scènes conservées

| Source | Scripts | Objet |
| --- | --- | --- |
| `lamp.blend` | `build_lamp.py`, `edit_lamp.py` | Suspension du premier récit, pivot `LAMP_SWING` |
| `pendant.blend` | `build_pendant.py`, `edit_pendant.py` | Pendentif AG, textures de métal brossé empaquetées |
| `clock.blend` | `build_clock.py`, `edit_clock.py`, `remove_clock_screws.py` | Horloge du héros |
| `clock_breakup.blend` | `build_clock_breakup.py` | La même horloge, séparée en quatre pivots `CLOCK_BREAK` |
| `ag_breakup.blend` | `build_ag_breakup.py` | Étude du passage AG vers les compétences |
| `stack_iris.blend`, `stack_cube.blend` | `build_stack_iris.py`, `build_stack_cube.py` | Études de la section Compétences |
| `solutions_monolith.blend` | `build_solutions_monolith.py`, `build_solutions_robot.py` | Monolithe des services, puis robot articulé |
| `selection_seals.blend` | `build_selection_seals.py` | Sceaux de la sélection |
| `galaxy_astrolabe.blend` | `build_galaxy_astrolabe.py` | Astrolabe de Galaxy, pivots `ASTRO / ring 1..3 spin` |
| `ludora_dice.blend` | `build_ludora_dice.py` | Dé et tuiles de Ludora, pivots `DICE / …` |
| `magnotes_grimoire.blend` | `build_magnotes_grimoire.py` | Grimoire de MagNotes, pivots `BOOK / …` et `NOTE / 01..06 pivot` |
| `studies_artifacts.blend` | `build_studies_artifacts.py` | Artefacts des études |
| `contact_letter.blend` | `build_contact_letter.py`, `edit_contact_letter.py` | Lettre, pivots du sceau, du rabat et du feuillet |

Les scripts partagent `blender_kit.py` et `blender_craft.py` : profils tournés, anneaux à section, engrenages, graduations. Un profil est une polyligne `(r, z)` anti-horaire ; les points d'une même polyligne restent lisses, chaque jonction garde une arête franche. Les pièces de même matière sont fusionnées par pivot avec `join_by_material`. `edit_precision_collection.py` applique les finitions communes à une source existante.

L'export `lamp.glb` provient d'une finition postérieure à `lamp.blend` : la paire n'est pas reproductible à l'identique. À réconcilier avant toute régénération.

L'intégration de ces modèles au premier récit (pivots, matières, budgets) se consulte dans l'historique Git, jusqu'au commit `486a5a0`.

## Remettre un modèle sur le site

Le site a renoncé aux modèles téléchargés : une sculpture écrite en code pèse quelques kilo-octets et s'anime sans pivot exporté. Avant d'y revenir :

1. Comparer avec une version procédurale. Un `.glb` ajoute son poids et celui du chargeur Three.js, absent du site actuel.
2. Passer par `StoryWorld3D`, qui possède l'unique moteur de rendu, et par le ticker GSAP. Ne jamais créer un second renderer.
3. Déclarer la pièce dans `src/visual/journey/pieces.ts`, avec son échelle et sa place.
4. Mesurer avec `node tools/measure.mjs`, puis contrôler le rendu réel sur ordinateur et téléphone, dans les deux sens du défilement, en mouvement réduit et sans WebGL.

## Travail à deux dans Blender

1. Adrian ouvre le `.blend` et repère les objets dans l'**Outliner**, les collections et les matériaux. La vue **Material Preview** aide à juger la matière ; **F12** lance le rendu avec l'éclairage et la caméra enregistrés.
2. Adrian sauvegarde avant qu'un agent lance une commande sur ce fichier. L'agent lance `inspect`, puis travaille à partir de cette version. Éviter deux écritures simultanées du même `.blend`.
3. L'agent montre un rendu et explique les changements en termes concrets : géométrie, biseaux, UV, rugosité, lumière, caméra. Adrian peut modifier la scène dans l'interface, enregistrer et demander une nouvelle inspection.
