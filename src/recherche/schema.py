"""Schéma commun d'une source (contrat ``data/corpus/sources.jsonl``).

Voir ``docs/contrats-donnees.md`` pour la description champ par champ.
"""

from __future__ import annotations

import datetime as dt
from dataclasses import asdict, dataclass, field, fields
from typing import Any

SCHEMA_VERSION = "1.2"

TYPES = ("article", "preprint", "conference", "these", "chapitre", "livre", "brevet", "autre")
ORIGINES = ("openalex", "semantic_scholar", "arxiv", "hal", "epo", "lens")

# Ordre de préférence quand deux sources décrivent le même article.
PRIORITE_ORIGINES = ("openalex", "semantic_scholar", "hal", "arxiv", "epo", "lens")


def aujourd_hui() -> str:
    return dt.date.today().isoformat()


@dataclass
class Source:
    title: str
    origine: str
    source_id: str = ""
    doi: str | None = None
    abstract: str | None = None
    authors: list[str] = field(default_factory=list)
    year: int | None = None
    venue: str | None = None
    type: str = "autre"
    url: str | None = None
    pdf_url: str | None = None
    langue: str | None = None
    concepts: list[str] = field(default_factory=list)
    referenced_works: list[str] = field(default_factory=list)
    cited_by_count: int | None = None
    ids: dict[str, str] = field(default_factory=dict)
    origines: list[str] = field(default_factory=list)
    date_acces: str = field(default_factory=aujourd_hui)

    def __post_init__(self) -> None:
        if self.origine not in self.origines:
            self.origines = [self.origine, *self.origines]
        if not self.source_id:
            self.source_id = calculer_source_id(self)

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        return {k: d[k] for k in ORDRE_CHAMPS}

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> Source:
        noms = {f.name for f in fields(cls)}
        return cls(**{k: v for k, v in d.items() if k in noms})


ORDRE_CHAMPS = (
    "source_id", "doi", "title", "abstract", "authors", "year", "venue", "type", "url",
    "pdf_url", "langue", "origine", "origines", "concepts", "referenced_works",
    "cited_by_count", "ids", "date_acces",
)  # fmt: skip


def calculer_source_id(s: Source) -> str:
    """Clé partagée par tous les fichiers.

    Priorité : identifiant OpenAlex (``W...``), puis ``doi:``, ``arxiv:``, ``hal:``, ``s2:``,
    ``brevet:``.
    """
    if s.ids.get("openalex"):
        return s.ids["openalex"]
    if s.doi:
        return f"doi:{s.doi}"
    prefixes = {"arxiv": "arxiv", "hal": "hal", "semantic_scholar": "s2", "brevet": "brevet"}
    for cle, prefixe in prefixes.items():
        if s.ids.get(cle):
            return f"{prefixe}:{s.ids[cle]}"
    raise ValueError(f"Source sans identifiant : {s.title!r}")


def valider(d: dict[str, Any]) -> list[str]:
    """Liste des erreurs d'une ligne de ``sources.jsonl`` (vide si conforme)."""
    erreurs: list[str] = []
    for champ in ("source_id", "title", "origine", "type", "date_acces"):
        if not d.get(champ):
            erreurs.append(f"champ obligatoire manquant : {champ}")
    if d.get("type") and d["type"] not in TYPES:
        erreurs.append(f"type inconnu : {d['type']}")
    if d.get("origine") and d["origine"] not in ORIGINES:
        erreurs.append(f"origine inconnue : {d['origine']}")
    if d.get("year") is not None and not (isinstance(d["year"], int) and 1600 < d["year"] < 2100):
        erreurs.append(f"année invalide : {d['year']}")
    if d.get("doi") and (not d["doi"].startswith("10.") or d["doi"] != d["doi"].lower()):
        erreurs.append(f"DOI non normalisé : {d['doi']}")
    for champ in ("authors", "concepts", "referenced_works", "origines"):
        if champ in d and not isinstance(d[champ], list):
            erreurs.append(f"{champ} doit être une liste")
    try:
        dt.date.fromisoformat(d.get("date_acces") or "")
    except ValueError:
        erreurs.append("date_acces doit être au format AAAA-MM-JJ")
    return erreurs
