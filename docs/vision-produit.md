# SourCIR : vision produit et critères de succès

Première version, 29 décembre 2026. Tâche T04, responsable : Ismail.

## Nom et pitch

**SourCIR** (« source » + « CIR ») trouve, trie et cite les bonnes sources pour que le consultant rédige son rapport CIR deux fois plus vite.

« Deux fois plus vite » est une cible, à confirmer par la mesure du temps gagné (T34). Le registre des marques (INPI) n’a pas été vérifié ; ce serait nécessaire avant tout usage commercial.

## Vision

SourCIR transforme un dossier client en brouillon de rapport CIR, dont chaque affirmation externe renvoie à une source vérifiable. Le consultant relit, corrige et décide.

- **Problème :** pour chaque dossier, le consultant refait une veille scientifique et rédige à la main. L’état de l’art est pourtant la section la plus contrôlée.
- **Utilisateur principal :** le consultant Leyton. Le client et l’inspecteur des impôts profitent du résultat, mais n’utilisent pas l’outil.
- **Ce qui nous distingue d’un chatbot :** un modèle entraîné choisit les sources, puis un second contrôle compare chaque citation au passage d’origine.
- **Périmètre :** le CIR d’abord. Le CII compare des produits et non des connaissances, il reste donc une extension.
- **Hors périmètre :** le calcul du crédit d’impôt, la déclaration fiscale et toute donnée client réelle.

## User stories prioritaires

Les 16 user stories sont déjà sur GitHub. Les 11 premières couvrent les livrables demandés par Leyton ; les 5 autres ne démarrent que si le parcours complet fonctionne le 10 janvier.

| Ordre | User story | Pourquoi à ce rang | Sprint |
| --- | --- | --- | --- |
| 1 | [US16](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/16) Travailler sans donnée client réelle | Sans dossiers fictifs, rien ne peut être testé | 1 |
| 2 | [US03](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/3) Trouver des sources vérifiables | Matière première de l’état de l’art | 1 |
| 3 | [US02](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/2) Comprendre le projet du client | Produit les requêtes de recherche | 2 |
| 4 | [US04](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/4) Obtenir un rapport structuré et sourcé | Cœur du livrable | 2 |
| 5 | [US01](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/1) Déposer un dossier et suivre son traitement | Rend le parcours utilisable | 2 |
| 6 | [US05](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/5) Voir les meilleures sources en premier | Brique ML obligatoire | 3 |
| 7 | [US06](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/6) Vérifier chaque affirmation | Répond au risque d’hallucination | 3 |
| 8 | [US10](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/10) Retrouver la preuve de chaque citation | Traçabilité demandée par le sujet | 3 |
| 9 | [US09](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/9) Relire et valider le brouillon | Le rapport doit être validé par un consultant | 3 |
| 10 | [US14](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/14) Mesurer le gain face au rapport manuel | Comparaison demandée par le sujet | 4 |
| 11 | [US15](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/15) Essayer la solution facilement | Rendu final et jury | 4 |
| Option 1 | [US07](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/7) Comprendre pourquoi une source est proposée | Peu coûteux, utile en démo | 3 |
| Option 2 | [US13](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/13) Simuler un contrôle fiscal | Fort effet en démo | 3 |
| Option 3 | [US08](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/8) Valider ou rejeter une source | Améliore le modèle, mais demande des retours réels | 3 |
| Option 4 | [US12](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/12) Argumenter la nouveauté | Difficile à évaluer dans le temps restant | 3 |
| Option 5 | [US11](https://github.com/kenzaidr/sujet-2-leyton-x-esisa-apex/issues/11) Carte de l’état de l’art | Visuel, mais absent des livrables demandés | 3 |

Pour alléger le sprint 3, US09 peut se limiter à modifier une section et à la marquer « validée ». Les feux de couleur viendraient ensuite.

Deux critères d’acceptation sont à ajouter, d’après la fiche métier CIR / CII (T03) :

- **US03 :** le consultant saisit la date de début des travaux, et les sources publiées après sont écartées.
- **US04 :** pour chaque source retenue, le rapport explique ce qu’elle ne résout pas.

## Objectifs chiffrés

Ces cibles sont des propositions : aucune mesure n’existe encore. Celles de la recherche seront à ajuster après les premières métriques (T19).

| Objectif | Cible | Comment on le mesure | Tâches |
| --- | --- | --- | --- |
| Recall@10 plafonné | ≥ 50 % | Bonnes sources dans le top 10, divisées par le maximum possible, sur les dossiers de test | T19, T32 |
| Gain du reranker | ≥ +10 points | Même mesure, face à la recherche hybride sans reranker | T22, T32 |
| Affirmations externes avec citation | 100 % | Comptage automatique ; une affirmation sans source bloque l’export | T19, T33 |
| Citations réellement soutenues par leur source | ≥ 90 % | Vérification à la main de 100 citations tirées au hasard | T33 |
| Temps gagné | ≥ 50 % | Temps de génération et de relecture, comparé au temps de rédaction manuelle | T10, T34 |
| Qualité à l’aveugle | Au plus 0,5 point sur 5 sous le rapport manuel | Note moyenne de 3 à 5 relecteurs | T34 |

### Pourquoi un Recall@10 « plafonné »

La vérité terrain est la liste des références de l’article d’origine. Si un article cite 40 références, un top 10 parfait n’en retrouve que 10 : le Recall@10 classique ne peut pas dépasser 25 %.

On divise donc par le plus petit des deux nombres : 10, ou le nombre de bonnes sources. Un top 10 parfait vaut alors 100 %. Le Recall@10 classique reste publié à côté.

### Ce qui justifie ces niveaux

- **Recherche :** dans [une étude sur la recommandation de citations](https://ar5iv.labs.arxiv.org/html/2112.01206), BM25 seul obtient un Recall@10 de 19 à 33 % selon le corpus. Avec un reranker sur 100 candidats, il monte à 31 à 53 %. La tâche diffère de la nôtre : c’est un ordre de grandeur.
- **Temps :** la société Finalli [annonce](https://lessentieldeleco.fr/4291-bordeaux-finalli-mise-sur-lia-pour-les-aides-a-linnovation/) passer d’un jour ou un jour et demi à environ deux heures pour un état de l’art. Ce chiffre vient de l’entreprise. Notre cible de 50 % est plus prudente et porte sur tout le rapport.

### Deux précautions

- La personne qui a rédigé un rapport à la main ne doit pas relire la version IA du même dossier : elle irait plus vite, car elle connaît déjà le sujet.
- Avec 2 rapports manuels, le temps gagné est une indication, pas une preuve statistique. Il faudra le dire au jury.

## Scénario de la démo finale

La démo suit un consultant Leyton qui doit rendre un rapport CIR, du dépôt du dossier à l’export. Elle dure 7 minutes, une hypothèse à ajuster selon le temps accordé par le jury.

Le dossier est l’un des deux rédigés à la main pour T10. Il vient du jeu de test, donc le modèle ne l’a jamais vu, et la comparaison finale est directe.

| Temps | À l’écran | Message pour le jury | User stories |
| --- | --- | --- | --- |
| 0:00 | Le dossier fictif : spécifications, comptes rendus, notes | Aujourd’hui, tout ce travail se fait à la main | US16 |
| 0:45 | Dépôt des fichiers, date de début des travaux, lancement | Aucune manipulation technique | US01 |
| 1:30 | Objectifs, verrous et mots-clés extraits ; le consultant corrige un verrou | L’IA propose, l’expert décide | US02 |
| 2:15 | Le top 10 des sources, avant puis après le reranker | Notre brique ML change le résultat, chiffres à l’appui | US03, US05 |
| 3:30 | Le rapport ; un clic sur une citation ouvre le passage exact | Chaque affirmation externe est vérifiable | US04, US10 |
| 4:30 | On ajoute une fausse affirmation, le vérificateur la signale | L’outil repère une affirmation non soutenue | US06 |
| 5:30 | Correction, validation de la section, export DOCX | Le consultant garde la main | US09 |
| 6:15 | Rapport IA et rapport manuel côte à côte : temps, sourçage, note à l’aveugle | Le gain est mesuré, limites comprises | US14 |

### Pour ne pas dépendre du direct

- Le traitement est lancé en direct, puis on passe au même dossier déjà traité si le calcul est trop long.
- Une vidéo de 2 minutes sert de secours (T41).
- La fausse affirmation est préparée et testée à l’avance, sur la version gelée.
- Si US13 est prête, l’inspecteur IA remplace l’étape de 5:30 et l’export passe en conclusion.
