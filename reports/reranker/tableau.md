# Résultats du benchmark

Fichier généré par `python -m classement.benchmark`.

## Projets en anglais

| Méthode | Recall@10 plafonné | Recall@10 | nDCG@10 | MRR | Écart avec l'hybride (IC 95 %) |
| --- | --- | --- | --- | --- | --- |
| Hasard (dans tout le corpus) | 0.0 % | 0.0 % | 0.000 | 0.000 | -28.3 pts (-31.6 à -25.1) |
| Hasard (parmi les 100 candidats) | 6.3 % | 5.3 % | 0.061 | 0.166 | -22.0 pts (-25.1 à -18.9) |
| BM25 | 28.5 % | 24.3 % | 0.313 | 0.582 | +0.2 pts (-1.5 à +2.0) |
| Dense (multilingual-e5-small) | 25.2 % | 21.4 % | 0.289 | 0.562 | -3.1 pts (-4.7 à -1.4) |
| Hybride (BM25 + dense, RRF) | 28.3 % | 24.2 % | 0.309 | 0.564 | référence |
| Reranker seul, avant entraînement | 16.2 % | 13.8 % | 0.173 | 0.371 | -12.1 pts (-14.8 à -9.4) |
| Reranker seul, négatifs au hasard | 26.0 % | 22.2 % | 0.274 | 0.496 | -2.3 pts (-4.3 à -0.3) |
| Hybride + reranker mélangés, négatifs au hasard | 29.2 % | 25.2 % | 0.318 | 0.580 | +0.9 pts (-0.4 à +2.2) |
| Reranker seul, négatifs difficiles | 29.2 % | 25.3 % | 0.314 | 0.560 | +0.9 pts (-1.3 à +3.2) |
| **Hybride + reranker mélangés, négatifs difficiles** | 31.3 % | 27.0 % | 0.342 | 0.609 | +3.0 pts (+1.2 à +4.7) |
| Plafond : tri parfait des 100 candidats | 60.7 % | 50.9 % | 0.702 | 0.960 | +32.4 pts (+29.6 à +35.2) |

## Projets traduits en français

| Méthode | Recall@10 plafonné | Recall@10 | nDCG@10 | MRR | Écart avec le dense (IC 95 %) |
| --- | --- | --- | --- | --- | --- |
| Hasard (dans tout le corpus) | 0.0 % | 0.0 % | 0.000 | 0.000 | -16.0 pts (-18.5 à -13.5) |
| Hasard (parmi les 100 candidats) | 3.2 % | 2.6 % | 0.032 | 0.105 | -12.8 pts (-15.2 à -10.4) |
| BM25 | 0.0 % | 0.0 % | 0.000 | 0.003 | -16.0 pts (-18.5 à -13.5) |
| Dense (multilingual-e5-small) | 16.0 % | 13.8 % | 0.174 | 0.354 | référence |
| Hybride (BM25 + dense, RRF) | 7.7 % | 6.5 % | 0.059 | 0.119 | -8.3 pts (-10.3 à -6.4) |
| Reranker seul, négatifs difficiles | 16.6 % | 14.3 % | 0.187 | 0.407 | +0.6 pts (-1.2 à +2.4) |
| **Hybride + reranker mélangés, négatifs difficiles** | 18.8 % | 16.2 % | 0.195 | 0.391 | +2.8 pts (+1.3 à +4.3) |
| Plafond : tri parfait des 100 candidats | 33.1 % | 27.7 % | 0.434 | 0.795 | +17.1 pts (+14.8 à +19.6) |
