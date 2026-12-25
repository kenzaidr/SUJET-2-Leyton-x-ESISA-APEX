"""Connecteur OpenAlex, la source pivot (identifiants ``W...``, références, thèmes).

Doc : https://docs.openalex.org . Sans clé gratuite (``OPENALEX_API_KEY``), le
quota est très réduit et seule la première page d'une liste est accessible. Une recherche
coûte ~0,001 $ de crédit, un appel par identifiant est gratuit, une liste filtrée ~0,0001 $ :
on privilégie donc les filtres.
"""

from __future__ import annotations

import logging
from typing import Any

from recherche.connecteurs.base import Connecteur
from recherche.normalisation import (
    id_openalex_court,
    nettoyer_texte,
    normaliser_doi,
    reconstruire_resume,
)
from recherche.schema import Source

log = logging.getLogger(__name__)

BASE = "https://api.openalex.org"
SELECT = ",".join(
    [
        "id",
        "doi",
        "title",
        "display_name",
        "publication_year",
        "type",
        "language",
        "primary_location",
        "open_access",
        "authorships",
        "abstract_inverted_index",
        "referenced_works",
        "topics",
        "primary_topic",
        "cited_by_count",
        "ids",
    ]
)
TAILLE_LOT = 50  # identifiants par filtre « OU »
PAR_PAGE_MAX = 200

TYPES = {
    "article": "article",
    "review": "article",
    "letter": "article",
    "preprint": "preprint",
    "posted-content": "preprint",
    "book-chapter": "chapitre",
    "book": "livre",
    "dissertation": "these",
}


def parse_work(w: dict[str, Any]) -> Source:
    oa_id = id_openalex_court(w.get("id"))
    loc = w.get("primary_location") or {}
    src = loc.get("source") or {}
    type_ = TYPES.get(w.get("type") or "", "autre")
    if src.get("type") == "conference":
        type_ = "conference"
    elif src.get("type") == "repository" and type_ == "article":
        type_ = "preprint"
    ids: dict[str, str] = {"openalex": oa_id} if oa_id else {}
    for cle in ("pmid", "mag"):
        if (w.get("ids") or {}).get(cle):
            ids[cle] = str(w["ids"][cle]).rsplit("/", 1)[-1]
    concepts = [t["display_name"] for t in (w.get("topics") or []) if t.get("display_name")]
    pt = w.get("primary_topic") or {}
    if pt.get("id"):
        ids["openalex_topic"] = id_openalex_court(pt["id"])
    doi = normaliser_doi(w.get("doi"))
    return Source(
        origine="openalex",
        title=nettoyer_texte(w.get("title") or w.get("display_name")) or "",
        doi=doi,
        abstract=reconstruire_resume(w.get("abstract_inverted_index")),
        authors=[
            a["author"]["display_name"]
            for a in (w.get("authorships") or [])
            if (a.get("author") or {}).get("display_name")
        ],
        year=w.get("publication_year"),
        venue=src.get("display_name"),
        type=type_,
        url=loc.get("landing_page_url") or (f"https://doi.org/{doi}" if doi else w.get("id")),
        pdf_url=(w.get("open_access") or {}).get("oa_url") or loc.get("pdf_url"),
        langue=w.get("language"),
        concepts=concepts,
        referenced_works=[id_openalex_court(r) for r in (w.get("referenced_works") or [])],
        cited_by_count=w.get("cited_by_count"),
        ids=ids,
    )


class OpenAlex(Connecteur):
    nom = "openalex"
    intervalle_defaut = 0.1  # 10 req/s, bien sous la limite de 30 req/s d'une clé gratuite

    def _params(self, **extra: Any) -> dict[str, Any]:
        p: dict[str, Any] = {"select": SELECT, **extra}
        if self.config.openalex_api_key:
            p["api_key"] = self.config.openalex_api_key
        if self.config.contact_email:
            p["mailto"] = self.config.contact_email
        return p

    def _lister(self, n: int, **params: Any) -> list[dict[str, Any]]:
        """Liste paginée par curseur, ``n`` résultats au plus."""
        resultats: list[dict[str, Any]] = []
        curseur = "*"
        while curseur and len(resultats) < n:
            page = self.http.get(
                f"{BASE}/works",
                self._params(
                    per_page=min(PAR_PAGE_MAX, n - len(resultats)), cursor=curseur, **params
                ),
            )
            if not page or not page.get("results"):
                break
            resultats.extend(page["results"])
            curseur = (page.get("meta") or {}).get("next_cursor")
        return resultats[:n]

    # -- API publique --------------------------------------------------------
    def get_work_brut(self, identifiant: str) -> dict[str, Any] | None:
        """``W123``, une URL OpenAlex ou ``doi:10.x/y``."""
        i = identifiant.strip()
        if i.lower().startswith("doi:") or i.startswith("10."):
            i = "doi:" + (normaliser_doi(i) or i)
        else:
            i = id_openalex_court(i) or i
        return self.http.get(f"{BASE}/works/{i}", self._params())

    def get_work(self, identifiant: str) -> Source | None:
        w = self.get_work_brut(identifiant)
        return parse_work(w) if w else None

    def get_works(self, identifiants: list[str]) -> list[Source]:
        """Plusieurs articles par lots de 50 (un appel « liste » au lieu de 50 appels)."""
        ids = [id_openalex_court(i) for i in identifiants if i]
        sources: list[Source] = []
        for k in range(0, len(ids), TAILLE_LOT):
            lot = ids[k : k + TAILLE_LOT]
            for w in self._lister(len(lot), filter="openalex:" + "|".join(lot)):
                sources.append(parse_work(w))
        return sources

    def get_references(self, identifiant: str) -> list[Source]:
        """Les travaux cités par l'article (futurs positifs de la vérité terrain)."""
        w = self.get_work_brut(identifiant)
        if not w:
            return []
        return self.get_works(w.get("referenced_works") or [])

    def search(
        self, query: str, n: int = 25, topic: str | None = None, filtres: str | None = None
    ) -> list[Source]:
        f = [x for x in (filtres, f"primary_topic.id:{topic}" if topic else None) if x]
        extra = {"filter": ",".join(f)} if f else {}
        return [parse_work(w) for w in self._lister(n, search=query, **extra)]

    def similaires(
        self,
        origine: dict[str, Any],
        n: int = 50,
        exclure: set[str] | None = None,
        avant_publication: bool = True,
    ) -> list[Source]:
        """Articles du même thème principal, non cités (futurs négatifs difficiles).

        Triés par nombre de citations, publiés au plus tard l'année de l'article
        d'origine (un état de l'art ne cite pas le futur).
        """
        topic = id_openalex_court((origine.get("primary_topic") or {}).get("id"))
        if not topic:
            log.warning("Pas de thème principal pour %s : aucun négatif", origine.get("id"))
            return []
        exclure = set(exclure or ()) | {id_openalex_court(origine["id"])}
        filtres = [f"primary_topic.id:{topic}", "has_abstract:true"]
        if avant_publication and origine.get("publication_year"):
            filtres.append(f"publication_year:<{origine['publication_year'] + 1}")
        brut = self._lister(n + len(exclure), filter=",".join(filtres), sort="cited_by_count:desc")
        sources = [parse_work(w) for w in brut]
        return [s for s in sources if s.source_id not in exclure][:n]
