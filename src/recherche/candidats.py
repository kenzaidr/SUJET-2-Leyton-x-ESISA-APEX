"""Construction des candidats d'un dossier et recherche multi-sources.

Pour un article d'origine (choisi dans T07) :
- ses références connues d'OpenAlex  -> role = "reference"        (futurs positifs)
- des articles du même thème non cités -> role = "negatif_difficile" (futurs négatifs)
L'article d'origine lui-même est toujours exclu des candidats.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Any

from recherche.connecteurs import CONNECTEURS, Config, OpenAlex, SemanticScholar
from recherche.dedup import dedoublonner
from recherche.schema import Source

log = logging.getLogger(__name__)

MIN_REFERENCES = 15
WORKSPACE_DEFAUT = "cir"


@dataclass
class ResultatDossier:
    dossier_id: str
    article_origine_id: str
    workspace_id: str = WORKSPACE_DEFAUT
    sources: list[Source] = field(default_factory=list)
    lignes: list[dict[str, Any]] = field(default_factory=list)
    stats: dict[str, Any] = field(default_factory=dict)


def construire_candidats(
    dossier_id: str,
    article_origine_id: str,
    openalex: OpenAlex,
    n_negatifs: int = 50,
    s2: SemanticScholar | None = None,
    workspace_id: str = WORKSPACE_DEFAUT,
) -> ResultatDossier:
    brut = openalex.get_work_brut(article_origine_id)
    if not brut:
        raise ValueError(
            f"{dossier_id} : article d'origine introuvable dans OpenAlex : {article_origine_id}"
        )
    origine_id = brut["id"].rsplit("/", 1)[-1]

    references = [s for s in openalex.get_references(origine_id) if s.source_id != origine_id]
    ids_refs = {s.source_id for s in references}
    attendues = len(brut.get("referenced_works") or [])
    if len(references) < MIN_REFERENCES:
        log.warning(
            "%s : seulement %d références trouvées (min. conseillé %d)",
            dossier_id,
            len(references),
            MIN_REFERENCES,
        )

    negatifs = openalex.similaires(brut, n=n_negatifs, exclure=ids_refs)

    # Pas de fusion floue ici : les identifiants OpenAlex sont déjà uniques, et fusionner
    # deux « W » au même titre ferait disparaître un source_id cité par annotations.csv.
    vus: set[str] = set()
    sources = [s for s in references + negatifs if not (s.source_id in vus or vus.add(s.source_id))]
    complets = s2.completer_resumes(sources) if s2 else 0

    lignes = []
    for s in sources:
        role = "reference" if s.source_id in ids_refs else "negatif_difficile"
        lignes.append(
            {
                "workspace_id": workspace_id,
                "dossier_id": dossier_id,
                "source_id": s.source_id,
                "role": role,
                "article_origine_id": origine_id,
            }
        )
    avec_resume = sum(1 for s in sources if s.abstract)
    stats = {
        "workspace_id": workspace_id,
        "dossier_id": dossier_id,
        "article_origine_id": origine_id,
        "references_attendues": attendues,
        "references_trouvees": len(references),
        "negatifs": sum(1 for x in lignes if x["role"] == "negatif_difficile"),
        "candidats": len(sources),
        "resumes_completes_s2": complets,
        "taux_resume": round(avec_resume / len(sources), 3) if sources else 0.0,
    }
    return ResultatDossier(dossier_id, origine_id, workspace_id, sources, lignes, stats)


def chercher_partout(
    query: str,
    n_par_source: int = 25,
    sources: list[str] | None = None,
    config: Config | None = None,
    connecteurs: dict[str, Any] | None = None,
) -> list[Source]:
    """Interroge plusieurs sources et fusionne les doublons.

    Une source en panne n'arrête pas les autres.
    """
    config = config or Config()
    noms = sources or list(CONNECTEURS)
    tous: list[Source] = []
    for nom in noms:
        c = (connecteurs or {}).get(nom) or CONNECTEURS[nom](config)
        try:
            res = c.search(query, n=n_par_source)
            log.info("%s : %d résultats", nom, len(res))
            tous.extend(res)
        except Exception as e:  # noqa: BLE001 - une source en panne ne bloque pas la recherche
            log.error("%s indisponible : %s", nom, e)
    return dedoublonner(tous)
