# Interface de SourCIR

Première version (T17), responsable : Ismail. Trois écrans : dépôt du dossier, suivi de l'analyse, rapport avec sources cliquables.

L'interface tourne pour l'instant sur de fausses données : l'analyse est simulée, les sources sont inventées, et le rapport est toujours celui du client fictif AquaSense.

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
| `js/ecran-depot.js` | T17.1 : formulaire et dépôt des fichiers |
| `js/ecran-suivi.js` | T17.2 : interroge l'analyse chaque seconde |
| `js/ecran-rapport.js` | T17.3 : rapport, panneau de la source, bibliographie |
| `js/api.js` | Seul fichier qui parle à l'API |
| `js/api-factice.js` | Remplace l'API tant qu'elle n'existe pas |
| `js/config.js` | Adresse de l'API |
| `js/dom.js` | Aides pour créer les éléments de la page |
| `donnees/` | Fausses réponses de l'API |

## Brancher l'API (T16)

Mettre l'adresse dans `js/config.js`, par exemple `http://localhost:8000`. L'API doit autoriser l'origine `http://localhost:5173` (CORS). Les écrans ne changent pas.

Les adresses et les formats ci-dessous sont une **proposition**, à valider avec Zakaria (T16) et Kenza (T12, T15).

| Appel | Réponse attendue |
| --- | --- |
| `POST /dossiers` (formulaire : `nom_client`, `date_debut_travaux`, `fichiers`) | `dossier_id` |
| `GET /dossiers/{id}` | `dossier_id`, `nom_client`, `date_debut_travaux` |
| `POST /dossiers/{id}/analyse` | un JSON quelconque ; le traitement continue en arrière-plan |
| `GET /dossiers/{id}/analyse` | `statut`, `erreur`, `etapes` |
| `GET /dossiers/{id}/sources` | voir `donnees/sources.json` |
| `GET /dossiers/{id}/rapport` | voir `donnees/rapport.json` |

**Analyse.** `statut` vaut `en_attente`, `en_cours`, `terminee` ou `erreur`. `etapes` contient, dans l'ordre, `ingestion`, `comprehension`, `recherche`, `classement` et `redaction`, chacune avec `id`, `statut` (mêmes valeurs) et `detail` (texte ou `null`).

**Sources.** C'est la sortie de l'étape 4 proposée par Zakaria dans T08 (`docs/contrats-donnees.md`, section 5), avec quatre champs facultatifs en plus : `auteurs`, `type`, `origine` (déjà connus dans `sources.jsonl`) et `limite`, ce que la source ne résout pas.

**Rapport.** Un paragraphe est une liste de fragments, chacun avec une seule clé :

- `texte` : du texte simple ;
- `citation` : l'identifiant d'une entrée de `citations` ;
- `document` : un renvoi vers un document du client ;
- `a_completer` : une information absente du dossier, que le consultant doit fournir.

Chaque entrée de `citations` relie une phrase du rapport à un passage précis. `statut` vaut `soutenue`, `a_verifier` ou `non_soutenue` (T23). Les sept sections suivent [la structure du rapport CIR](../docs/structure-rapport-cir.md).

`tests/test_front_donnees.py` vérifie que les fausses données respectent ces règles.

## Limites de cette version

- L'export Word et PDF, la validation par section, la page Sources et la liste des dossiers viendront avec d'autres tâches.
- L'interface signale une source publiée après l'année de début des travaux, mais c'est à la recherche (T14) de l'écarter.
