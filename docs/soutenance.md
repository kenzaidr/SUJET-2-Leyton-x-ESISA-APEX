# Soutenance finale

Première version, 29 décembre 2026. Tâches T41 et T42, responsable : Ismail.

Présentation : [SourCIR : soutenance finale](https://claude.ai/artifact/HyEe5HrSWgeJJDRytt9MTz), 14 diapositives et une annexe. Le texte à dire est dans les notes de chaque diapositive. Le lien est privé tant qu’Ismail ne l’a pas partagé.

Le scénario détaillé de la démo est dans la [vision produit](vision-produit.md#scénario-de-la-démo-finale). Ce document couvre le reste : déroulé, vidéo de secours, questions du jury et revue croisée.

## Déroulé

La durée n’est pas encore confirmée par l’encadrant. Tel quel, le déroulé dure environ 18 minutes, dont 7 de démo.

| Partie | Diapositives | Qui parle | Durée |
| --- | --- | --- | --- |
| Problème et solution | 1 à 3 | Ismail | 2 min |
| Parcours | 4 | Kenza | 1 min |
| Démo | 5 | Ismail au clavier, Kenza commente | 7 min |
| Données | 6 | Hiba | 1 min |
| Brique ML et résultats | 7 à 9 | Ismail | 3 min 15 |
| Contrôle des citations | 10 | Kenza | 1 min |
| Comparaison avec le rapport manuel | 11 | Hiba | 1 min |
| Limites et équipe | 12 et 13 | Zakaria | 1 min 30 |
| Conclusion | 14 | Ismail | 30 s |

**Si le jury n’accorde que 15 minutes :** ramener la démo à 4 minutes (dépôt, top 10, fausse affirmation), et passer les diapositives 4 et 9 en annexe.

## À compléter

Aucun surlignage jaune ne doit rester le jour de la soutenance. Si une mesure manque, on retire la ligne ou on dit qu’elle manque.

| Information | Vient de | Diapositive |
| --- | --- | --- |
| Architecture finale | T12, T26 | 4 |
| Capture de la version gelée et vidéo | T37, T41.2 | 5 |
| Nombre de dossiers, de paires et de secteurs | T07, T09 | 6 |
| Résultats du classement | T22, T32 | 8 |
| Exemple réel avant et après, et une erreur du modèle | T32 | 9 |
| Qualité du contrôle des citations | T23, T33 | 10 |
| Temps, notes et coût | T34, T35 | 11 |
| Cas d’échec | T35 | 12 |
| Usages de l’IA générative | T39.3, chaque membre | 13 |

## Vidéo de secours de 2 minutes

À enregistrer sur la version gelée, après T38. Écran en 1920 × 1080, texte agrandi, sans notification. Garder une copie sur deux ordinateurs et une clé USB.

| Temps | À l’écran | Voix |
| --- | --- | --- |
| 0:00 | Le dossier fictif ouvert | « Voici ce qu’un consultant reçoit : des notes, des comptes rendus, aucune source. » |
| 0:15 | Dépôt des fichiers et lancement | « Il dépose les documents et indique la date de début des travaux. » |
| 0:30 | Les verrous extraits, une correction | « L’outil propose les verrous, le consultant corrige. » |
| 0:45 | Le top 10, avant puis après | « Notre modèle entraîné reclasse une centaine de sources et garde les 10 plus utiles. » |
| 1:10 | Clic sur une citation, le passage s’ouvre | « Chaque affirmation externe renvoie au passage exact. » |
| 1:25 | Une fausse phrase, puis l’alerte | « Ici, la source dit l’inverse : l’outil le signale. » |
| 1:45 | Validation et export | « Le consultant valide. C’est lui qui signe, pas la machine. » |

Couper les temps de calcul au montage et l’écrire à l’écran : « traitement accéléré ».

## Questions probables du jury

Les réponses décrivent nos choix prévus. Celles marquées **[à compléter]** attendent un résultat. Chacun doit savoir répondre à toutes.

### Brique ML

**Pourquoi ne pas demander directement les sources à un grand modèle de langue ?**
Il peut inventer des références. Nos sources viennent de bases scientifiques, avec un identifiant vérifiable. Le modèle de langue rédige, il ne choisit pas les sources.

**Pourquoi un cross-encoder plutôt que de simples embeddings ?**
Les embeddings résument chaque texte séparément. Le cross-encoder lit le projet et la source ensemble, il juge donc mieux leur lien. Il est plus lent : on l’applique seulement à une centaine de candidats.

**Qu’avez-vous vraiment entraîné ?**
Nous partons d’un modèle multilingue déjà entraîné à classer des textes, et nous l’adaptons à nos paires projet et source. La ligne « sans entraînement » du tableau mesure ce que nos données apportent. **[à compléter : écart mesuré]**

**D’où viennent vos étiquettes ?**
Des références de l’article d’origine. Les exemples négatifs sont des articles du même thème, non cités. Certains sont peut-être pertinents : c’est un bruit connu. **[à compléter : accord entre annotateurs, T09.4]**

**Comment évitez-vous la fuite de données ?**
Le découpage se fait par dossier. Les références sont retirées du dossier fictif, et l’article d’origine n’est jamais parmi ses propres candidats.

**Une même source peut-elle être dans l’entraînement et dans le test ?**
Oui, si deux articles citent le même travail. Il faut compter ces cas et le dire. **[à compléter : part de sources communes]**

**Votre score est-il meilleur que le hasard ?**
C’est la première ligne du tableau. Si on classe seulement les candidats d’un dossier, où la moitié des sources peut être bonne, le hasard obtient déjà environ 50 % de Recall@10 plafonné. Un score n’a de sens qu’avec ce repère. **[à compléter]**

**Vos résultats sont-ils significatifs avec si peu de dossiers ?**
Le nombre de dossiers de test est petit. Nous donnons donc le nombre de dossiers améliorés et dégradés, pas seulement la moyenne. **[à compléter]**

**Et si l’entraînement n’apporte rien ?**
Nous montrons le résultat tel quel, avec l’analyse des erreurs : trop peu de données, négatifs bruités ou textes trop longs. Le parcours fonctionne aussi avec la recherche hybride.

### Fiabilité

**Pouvez-vous garantir zéro hallucination ?**
Non. Nous garantissons que toute affirmation externe sans source bloque l’export. Pour le reste, nous mesurons la part de citations réellement soutenues. **[à compléter : à vérifier dans la version gelée]**

**Que se passe-t-il si le contrôle des citations se trompe ?**
Une fausse alerte fait perdre un peu de temps. Une erreur non vue est plus grave, donc le seuil doit favoriser l’alerte. Le passage est toujours affiché pour que le consultant juge.

**Une source peut-elle être trop récente ?**
Oui. L’état de l’art se juge à la date de début des travaux. Le consultant saisit cette date, et les sources publiées après doivent être écartées.

### Métier

**L’outil décide-t-il si un projet est éligible au CIR ?**
Non. Il produit un brouillon. L’éligibilité relève du consultant, puis de l’administration en cas de contrôle.

**Pourquoi pas le CII ?**
Le CII compare des produits, le CIR compare des connaissances. Il demande d’autres sources et un autre plan de rapport.

**Marchera-t-il sur un vrai dossier client ?**
Nous ne l’avons pas testé. Nos dossiers viennent d’articles, ils sont plus propres que la réalité. L’étape suivante serait un essai sur des dossiers anonymisés avec Leyton.

**Que deviennent les données confidentielles ?**
Le projet n’utilise que des données fictives. Pour un usage réel, il faudrait un modèle de rédaction hébergé en interne ou un contrat adapté : les deux briques ML sont prévues pour tourner en local.

### Équipe et méthode

**Quelle part a été faite par l’IA générative ?**
Répondre avec la déclaration exacte de T39.3, sans minimiser. Le sujet l’autorise comme outil, à condition de la déclarer et de savoir expliquer tout le code.

**Qu’est-ce que vous referiez autrement ?**
**[à compléter ensemble, avec une réponse sincère et précise]**

**Montrez-nous la ligne de code qui fait le classement.**
Chacun doit pouvoir ouvrir le bon fichier en moins de 30 secondes. À travailler pendant la revue croisée.

## Répétitions (T41.3)

| Répétition | Objectif | Durée mesurée | À corriger |
| --- | --- | --- | --- |
| 1 | Tout dire, sans s’arrêter | | |
| 2 | Tenir le temps, démo en direct | | |
| 3 | Couper le réseau pendant la démo, passer à la vidéo, puis 10 questions tirées au hasard | | |

## Revue croisée (T42)

Chaque module est expliqué par quelqu’un qui ne l’a pas écrit. L’auteur écoute et corrige à la fin. Compter 30 minutes par module.

| Module | Auteur prévu | Expliqué par (proposition) |
| --- | --- | --- |
| Corpus et connecteurs | Zakaria | Hiba |
| Dossiers fictifs et vérité terrain | Hiba | Ismail |
| Recherche et rédaction | Kenza | Zakaria |
| Classement appris | Ismail | Kenza |
| Contrôle des citations | Kenza | Hiba |
| API et déploiement | Zakaria | Ismail |
| Interface | Ismail | Zakaria |

Questions à poser pour chaque module :

1. Que reçoit-il et que produit-il ? Montrer un exemple réel.
2. Quel est le choix technique principal, et quelle autre solution a été écartée ?
3. Que se passe-t-il quand l’entrée est vide, trop longue ou fausse ?
4. Comment sait-on qu’il fonctionne ? Ouvrir le test ou la mesure.
5. Quelle est sa plus grande faiblesse ?

Un module est validé quand la personne répond aux cinq questions sans l’auteur.

## Le jour J

- [ ] Version gelée lancée et dossier déjà traité ouvert dans un onglet
- [ ] Vidéo ouverte et testée, avec le son
- [ ] Présentation exportée en PDF sur une clé USB
- [ ] Second ordinateur prêt, chargeurs, adaptateur vidéo
- [ ] Notifications coupées, texte agrandi
- [ ] Une personne désignée pour noter les questions du jury
