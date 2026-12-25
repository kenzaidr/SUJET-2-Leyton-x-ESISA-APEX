"""Connecteur HAL (archive ouverte française, API Solr).

Doc : https://api.archives-ouvertes.fr/docs/search . Pas de clé, pas de quota publié :
on reste poli avec un appel par seconde.
"""

from __future__ import annotations

from typing import Any

from recherche.connecteurs.base import Connecteur
from recherche.normalisation import nettoyer_texte, normaliser_doi
from recherche.schema import Source

BASE = "https://api.archives-ouvertes.fr/search/"
FL = ",".join(
    [
        "docid",
        "halId_s",
        "title_s",
        "abstract_s",
        "authFullName_s",
        "producedDateY_i",
        "doiId_s",
        "uri_s",
        "docType_s",
        "journalTitle_s",
        "conferenceTitle_s",
        "language_s",
        "fileMain_s",
        "keyword_s",
        "domain_s",
    ]
)
PAR_PAGE_MAX = 100

TYPES = {
    "ART": "article",
    "COMM": "conference",
    "POSTER": "conference",
    "PROCEEDINGS": "conference",
    "THESE": "these",
    "HDR": "these",
    "COUV": "chapitre",
    "OUV": "livre",
    "UNDEFINED": "preprint",
    "PREPRINT": "preprint",
    "PATENT": "brevet",
}


def _premier(v: Any) -> Any:
    if isinstance(v, list):
        return v[0] if v else None
    return v


def parse_doc(d: dict[str, Any]) -> Source:
    hal_id = d.get("halId_s")
    return Source(
        origine="hal",
        title=nettoyer_texte(_premier(d.get("title_s"))) or "",
        doi=normaliser_doi(d.get("doiId_s")),
        abstract=nettoyer_texte(_premier(d.get("abstract_s"))),
        authors=list(d.get("authFullName_s") or []),
        year=d.get("producedDateY_i"),
        venue=d.get("journalTitle_s") or d.get("conferenceTitle_s"),
        type=TYPES.get(d.get("docType_s") or "", "autre"),
        url=d.get("uri_s") or (f"https://hal.science/{hal_id}" if hal_id else None),
        pdf_url=d.get("fileMain_s"),
        langue=_premier(d.get("language_s")),
        concepts=list(d.get("keyword_s") or []),
        ids={"hal": hal_id} if hal_id else {},
    )


class Hal(Connecteur):
    nom = "hal"
    intervalle_defaut = 1.0

    def _chercher(self, q: str, n: int, **extra: Any) -> list[Source]:
        sources: list[Source] = []
        debut = 0
        while len(sources) < n:
            taille = min(PAR_PAGE_MAX, n - len(sources))
            r = self.http.get(
                BASE, {"q": q, "fl": FL, "rows": taille, "start": debut, "wt": "json", **extra}
            )
            docs = ((r or {}).get("response") or {}).get("docs") or []
            sources.extend(parse_doc(d) for d in docs if d.get("halId_s") and d.get("title_s"))
            if len(docs) < taille:
                break
            debut += taille
        return sources[:n]

    def search(self, query: str, n: int = 25) -> list[Source]:
        return self._chercher(query, n)

    def get_work(self, identifiant: str) -> Source | None:
        res = self._chercher(f'halId_s:"{identifiant}"', 1)
        return res[0] if res else None
