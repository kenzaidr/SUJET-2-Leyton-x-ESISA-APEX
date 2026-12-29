# Grille d’évaluation d’un rapport CIR

Première version, 29 décembre 2026. Tâche T10.3, responsable : Ismail.

La même grille sert au rapport manuel et au rapport IA (T34). Elle reprend les règles de la [structure type](../structure-rapport-cir.md).

## Comment noter

- Donner un entier de 1 à 5 à chaque critère. Les notes 2 et 4 servent aux cas intermédiaires.
- Noter ce qui est écrit, pas ce qu’on suppose du projet.
- Un champ « [À compléter : …] » n’est pas une faute si l’information manque dans le dossier client.
- Remplir les sept critères : une note manquante bloque le calcul.

## Critères

| Code | Critère | 1 | 3 | 5 |
| --- | --- | --- | --- | --- |
| | **Sourçage** | | | |
| S1 | Les affirmations externes sont citées | La plupart n’ont pas de source | Quelques-unes n’ont pas de source | Toutes ont une citation [n] |
| S2 | Les citations sont exactes | Une source au moins est introuvable ou dit le contraire | Les sources existent, mais une ne soutient qu’en partie la phrase | Les trois sources vérifiées existent et soutiennent la phrase |
| | **Structure** | | | |
| T1 | Le plan est complet | Plusieurs sections manquent ou sont vides sans explication | Les sept sections sont là, certaines trop minces | Les sept sections sont là et traitées |
| T2 | Le texte est clair et technique | Difficile à suivre, ou ton commercial | Compréhensible, avec des répétitions ou du flou | Clair, précis, sans argument de marché |
| | **Pertinence** | | | |
| P1 | Le verrou est une incertitude technique | C’est un objectif, ou il est absent | L’incertitude se devine, mais reste vague | Le doute technique est précis et lié au projet |
| P2 | L’état de l’art montre ce qui manquait | Sources hors sujet, ou simple liste | Sources utiles, mais leurs limites sont peu expliquées | Sources utiles, antérieures au début des travaux, limites expliquées |
| P3 | Le rapport est fidèle au dossier client | Il contient des faits absents du dossier | Il est fidèle, mais oublie un élément important | Il est fidèle et reprend l’essentiel |

Pour S2, vérifier trois citations : la première, celle du milieu et la dernière du rapport. Ouvrir la source et chercher ce que la phrase affirme.

## Calcul de la note

1. Faire la moyenne des critères de chaque dimension.
2. Faire la moyenne des trois dimensions. Elles ont le même poids.

La cible de la [vision produit](../vision-produit.md) porte sur cette note globale : au plus 0,5 point sous le rapport manuel.

## Lien avec T33 (Hiba)

Les deux tâches se complètent et ne donnent pas le même chiffre :

| Question | T34, relecteurs humains | T33, mesures sur les rapports |
| --- | --- | --- |
| Fidélité des citations | S2 : trois citations par rapport | T33.1 : pourcentage sur 100 citations |
| Couverture des références attendues | Non mesurée | T33.2 |
| Qualité d’ensemble | Les sept critères | T33.3 : LLM juge, sur les mêmes sept critères |

- Le pourcentage de citations soutenues à publier est celui de T33.1. S2 donne seulement l’avis du relecteur.
- Pour T33.3, le LLM juge reprend les codes S1 à P3 et la même échelle. Pour S2 et P3, il lui faut aussi les passages des sources et le dossier client.
- Les relecteurs ne voient jamais les notes du LLM avant d’avoir rendu leurs fiches.

À valider avec Hiba avant la première relecture. Après, la grille ne change plus.
