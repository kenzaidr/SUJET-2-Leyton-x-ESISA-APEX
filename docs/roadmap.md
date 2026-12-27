# Roadmap — Sujet 2 Leyton x ESISA

Du **23/11/2026** au **24/01/2027**. Dates revues le 27/12/2026 ; les dates d'origine restent dans les issues.

## Jalons

| Date | Jalon | Critère |
| --- | --- | --- |
| 23/11 | Démarrage | |
| 03/01 | Bases | T08 dans `main`, contrats confirmés, premiers dossiers fictifs |
| 10/01 | Parcours v0 | Un dossier entre, un rapport cité sort |
| 17/01 | Gel des fonctions | Reranker comparé à BM25 |
| 22/01 | Qualité | Évaluation et bugs terminés |
| 24/01 | Rendu | Dépôt final, démo, rapport, soutenance |

## Diagramme

```mermaid
gantt
    dateFormat YYYY-MM-DD
    axisFormat %d/%m
    tickInterval 1week
    weekday monday
    todayMarker off
    section Déjà fait
    Démarrage :milestone, 2026-11-23, 0d
    README initial :done, 2026-11-26, 1d
    T02 Environnement et CI :done, 2026-12-25, 1d
    section Kenza
    T01 Initialiser le dépôt et sa structure :2026-12-28, 2026-12-30
    T06 Faire la veille technique ML de la solution :2026-12-28, 2026-12-31
    T12 Concevoir l'architecture de la solution :2026-12-30, 2027-01-01
    T13 Ingérer et comprendre les documents client :2027-01-01, 2027-01-06
    T14 Indexer le corpus et faire une recherche hybride v0 :2027-01-02, 2027-01-07
    T15 Générer le rapport sourcé v0 :2027-01-06, 2027-01-11
    T23 Vérifier chaque citation :2027-01-11, 2027-01-16
    T29 Simulateur de contrôle fiscal :2027-01-13, 2027-01-18
    T26 Intégrer la brique ML dans le pipeline :2027-01-16, 2027-01-18
    section Hiba
    T07 Générer les dossiers clients fictifs :2026-12-28, 2027-01-04
    T09 Construire la vérité terrain :2027-01-04, 2027-01-11
    T19 Mesurer les premières métriques :2027-01-11, 2027-01-13
    T11 Documenter les données :2027-01-11, 2027-01-14
    T27 Carte interactive de l'état de l'art :2027-01-11, 2027-01-16
    T25 Expliquer pourquoi chaque source est choisie :2027-01-16, 2027-01-18
    T28 Score de nouveauté et détection des verrous :2027-01-16, 2027-01-18
    T33 Évaluer la qualité des rapports :2027-01-18, 2027-01-21
    T36 Rédiger le rapport d'évaluation :2027-01-22, 2027-01-23
    section Zakaria
    T05 Comparer les sources scientifiques ouvertes :2026-12-28, 2027-01-01
    T08 Construire le corpus de sources :2026-12-28, 2027-01-01
    T16 Développer l'API backend :2027-01-01, 2027-01-08
    T24 Boucle d'apprentissage avec le consultant :2027-01-16, 2027-01-18
    T30 Trace d'audit de chaque source :2027-01-16, 2027-01-18
    T35 Mesurer coût, temps de calcul et limites :2027-01-18, 2027-01-20
    T37 Geler les fonctionnalités et corriger les bugs :2027-01-18, 2027-01-23
    section Ismail
    T03 Comprendre le métier CIR / CII :2026-12-28, 2026-12-31
    T04 Définir la vision produit et les critères de succès :2026-12-30, 2027-01-01
    T17 Développer l'interface v0 :2027-01-04, 2027-01-10
    T10 Rédiger 2 rapports CIR à la main :2027-01-04, 2027-01-11
    T18 Faire tourner la démo de bout en bout :2027-01-10, 2027-01-11
    T20 Préparer la revue de mi-parcours :2027-01-11, 2027-01-13
    T22 Entraîner un reranker :2027-01-11, 2027-01-16
    T31 Mode consultant  - relire et valider le brouillon :2027-01-11, 2027-01-18
    T21 Intégrer les retours de la revue :2027-01-13, 2027-01-14
    T32 Benchmark de la recherche de sources :2027-01-16, 2027-01-19
    T34 Comparer rapport IA et rapport manuel :2027-01-18, 2027-01-22
    section Jalons
    v0 de bout en bout :milestone, crit, 2027-01-10, 0d
    Gel des fonctions :milestone, 2027-01-17, 0d
    Rendu et soutenance :milestone, crit, 2027-01-24, 0d
```

## Tâches par membre

### Kenza (`kenzaidr`) — ML et backend

| Issue | Tâche | Début | Échéance |
| --- | --- | --- | --- |
| [T01](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/17) | Initialiser le dépôt et sa structure | 28/12 | 29/12 |
| [T06](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/22) | Faire la veille technique ML de la solution | 28/12 | 30/12 |
| [T12](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/28) | Concevoir l'architecture de la solution | 30/12 | 31/12 |
| [T13](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/29) | Ingérer et comprendre les documents client | 01/01 | 05/01 |
| [T14](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/30) | Indexer le corpus et faire une recherche hybride v0 | 02/01 | 06/01 |
| [T15](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/31) | Générer le rapport sourcé v0 | 06/01 | 10/01 |
| [T23](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/39) | Vérifier chaque citation (anti-hallucination) | 11/01 | 15/01 |
| [T29](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/45) | Simulateur de contrôle fiscal (Inspecteur IA) *(bonus)* | 13/01 | 17/01 |
| [T26](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/42) | Intégrer la brique ML dans le pipeline | 16/01 | 17/01 |

### Hiba (`hibaa342`) — data et ML

| Issue | Tâche | Début | Échéance |
| --- | --- | --- | --- |
| [T07](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/23) | Générer les dossiers clients fictifs (paper-to-project) | 28/12 | 03/01 |
| [T09](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/25) | Construire la vérité terrain | 04/01 | 10/01 |
| [T19](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/35) | Mesurer les premières métriques | 11/01 | 12/01 |
| [T11](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/27) | Documenter les données (data card) | 11/01 | 13/01 |
| [T27](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/43) | Carte interactive de l'état de l'art *(bonus)* | 11/01 | 15/01 |
| [T25](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/41) | Expliquer pourquoi chaque source est choisie | 16/01 | 17/01 |
| [T28](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/44) | Score de nouveauté et détection des verrous *(bonus)* | 16/01 | 17/01 |
| [T33](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/49) | Évaluer la qualité des rapports | 18/01 | 20/01 |
| [T36](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/52) | Rédiger le rapport d'évaluation | 22/01 | 22/01 |

### Zakaria (`ZikoBkr06`) — data et backend

| Issue | Tâche | Début | Échéance |
| --- | --- | --- | --- |
| [T02](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/18) | Mettre en place l'environnement et la CI | — | fait le 25/12 |
| [T05](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/21) | Comparer les sources scientifiques ouvertes | 28/12 | 31/12 |
| [T08](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/24) | Construire le corpus de sources | 28/12 | 31/12 |
| [T16](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/32) | Développer l'API backend | 01/01 | 07/01 |
| [T24](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/40) | Boucle d'apprentissage avec le consultant (active learning) | 16/01 | 17/01 |
| [T30](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/46) | Trace d'audit de chaque source | 16/01 | 17/01 |
| [T35](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/51) | Mesurer coût, temps de calcul et limites | 18/01 | 19/01 |
| [T37](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/53) | Geler les fonctionnalités et corriger les bugs | 18/01 | 22/01 |

### Ismail (`ismailsghiouri`) — production

| Issue | Tâche | Début | Échéance |
| --- | --- | --- | --- |
| [T03](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/19) | Comprendre le métier CIR / CII | 28/12 | 30/12 |
| [T04](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/20) | Définir la vision produit et les critères de succès | 30/12 | 31/12 |
| [T17](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/33) | Développer l'interface v0 | 04/01 | 09/01 |
| [T10](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/26) | Rédiger 2 rapports CIR à la main (référence humaine) | 04/01 | 10/01 |
| [T18](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/34) | Faire tourner la démo de bout en bout | 10/01 | 10/01 |
| [T20](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/36) | Préparer la revue de mi-parcours | 11/01 | 12/01 |
| [T22](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/38) | Entraîner un reranker (learning to rank) | 11/01 | 15/01 |
| [T31](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/47) | Mode consultant : relire et valider le brouillon *(bonus)* | 11/01 | 17/01 |
| [T21](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/37) | Intégrer les retours de la revue | 13/01 | 13/01 |
| [T32](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/48) | Benchmark de la recherche de sources | 16/01 | 18/01 |
| [T34](https://github.com/kenzaidr/SUJET-2-Leyton-x-ESISA-APEX/issues/50) | Comparer rapport IA et rapport manuel | 18/01 | 21/01 |

## Règles

- Une tâche = une branche = une pull request relue par un autre membre.
- Chacun commite sous son nom.
- Les tâches *bonus* ne commencent que si le parcours v0 marche le 10/01.
- Du 23/01 au 24/01 : répétitions et corrections bloquantes uniquement.

## À confirmer

- Date de la revue de mi-parcours (T20, T21).
- T01, T03 à T07 et T12 : fermer celles qui sont déjà faites.
