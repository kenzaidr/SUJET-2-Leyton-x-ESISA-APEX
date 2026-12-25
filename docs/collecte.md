# CIRcé : collecte d'articles scientifiques

Connecteurs **OpenAlex, Semantic Scholar, arXiv et HAL**, un **schéma commun** pour toutes les
sources, le **dédoublonnage**, et une ligne de commande qui fabrique les **~100 candidats** de chaque
dossier client (références de l'article d'origine + négatifs difficiles).

Le contrat des fichiers produits est dans [`docs/contrats-donnees.md`](contrats-donnees.md).
Le comparatif des sources (quotas, licences) fait l'objet de la tâche T05.

## Configuration

Installer le projet (voir le [README](../README.md)), puis :

```bash
cp .env.example .env   # puis remplir OPENALEX_API_KEY et les autres clés (toutes gratuites)
```

Clé OpenAlex gratuite : https://openalex.org/settings/api

## Utilisation

```bash
# 1. Explorer : recherche plein texte sur toutes les sources, doublons fusionnés
uv run collecte chercher "battery state of health estimation" -n 10
uv run collecte chercher "jumeau numérique ligne de production" --sources openalex,hal -o resultats.jsonl

# 2. Un dossier : références + 50 négatifs difficiles de l'article d'origine
uv run collecte -v candidats --dossier D001 --origine W2741809807
#  -> data/corpus/candidats/D001.jsonl et data/corpus/sources.jsonl

# 3. Tous les dossiers de T07 (reproduction complète)
uv run collecte -v construire --articles data/dossiers/articles_origine.csv
#  -> data/corpus/candidats/*.jsonl, data/corpus/sources.jsonl, data/corpus/rapport_collecte.json

# 4. Vérifier le contrat
uv run collecte valider data/corpus/sources.jsonl
```

Options utiles : `--workspace cir` (espace de travail, `cir` par défaut ; dans `construire`,
la colonne `workspace_id` du CSV est prioritaire), `--negatifs 50`, `--sans-s2` (ne pas compléter les résumés), `--cache .cache/api`,
`--sans-cache`. Les réponses d'API sont mises en cache : relancer ne coûte aucun quota.

## Dans le code (réutilisé à l'étape 3 du pipeline)

```python
from recherche.connecteurs import OpenAlex, SemanticScholar, Arxiv, Hal
from recherche.candidats import chercher_partout

oa = OpenAlex()
article = oa.get_work("W2741809807")  # -> Source
refs = oa.get_references("W2741809807")  # -> list[Source]
res = oa.search("hydrogen storage", n=20, topic="T10001")
tout = chercher_partout("hydrogen storage", n_par_source=20)  # toutes les sources, dédoublonné
```

## Organisation

```
src/recherche/
  schema.py            Source (schéma commun), source_id, validation
  normalisation.py     DOI, titres, résumés OpenAlex, nettoyage HTML
  http.py              cache disque, quota entre appels, reprises (429, 5xx, coupures)
  dedup.py             fusion par DOI / identifiant / titre normalisé
  candidats.py         candidats d'un dossier, recherche multi-sources
  cli.py               commande `collecte`
  connecteurs/         openalex.py, semantic_scholar.py, arxiv.py, hal.py, epo.py (brevets)
scripts/construire_corpus.py   reproduction du corpus
data/exemples/         3 lignes d'exemple pour chacun des 4 contrats (données fictives)
tests/                 tests sans réseau, réponses d'API dans tests/fixtures/
```

## Choix de conception

- **OpenAlex est la source pivot** : seule à donner les références de chaque article (la vérité
  terrain gratuite du « paper-to-project ») et un thème principal pour les négatifs difficiles.
  Les autres sources servent à la recherche et à compléter les résumés.
- **Négatifs difficiles** : même thème principal OpenAlex, avec résumé, publiés au plus tard
  l'année de l'article d'origine, triés par citations, références et article d'origine exclus.
- **Fusion des doublons** : métadonnées de la source la plus fiable (OpenAlex > S2 > HAL > arXiv > EPO),
  résumé le plus long, version publiée préférée au preprint. Les titres de moins de 25 caractères
  ne suffisent pas à fusionner (« Introduction »...). Les brevets ne sont fusionnés que par famille.
- **Aucune dépendance lourde** : `requests` seulement. Pas de clé dans le dépôt (`.env` ignoré).

## Limites connues

- Les fixtures de test sont écrites à la main au format documenté des API, pas enregistrées :
  après la première vraie collecte, copier quelques réponses de `.cache/api/` dans `tests/fixtures/`.
- Le connecteur brevets (`epo`) suit la documentation officielle, mais n'a pas encore été essayé
  avec un vrai compte. Sans `EPO_OPS_KEY` et `EPO_OPS_SECRET`, il est ignoré avec un message.
- CORE n'a pas de connecteur (choix expliqué dans le comparatif de T05).
