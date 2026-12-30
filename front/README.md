# Interface de SourCIR

Tâches T17 et T31, responsable : Ismail. L'interface reprend la maquette « Rapport CIR Assistant » faite par Ismail dans Claude Design.

| Page | Adresse | Ce qu'on y fait |
| --- | --- | --- |
| Dossiers | `#/` | Chercher, filtrer et ouvrir un dossier |
| Documents | `#/nouveau`, `#/dossiers/D001/documents` | Déposer les fichiers, lancer l'analyse (T17.1) |
| Compréhension | `.../comprehension` | Relire le résumé et les mots-clés, valider les verrous |
| Sources | `.../sources` | Filtrer les sources, dire si elles sont pertinentes |
| Rapport | `.../rapport` | Lire, corriger et valider le rapport (T17.3 et T31) |
| Évaluation du modèle | `#/evaluation` | Résultats de la brique ML |

L'interface tourne pour l'instant sur de fausses données : l'analyse est simulée, les sources sont inventées, et le contenu est toujours celui du client fictif AquaSense. Seule exception : la page Évaluation montre les vrais résultats du [benchmark du reranker](../docs/reranker.md), mesurés sur un jeu public d'articles et non sur des dossiers CIR. Après un nouveau benchmark, recopier `reports/reranker/resultats.json` dans le champ `resultats` de `donnees/evaluation.json` et changer la date ; un test vérifie que les deux sont identiques.

L'analyse avance en trois parties, pour que le consultant garde la main : compréhension, puis sources une fois les verrous validés, puis rapport. Relancer une partie efface les résultats des suivantes.

## Lancer

```bash
uv run python front/serveur.py    # puis ouvrir http://localhost:5173
```

Aucune installation en plus : l'interface est en HTML, CSS et JavaScript, sans bibliothèque ni étape de construction.

Pour montrer une étape qui échoue, ouvrir `http://localhost:5173/?panne=recherche`. L'analyse réussit quand on la relance.

## Organisation

| Fichier | Rôle |
| --- | --- |
| `js/app.js` | Choisit l'écran selon l'adresse |
| `js/navigation.js` | Colonne de gauche et état des quatre étapes |
| `js/ecran-*.js` | Une page chacun |
| `js/progression.js` | T17.2 : suit l'analyse chaque seconde, relance en cas d'échec |
| `js/panneau-source.js` | Panneau de droite du rapport : source d'une citation |
| `js/source.js` | Présentation d'une source, commune à deux pages |
| `js/rapport.js` | T31 : règles de validation et feux, sans affichage |
| `js/editeur.js` | T31.1 : zone de texte modifiable |
| `js/api.js` | Seul fichier qui parle à l'API |
| `js/api-factice.js` | Remplace l'API tant qu'elle n'existe pas |
| `js/config.js` | Adresse de l'API |
| `js/dom.js`, `js/icones.js` | Aides pour créer les éléments de la page |
| `donnees/` | Fausses réponses de l'API |

## Mode consultant (T31)

- **Modifier :** les citations sont des blocs que l'on peut supprimer, pas réécrire. Un numéro tapé à la main, comme `[7]`, est refusé, car il ne renvoie à aucune source.
- **Phrase modifiée :** le contrôle automatique ne vaut plus. Ses citations repassent « à vérifier », et la section repasse en brouillon.
- **Accepter :** après avoir lu le passage, le consultant peut accepter une citation. L'avis du contrôle automatique reste affiché.
- **Changer de source :** la citation prend le premier passage d'une autre source retenue et repasse « à vérifier ». Les numéros sont recalculés.
- **Feu d'une section :** rouge s'il reste une citation non soutenue, orange s'il en reste une à vérifier, vert sinon, gris sans citation.
- **Valider :** possible seulement sans citation à relire ni champ « À compléter ». Le rapport entier se valide quand toutes ses sections le peuvent.

L'outil ne repère pas une affirmation externe écrite sans citation : c'est au consultant d'y veiller, en attendant T23.

Ces règles ont leurs tests : `node --test front/tests/rapport.test.js` (Node 22 ou plus récent, facultatif pour utiliser l'interface). La CI ne les lance pas encore.

## Brancher l'API (T16)

Mettre l'adresse dans `js/config.js`, par exemple `http://localhost:8000`. L'API doit autoriser l'origine `http://localhost:5173` (CORS). Les écrans ne changent pas.

Les adresses et les formats ci-dessous sont une **proposition**, à valider avec Zakaria (T16) et Kenza (T12, T15).

| Appel | Réponse attendue |
| --- | --- |
| `GET /dossiers` | liste de dossiers, avec en plus `etape` (1 à 4), `statut` et `citations_a_relire` |
| `POST /dossiers` (formulaire : `nom_client`, `date_debut_travaux`, `fichiers`) | le dossier créé |
| `GET /dossiers/{id}` | le dossier, voir `aquasense` dans `donnees/dossiers.json` |
| `POST /dossiers/{id}/fichiers` (formulaire : `fichiers`) | le dossier à jour |
| `DELETE /dossiers/{id}/fichiers/{nom}` | le dossier à jour |
| `POST /dossiers/{id}/analyse` (JSON : `etape`) | un JSON quelconque ; le traitement continue en arrière-plan |
| `GET /dossiers/{id}/analyse` | `etapes`, `erreur` |
| `GET` et `PUT /dossiers/{id}/comprehension` | voir `donnees/comprehension.json` |
| `GET /dossiers/{id}/sources` | voir `donnees/sources.json` |
| `PUT /dossiers/{id}/avis` (JSON : `source_id`, `avis`) | un JSON quelconque |
| `GET /dossiers/{id}/rapport` | voir `donnees/rapport.json` |
| `PUT /dossiers/{id}/rapport` (JSON : le rapport complet corrigé) | le rapport enregistré, avec des citations recontrôlées si T23 est branchée |
| `GET /evaluation` | `executee_le` et `resultats`, le contenu de `reports/reranker/resultats.json` |

**Dossiers.** `statut` vaut `pieces_manquantes`, `analyse_en_cours`, `verrous_a_valider`, `sources_a_relire`, `recherche_en_echec`, `brouillon_a_relire` ou `valide`. Le `statut` d'un fichier vaut `a_lire`, `lu` ou `sans_texte`.

**Analyse.** Le champ `etape` envoyé vaut `comprehension`, `sources` ou `rapport`. La réponse `etapes` contient, dans l'ordre, `ingestion`, `comprehension` (partie compréhension), `recherche`, `classement` (partie sources) et `redaction` (partie rapport), chacune avec `id`, `statut` (`en_attente`, `en_cours`, `terminee` ou `erreur`) et `detail` (texte ou `null`).

**Verrous.** Le `statut` d'un verrou vaut `a_revoir`, `valide` ou `rejete`. Seuls les verrous validés doivent servir à la recherche et au rapport : c'est à l'API de l'appliquer.

**Avis.** `avis` vaut `pertinente`, `non_pertinente` ou `null`. Ces annotations pourront servir à entraîner le modèle de classement.

**Sources.** C'est la sortie de l'étape 4 proposée par Zakaria dans T08 (`docs/contrats-donnees.md`, section 5), avec des champs facultatifs en plus : `auteurs`, `type`, `origine` (déjà connus dans `sources.jsonl`), `revue`, `resume`, `verrous` (codes visés), `avis` et `limite`, ce que la source ne résout pas.

**Rapport.** Un paragraphe est une liste de fragments, chacun avec une seule clé :

- `texte` : du texte simple ;
- `citation` : l'identifiant d'une entrée de `citations` ;
- `document` : un renvoi vers un document du client ;
- `a_completer` : une information absente du dossier, que le consultant doit fournir.

Chaque entrée de `citations` relie une phrase du rapport à un passage précis. `statut` vaut `soutenue`, `a_verifier` ou `non_soutenue` (T23). Deux champs sont ajoutés par l'interface, l'API doit seulement les conserver : `statut` d'une section (`brouillon` ou `validee`) et `verifiee_par_consultant` d'une citation. Les sept sections suivent [la structure du rapport CIR](../docs/structure-rapport-cir.md).

`tests/test_front_donnees.py` vérifie que les fausses données respectent ces règles.

## Limites de cette version

- Sans API, les corrections restent dans l'onglet du navigateur : elles disparaissent quand on le ferme ou qu'on relance l'analyse.
- L'export PDF passe par l'impression du navigateur (choisir « Enregistrer au format PDF »). L'export Word n'existe pas encore.
- En démonstration, valider ou rejeter un verrou ne change ni les sources ni le rapport, qui sont fixes.
- L'interface signale une source publiée après l'année de début des travaux, mais c'est à la recherche (T14) de l'écarter.
