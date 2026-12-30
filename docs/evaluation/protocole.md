# Comparer le rapport IA et le rapport manuel

Première version, 29 décembre 2026. Tâches T10 et T34, responsable : Ismail.

Deux questions : combien de temps l’outil fait-il gagner, et la qualité reste-t-elle comparable ?

**État au 29 décembre 2026 :** les outils sont prêts, aucun rapport n’est écrit et aucune mesure n’existe. Le choix des dossiers attend T07.

## 1. Choisir les 2 dossiers (T10.1)

Prendre deux dossiers qui remplissent toutes ces conditions :

- [ ] Il est dans le jeu de test (T09.3) : le modèle ne l’a jamais vu.
- [ ] Il contient au moins une spécification et un compte rendu ou des notes.
- [ ] Une difficulté technique et une date de début des travaux y figurent.
- [ ] Le rédacteur n’a pas lu l’article d’origine.
- [ ] Les deux dossiers viennent de secteurs différents.

S’il en reste plus de deux, tirer au sort. Choisir le plus facile fausserait la comparaison.

## 2. Écrire les rapports à la main (T10.2)

Partir du [modèle vierge](modele-rapport-cir.md).

- **Sans IA :** ni SourCIR, ni chatbot, ni résumé automatique. Le correcteur orthographique est permis.
- **Sans la réponse :** ne pas ouvrir l’article d’origine, ses références, ni la vérité terrain. Si l’article apparaît dans une recherche, ne pas l’ouvrir et le noter en commentaire.
- **Avant l’IA :** finir le rapport manuel avant de voir la version IA du même dossier.
- **Un dossier à la fois :** terminer le premier avant de lire le second.

### Chronométrer

Remplir `reports/comparaison/temps.csv`, une ligne par session de travail. À chaque pause, fermer la ligne et en ouvrir une autre. Noter l’heure sur le moment, pas de mémoire.

| Colonne | Valeur |
| --- | --- |
| dossier | Identifiant du dossier |
| version | `manuel` ou `ia` |
| phase | Manuel : `lecture`, `recherche`, `redaction`, `relecture`. IA : `generation`, `relecture` |
| personne | Prénom, ou `outil` pour la génération |
| debut, fin | `05/01/2027 14:30` |
| commentaire | Facultatif |

## 3. Produire la version IA

1. Lancer SourCIR gelé (T26) sur les mêmes documents et la même date de début.
2. Noter le temps de génération.
3. Faire relire et corriger le brouillon par **une autre personne** que le rédacteur du rapport manuel, qui connaît déjà le dossier. Elle note son temps et ne lit pas le rapport manuel.

C’est cette version relue qui est évaluée, puisque son temps de relecture est compté.

## 4. Préparer l’évaluation à l’aveugle (T34.1)

**Relecteurs :** 3 à 5 personnes hors de l’équipe, à l’aise avec un texte technique. L’idéal est d’avoir au moins un consultant Leyton. Ni un rédacteur, ni un membre de l’équipe : ils reconnaîtraient l’outil.

**Tirage des codes :**

```bash
uv run python -m comparaison preparer --dossiers D003 D017 --relecteurs R1 R2 R3
```

La commande crée dans `reports/comparaison/` :

- `cle.csv` : qui a écrit quel rapport. À ne montrer à personne ;
- `ordre.csv` : l’ordre de lecture de chaque relecteur ;
- `notes.csv` et `avis.csv` : les tableaux à remplir.

Le dépôt est public. Git ignore donc ces quatre fichiers jusqu’au retour de toutes les fiches. Les garder en double ailleurs, et n’y écrire que des pseudonymes (R1, R2…).

**Rendre les rapports identiques en apparence :**

- [ ] Même modèle, même police, mêmes titres, même format de bibliographie
- [ ] Mêmes conventions : `[n]`, `(document, p. X)`, `[À compléter : …]`
- [ ] Aucun nom, aucun logo, aucune mention de SourCIR ou de l’IA
- [ ] PDF nommés par leur code, par exemple `R417.pdf`, sans auteur dans les propriétés
- [ ] Seule la forme change : on ne corrige pas le fond à cette étape

## 5. Faire évaluer

Envoyer à chaque relecteur, dans son ordre de lecture :

- les PDF codés et les documents des deux dossiers ;
- la [grille](grille.md), sans les parties « Calcul de la note » et « Lien avec T33 », pour ne pas annoncer la cible ;
- la [fiche](fiche-relecteur.md), une page de notes par rapport et une page d’avis par dossier.

Les relecteurs savent qu’ils comparent un rapport manuel et un rapport IA, mais pas lequel est lequel. Ils ne se parlent pas avant d’avoir tout rendu. L’organisateur répond aux questions sur la grille, jamais sur un rapport.

## 6. Calculer et synthétiser (T34.2 et T34.3)

Recopier les fiches dans `notes.csv` et `avis.csv`, puis :

```bash
uv run python -m comparaison calculer
```

Le résultat est écrit dans `reports/comparaison/resultats.md` et peut être repris dans `reports/evaluation.md` (T36).

- **Temps gagné :** 1 − (génération + relecture) ÷ temps manuel, sur le total des dossiers. Cible : au moins 50 %.
- **Écart de qualité :** note IA − note manuelle, chez un même relecteur, puis moyenne par dossier et moyenne des dossiers. Cible : au moins −0,5 point.

La commande s’arrête si une saisie manque ou se contredit. Elle affiche « provisoire » s’il y a moins de 2 dossiers ou moins de 3 relecteurs pour un dossier.

Une fois toutes les fiches rendues, retirer les quatre lignes de `.gitignore` et publier les données brutes avec les résultats.

## Limites à dire au jury

- Deux dossiers donnent une indication, pas une preuve statistique.
- Les deux versions sont travaillées par des personnes différentes : une partie de l’écart de temps peut venir de là.
- Le rédacteur manuel est un étudiant, pas un consultant. Un consultant serait sans doute plus rapide, et le gain réel plus faible.
- Les dossiers sont fictifs et tirés d’articles publiés : ils sont peut-être plus clairs que de vrais dossiers.
- Si la version IA est reconnue plus d’une fois sur deux, les notes peuvent être biaisées. Le résultat l’indique.
