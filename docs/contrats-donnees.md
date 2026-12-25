# Contrats de données (proposition pour la réunion du 17/12)

Version du schéma : **1.2** (1.1 : ajout de `workspace_id` ; 1.2 : brevets). Quatre formats à figer ensemble (A, B et le binôme backend).
Après la réunion, toute modification passe par une pull request sur ce fichier.

Règles communes :
- Encodage UTF-8, un objet JSON par ligne (JSONL) ou CSV avec en-tête.
- **`source_id` est la clé partagée par tous les fichiers.** Règle de calcul, dans cet ordre :
  identifiant OpenAlex (`W2741809807`), sinon `doi:<doi>`, sinon `arxiv:<id>`, `hal:<id>`, `s2:<id>`,
  `brevet:<numéro de publication>` (`brevet:EP1000000A1`).
- **`workspace_id` indique l'espace de travail auquel appartient un dossier** (`cir`, `cii`...).
  Il sépare les dossiers, les candidats et les annotations d'espaces différents : on ne mélange
  jamais deux espaces. Il figure dans les fichiers qui décrivent un dossier (sections 2 à 4),
  toujours en première colonne, mais pas dans `sources.jsonl`, car un même article peut servir
  dans plusieurs espaces. Valeurs : minuscules, sans espace. **Jusqu'au 21/12, seul `cir`
  existe** ; c'est la valeur par défaut partout (`--workspace` dans la ligne de commande).
- DOI toujours nu et en minuscules : `10.1145/abc.1` (jamais `https://doi.org/...`).
- Dates au format `AAAA-MM-JJ`.
- Exemples de 3 lignes dans `data/exemples/`. `collecte valider <fichier>` vérifie un `sources.jsonl`.

---

## 1. Une source : `data/corpus/sources.jsonl`

Pas de `workspace_id` ici : un article peut servir dans plusieurs espaces.

Produit par A (`collecte construire`), lu par B, par la recherche (étape 3) et par le reranker.

| Champ | Type | Obligatoire | Description |
|---|---|---|---|
| `source_id` | str | oui | Clé partagée (voir règle ci-dessus) |
| `doi` | str \| null | | DOI normalisé |
| `title` | str | oui | Titre nettoyé (sans balises HTML) |
| `abstract` | str \| null | | Résumé. Complété par Semantic Scholar s'il manque dans OpenAlex |
| `authors` | list[str] | | Noms complets, dans l'ordre de l'article |
| `year` | int \| null | | Année de publication |
| `venue` | str \| null | | Revue, conférence ou `arXiv` |
| `type` | str | oui | `article`, `preprint`, `conference`, `these`, `chapitre`, `livre`, `brevet`, `autre` |
| `url` | str \| null | | Page de l'article (pour l'annexe de traçabilité) |
| `pdf_url` | str \| null | | PDF en accès ouvert s'il existe (pour extraire des passages) |
| `langue` | str \| null | | Code ISO 639-1 (`fr`, `en`) |
| `origine` | str | oui | Source principale : `openalex`, `semantic_scholar`, `arxiv`, `hal`, `epo`, `lens` |
| `origines` | list[str] | | Toutes les sources qui décrivent cet article (après fusion) |
| `concepts` | list[str] | | Thèmes OpenAlex, domaines S2, catégories arXiv ou mots-clés HAL |
| `referenced_works` | list[str] | | Identifiants OpenAlex des travaux cités (vide hors OpenAlex) |
| `cited_by_count` | int \| null | | Nombre de citations |
| `ids` | dict | | Tous les identifiants : `openalex`, `semantic_scholar`, `arxiv`, `hal`, `pmid`, `openalex_topic`, `brevet`, `famille_brevet` |
| `date_acces` | str | oui | Date de collecte (annexe de traçabilité du rapport CIR) |

Écarts avec la version du plan, à valider le 17/12 :
- `type` a plus de valeurs que `article|preprint|brevet` (conférences, thèses HAL, chapitres).
- Ajout de `pdf_url`, `langue`, `origines`, `cited_by_count`, `ids` : utiles pour la recherche,
  les passages, la traçabilité et le score de nouveauté, et ne cassent rien.

Pour un brevet (`type` = `brevet`, `origine` = `epo`) : `authors` contient les inventeurs et `venue`
les déposants. Les publications d'une même famille de brevets sont fusionnées.

## 2. Un dossier client : `data/dossiers/metadata.csv` (B)

```
workspace_id,dossier_id,article_origine_id,secteur,langue,fichiers,split
```

`article_origine_id` est le `source_id` OpenAlex de l'article réel qui a servi à fabriquer le
dossier. **Cette colonne ne sort jamais du dossier data : le pipeline ne la voit pas.**

### 2 bis. Entrée de la collecte : `data/dossiers/articles_origine.csv` (B -> A)

```
workspace_id,dossier_id,article_origine_id,secteur,langue,titre_court
```

Seules `workspace_id`, `dossier_id` et `article_origine_id` (identifiant `W...` ou DOI) sont lues
par la collecte. Si `workspace_id` est absente ou vide, la collecte prend `cir` (ou la valeur de
`--workspace`).
Critères conseillés : open access, au moins 15 références connues d'OpenAlex, résumé disponible.

## 3. Candidats par dossier : `data/corpus/candidats/<dossier_id>.jsonl` (A -> B)

```json
{"workspace_id": "cir", "dossier_id": "D001", "source_id": "W123", "role": "reference", "article_origine_id": "W900"}
```

- `role` : `reference` (citée par l'article d'origine) ou `negatif_difficile` (même thème
  OpenAlex, publiée au plus tard l'année de l'article d'origine, non citée).
- Le détail de chaque source est dans `sources.jsonl` (jointure sur `source_id`).
- L'article d'origine n'apparaît jamais parmi ses propres candidats.
- Comme `article_origine_id`, le champ `role` est de la vérité terrain : le pipeline ne le lit pas.
- `data/corpus/rapport_collecte.json` donne par dossier (avec son `workspace_id`) le nombre de références trouvées,
  de négatifs et le taux de résumés disponibles.

## 4. Les paires annotées : `data/annotations.csv` (B, lu par la brique ML 1)

```
workspace_id,dossier_id,source_id,label,origine_label,split
```

- `label` : 1 = pertinente, 0 = non pertinente.
- `origine_label` : `reference`, `negatif_difficile`, `manuel`.
- `split` : `train`, `validation`, `test`, découpé **par dossier**, jamais par paire.
- `workspace_id` : recopié du fichier candidats. Une paire est identifiée par
  (`workspace_id`, `dossier_id`, `source_id`).

Construction v0 : `label = 1` si `role == reference`, `0` sinon, directement depuis les fichiers
candidats.

## 5. La sortie de l'étape 4 (re-classement) : à valider avec le backend et le front

```json
{"dossier_id": "D001", "modele": "bm25-v0", "sources": [
  {"rang": 1, "source_id": "W...", "titre": "...", "annee": 2021, "url": "...",
   "score": 0.87, "passages": ["..."], "raison": "..."}
]}
```

`titre`, `annee` et `url` sont recopiés de `sources.jsonl` pour que le front n'ait pas à faire
la jointure. Exemple complet : `data/exemples/sortie_etape4.json`.

## Questions à trancher le 17/12

1. Garde-t-on les noms de champs en anglais dans `sources.jsonl` (`title`, `year`) et en français
   dans la sortie étape 4 (`titre`, `annee`) ? Proposition : oui pour aller vite, mais le noter.
2. Nombre de négatifs difficiles par dossier : 50 proposé (environ 100 candidats avec les références).
3. Les brevets entrent-ils dans la v0 du 21/12 ? Proposition : non, après.
