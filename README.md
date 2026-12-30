# SUJET-2-Leyton-x-ESISA-APEX
sujet industriel 2 Leyton x ESISA

## Installation

Il faut [uv](https://docs.astral.sh/uv/getting-started/installation/), qui installe aussi la bonne version de Python (3.12).

```bash
uv sync                        # crée .venv et installe les dépendances
uv run pre-commit install      # une seule fois : vérifie le code à chaque commit
```

## Commandes utiles

```bash
uv run pytest                  # lancer les tests
uv run ruff check --fix .      # chercher et corriger les erreurs
uv run ruff format .           # mettre le code en forme
uv add <paquet>                # ajouter une dépendance (commiter pyproject.toml et uv.lock)
docker compose run --rm --build tests  # lancer les tests dans Docker
```

La CI lance ruff, pytest et la construction de l'image Docker sur chaque pull request.

## Interface

```bash
uv run python front/serveur.py  # puis ouvrir http://localhost:5173
```

Première version sur de fausses données, en attendant l'API : voir [front/README.md](front/README.md).

## Reranker (brique ML 1)

Le modèle qui trie les sources, ses résultats et la façon de le ré-entraîner : [docs/reranker.md](docs/reranker.md). Ses bibliothèques ne sont pas installées par défaut : `uv sync --group ml`.

## Comparaison avec le rapport manuel

Le [protocole](docs/evaluation/protocole.md) explique comment écrire les 2 rapports de référence, les faire noter à l'aveugle et calculer le temps gagné. Aucune mesure n'existe encore.
