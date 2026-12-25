"""Connecteur Semantic Scholar (Graph API v1).

Doc : https://api.semanticscholar.org/api-docs/graph . Sans clé, on partage un pool
public souvent saturé (HTTP 429) : on espace donc les appels de 3 s. Avec une clé
(``S2_API_KEY``), 1 appel par seconde.
Sert surtout à compléter les résumés manquants d'OpenAlex (``completer_resumes``).
"""

from __future__ import annotations

from typing import Any

from recherche.connecteurs.base import Connecteur
from recherche.normalisation import id_arxiv_sans_version, nettoyer_texte, normaliser_doi
from recherche.schema import Source

BASE = "https://api.semanticscholar.org/graph/v1"
FIELDS = ",".join(
    [
        "paperId",
        "externalIds",
        "title",
        "abstract",
        "authors",
        "year",
        "venue",
        "publicationTypes",
        "url",
        "openAccessPdf",
        "fieldsOfStudy",
        "citationCount",
    ]
)
TAILLE_LOT = 500

TYPES = {
    "JournalArticle": "article",
    "Review": "article",
    "Conference": "conference",
    "Book": "livre",
    "BookSection": "chapitre",
    "Dataset": "autre",
}


def parse_paper(p: dict[str, Any]) -> Source:
    ext = p.get("externalIds") or {}
    ids = {"semantic_scholar": p["paperId"]} if p.get("paperId") else {}
    if ext.get("ArXiv"):
        ids["arxiv"] = id_arxiv_sans_version(ext["ArXiv"])
    types = p.get("publicationTypes") or []
    type_ = next((TYPES[t] for t in types if t in TYPES), None)
    if type_ is None:
        type_ = "preprint" if ext.get("ArXiv") else "autre"
    return Source(
        origine="semantic_scholar",
        title=nettoyer_texte(p.get("title")) or "",
        doi=normaliser_doi(ext.get("DOI")),
        abstract=nettoyer_texte(p.get("abstract")),
        authors=[a["name"] for a in (p.get("authors") or []) if a.get("name")],
        year=p.get("year"),
        venue=p.get("venue") or None,
        type=type_,
        url=p.get("url"),
        pdf_url=(p.get("openAccessPdf") or {}).get("url") or None,
        concepts=list(p.get("fieldsOfStudy") or []),
        cited_by_count=p.get("citationCount"),
        ids=ids,
    )


class SemanticScholar(Connecteur):
    nom = "semantic_scholar"

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        if self._http_interne:
            self.http.intervalle_min = 1.0 if self.config.s2_api_key else 3.0

    def _headers(self) -> dict[str, str]:
        return {"x-api-key": self.config.s2_api_key} if self.config.s2_api_key else {}

    def search(self, query: str, n: int = 25) -> list[Source]:
        sources: list[Source] = []
        offset = 0
        while len(sources) < n:
            limite = min(100, n - len(sources))
            r = self.http.get(
                f"{BASE}/paper/search",
                {"query": query, "limit": limite, "offset": offset, "fields": FIELDS},
            )
            donnees = (r or {}).get("data") or []
            sources.extend(parse_paper(p) for p in donnees if p.get("title"))
            if len(donnees) < limite:
                break
            offset += limite
        return sources[:n]

    def get_work(self, identifiant: str) -> Source | None:
        """``paperId``, ``DOI:10.x/y``, ``ARXIV:2101.00001``..."""
        p = self.http.get(f"{BASE}/paper/{identifiant}", {"fields": FIELDS})
        return parse_paper(p) if p else None

    def get_batch(self, identifiants: list[str]) -> list[Source | None]:
        """Jusqu'à 500 identifiants par appel ; ``None`` pour les introuvables."""
        resultats: list[Source | None] = []
        for k in range(0, len(identifiants), TAILLE_LOT):
            lot = identifiants[k : k + TAILLE_LOT]
            r = self.http.post(f"{BASE}/paper/batch", {"fields": FIELDS}, {"ids": lot}) or []
            resultats.extend(parse_paper(p) if p else None for p in r)
        return resultats

    def completer_resumes(self, sources: list[Source]) -> int:
        """Remplit les résumés (et PDF) manquants par DOI. Renvoie le nombre complété."""
        a_completer = [s for s in sources if not s.abstract and s.doi]
        if not a_completer:
            return 0
        trouves = self.get_batch([f"DOI:{s.doi}" for s in a_completer])
        n = 0
        for s, t in zip(a_completer, trouves, strict=False):
            if t and t.abstract:
                s.abstract = t.abstract
                s.pdf_url = s.pdf_url or t.pdf_url
                s.ids.update({k: v for k, v in t.ids.items() if k not in s.ids})
                if "semantic_scholar" not in s.origines:
                    s.origines.append("semantic_scholar")
                n += 1
        return n
