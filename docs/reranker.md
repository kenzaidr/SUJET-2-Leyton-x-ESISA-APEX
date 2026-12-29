# Le reranker : entraînement et benchmark

Tâches T22 et T32, responsable : Ismail. Mesures du 29 décembre 2026.

**Résultat :** sur 200 projets de test, le reranker fait passer le Recall@10 plafonné de 28,3 % à 31,3 % (+3,0 points, intervalle à 95 % : +1,2 à +4,7). Le gain est réel, mais les cibles de la [vision produit](vision-produit.md) (50 % et +10 points) ne sont pas atteintes.

**Ces chiffres viennent d'un jeu public, pas des dossiers du projet.** La vérité terrain (T09) et la recherche hybride du produit (T14) n'existent pas encore.

## L'idée en une minute

1. La **recherche** parcourt tout le corpus et garde 100 articles. Elle est rapide, mais elle compare le projet et l'article séparément.
2. Le **reranker** lit le projet et l'article **ensemble**, et donne un score à chacun des 100 articles. Il est plus fin, mais trop lent pour tout le corpus.
3. On mélange ce score avec le rang de la recherche, et on garde les 10 premiers.

Le modèle n'écrit rien : il trie des articles qui existent. Il ne peut donc pas inventer une source.

## Les données

[Multi-XScience](https://github.com/yaolu/Multi-XScience) réunit des articles arXiv et les articles cités dans leur état de l'art. C'est le même principe que T09 : les vraies références d'un article servent de bonnes réponses.

| | Entraînement | Validation | Test |
| --- | --- | --- | --- |
| Projets (résumés d'articles) | 1 500 | 100 | 200 |
| Bonnes paires (projet, source) | 16 811 | 1 125 | 2 144 |

- **Corpus :** 30 000 articles. On cherche dans tout le corpus, pas dans une petite liste préparée : un tri au hasard obtient 0 %.
- **Sans fuite :** le découpage se fait par projet, jamais par paire. L'article d'origine est retiré de ses propres résultats.
- **Français :** 700 projets sont traduits automatiquement (400 pour l'entraînement, toute la validation et tout le test), car les dossiers clients sont en français et les articles en anglais.

## L'entraînement

- **Modèle de départ :** `mmarco-mMiniLMv2-L12-H384-v1`, un cross-encoder MiniLM multilingue (T22.1).
- **Exemples :** 3 000 groupes d'une bonne source et de 5 mauvaises. Le modèle apprend à donner le plus haut score à la bonne.
- **Négatifs difficiles (T22.2) :** les mauvaises sources sont des articles bien classés par la recherche, mais non cités. Ils ressemblent au projet, donc le modèle doit apprendre une vraie différence.
- **Mélange :** 60 % pour le modèle, 40 % pour la recherche. Ce poids est choisi sur la validation, jamais sur le test.
- **Suivi (T22.4) :** réglages, erreur et scores de validation sont dans MLflow. Un entraînement prend 29 minutes sur 4 processeurs, sans carte graphique.

## Les résultats

Projets en anglais. Toutes les mesures sont dans [tableau.md](../reports/reranker/tableau.md) et [resultats.json](../reports/reranker/resultats.json).

| Méthode | Recall@10 plafonné | nDCG@10 | MRR | Écart avec l'hybride (IC 95 %) |
| --- | --- | --- | --- | --- |
| Hasard, parmi les 100 candidats | 6,3 % | 0,061 | 0,166 | −22,0 pts |
| BM25 | 28,5 % | 0,313 | 0,582 | +0,2 pt (−1,5 à +2,0) |
| Dense | 25,2 % | 0,289 | 0,562 | −3,1 pts (−4,7 à −1,4) |
| Hybride | 28,3 % | 0,309 | 0,564 | référence |
| Reranker seul, avant entraînement | 16,2 % | 0,173 | 0,371 | −12,1 pts (−14,8 à −9,4) |
| Mélange, négatifs au hasard | 29,2 % | 0,318 | 0,580 | +0,9 pt (−0,4 à +2,2) |
| **Mélange, négatifs difficiles** | **31,3 %** | **0,342** | **0,609** | **+3,0 pts (+1,2 à +4,7)** |
| Plafond : tri parfait des 100 candidats | 60,7 % | 0,702 | 0,960 | +32,4 pts |

![Recall@k, projets en anglais](../reports/reranker/recall-k-en.png)

La courbe descend puis remonte à cause du plafonnement : jusqu'à k = 10 environ, il faut remplir toujours plus de places ; ensuite, le nombre de bonnes sources ne bouge plus.

### Ce qu'on en retient

- **L'entraînement est indispensable.** Le même modèle avant entraînement classe bien moins bien que la recherche (16,2 % contre 28,3 %).
- **Les négatifs difficiles comptent.** Avec des négatifs au hasard, le gain est trop petit pour être distingué de zéro.
- **Le reranker n'a pas appris les réponses par cœur.** Sur les seules bonnes sources jamais vues à l'entraînement, le gain reste de +2,4 points (+0,3 à +4,6).
- **La recherche limite le résultat.** Elle laisse environ la moitié des bonnes sources hors des 100 candidats. Même un tri parfait s'arrêterait à 60,7 %.

### En français, il faut traduire avant de chercher

| Méthode | Projet en anglais | Projet en français |
| --- | --- | --- |
| BM25 | 28,5 % | 0,0 % |
| Dense | 25,2 % | 16,0 % |
| Hybride | 28,3 % | 7,7 % |
| Hybride + reranker | 31,3 % | 18,8 % |

BM25 compare des mots : un projet en français ne partage presque rien avec un article en anglais, et il entraîne l'hybride vers le bas. **Recommandation pour T13 et T14 : produire les requêtes en anglais.** En français, le gain honnête du reranker est de +2,8 points (+1,3 à +4,3) face au dense, et non +11 face à un hybride cassé.

## Limites

- Les projets sont des résumés d'articles, surtout en informatique, physique et mathématiques. Un dossier client est plus long, moins scientifique et couvre d'autres secteurs.
- Une source non citée compte comme mauvaise, même si elle serait utile. Les scores sont donc sous-estimés.
- Les titres manquent dans Multi-XScience : le modèle n'a appris que sur des résumés.
- Un seul entraînement par version : la variation d'un lancement à l'autre n'est pas mesurée.
- `score`, dans la sortie, sert à comparer des sources. Ce n'est pas une probabilité.

## Pour se rapprocher des cibles

1. Ré-entraîner sur les dossiers du projet dès que T09 est prêt.
2. Améliorer la recherche (T14) : c'est elle qui fixe le plafond.
3. Entraîner plus longtemps, avec une carte graphique : 3 000 groupes sont peu.

## Reproduire

```bash
uv sync --group ml
uv run python -m classement.multixscience --traduire   # données, puis traduction
uv run python -m classement.candidats                  # BM25, dense et hybride
uv run python -m classement.entrainer
uv run python -m classement.entrainer --negatifs hasard --sortie models/reranker-hasard
uv run python -m classement.benchmark                  # reports/reranker/
uv run mlflow ui --backend-store-uri sqlite:///mlflow.db
```

Compter environ deux heures sur 4 processeurs. Le modèle (470 Mo) reste hors de Git.

## Brancher les données du projet (T09)

Le code lit déjà les formats proposés dans T08 (`sources.jsonl` et `annotations.csv`). Il faut en plus un fichier `projets.jsonl`, avec le texte de chaque projet (sortie de T13) :

```json
{"dossier_id": "D001", "langue": "en", "texte": "Résumé du projet et verrous", "sources_exclues": ["W900"]}
```

`sources_exclues` contient l'article d'origine du dossier. Une fois les trois fichiers dans un dossier, par exemple `data/cir` :

```bash
uv run python -m classement.candidats --donnees data/cir
uv run python -m classement.entrainer --donnees data/cir --depart models/reranker --sortie models/reranker-cir
```

Avec 30 dossiers seulement, il faut partir du modèle déjà entraîné (`--depart`) et annoncer les résultats avec leur intervalle.

## Utiliser le modèle (T26)

```python
from classement.reranker import Reranker

modele = Reranker("models/reranker")
modele.classer("D001", texte_du_projet, sources)  # sources : les candidats de T14, dans l'ordre
```

La réponse suit le format de l'étape 4 proposé dans T08. `passages` et `raison` restent vides : ils relèvent de T25.

## Questions probables du jury

**Pourquoi ne pas demander à un LLM de choisir les sources ?** Un LLM peut citer un article qui n'existe pas. Le reranker trie des articles réels, tourne en local, et son apport se mesure.

**Pourquoi seulement +3 points ?** Il manque la moitié des bonnes sources dans les 100 candidats, l'entraînement est court, et citer un article dépend aussi d'habitudes que le texte ne montre pas.

**Le gain peut-il venir du hasard ?** L'intervalle à 95 %, calculé sur 10 000 tirages au sort parmi les 200 projets, va de +1,2 à +4,7 points. Il ne contient pas zéro.

**Pourquoi mélanger avec la recherche ?** Les deux se trompent différemment. Seul, le modèle gagne 0,9 point, un écart non significatif ; mélangé, il en gagne 3,0.
