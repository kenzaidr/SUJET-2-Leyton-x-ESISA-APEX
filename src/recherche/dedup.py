"""Dédoublonnage : fusion par DOI, par identifiant natif, puis par titre normalisé."""

from __future__ import annotations

from recherche.normalisation import normaliser_titre
from recherche.schema import PRIORITE_ORIGINES, Source, calculer_source_id

LONGUEUR_MIN_TITRE = 25  # en dessous (« Introduction », « Editorial »...), le titre ne suffit pas


def cles(s: Source) -> set[str]:
    k = {f"doi:{s.doi}"} if s.doi else set()
    k |= {f"{nom}:{v}" for nom, v in s.ids.items() if nom != "openalex_topic"}
    if s.type == "brevet":  # titres trop génériques : seuls le numéro et la famille comptent
        return k
    t = normaliser_titre(s.title)
    if len(t) >= LONGUEUR_MIN_TITRE:
        k.add(f"titre:{t}")
    return k


def _rang(s: Source) -> int:
    return PRIORITE_ORIGINES.index(s.origine) if s.origine in PRIORITE_ORIGINES else 99


def fusionner(groupe: list[Source]) -> Source:
    """Fusionne plusieurs descriptions du même article.

    Les métadonnées viennent de la source la plus fiable (OpenAlex > Semantic Scholar >
    HAL > arXiv) ; le résumé le plus long est gardé ; listes et identifiants sont unis.
    Une version publiée l'emporte sur un preprint pour le type, la revue et le DOI.
    """
    if len(groupe) == 1:
        return groupe[0]
    tries = sorted(groupe, key=_rang)

    def premier(attr: str):
        return next((getattr(s, attr) for s in tries if getattr(s, attr)), None)

    publies = [s for s in tries if s.type != "preprint"]
    ref = publies[0] if publies else tries[0]

    def union(attr: str) -> list[str]:
        vus: list[str] = []
        for s in tries:
            for x in getattr(s, attr):
                if x not in vus:
                    vus.append(x)
        return vus

    ids: dict[str, str] = {}
    for s in reversed(tries):
        ids.update(s.ids)
    resumes = [s.abstract for s in tries if s.abstract]
    fusion = Source(
        origine=tries[0].origine,
        source_id="_",
        title=tries[0].title or premier("title") or "",
        doi=ref.doi or premier("doi"),
        abstract=max(resumes, key=len) if resumes else None,
        authors=premier("authors") or [],
        year=ref.year or premier("year"),
        venue=ref.venue or premier("venue"),
        type=ref.type,
        url=ref.url or premier("url"),
        pdf_url=premier("pdf_url"),
        langue=premier("langue"),
        concepts=union("concepts"),
        referenced_works=premier("referenced_works") or [],
        cited_by_count=max((s.cited_by_count or 0 for s in tries), default=None) or None,
        ids=ids,
        origines=union("origines"),
        date_acces=max(s.date_acces for s in tries),
    )
    fusion.source_id = calculer_source_id(fusion)
    return fusion


def dedoublonner(sources: list[Source]) -> list[Source]:
    """Regroupe les doublons (union-find sur les clés) et garde l'ordre d'apparition."""
    parent = list(range(len(sources)))

    def racine(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    par_cle: dict[str, int] = {}
    for i, s in enumerate(sources):
        for k in cles(s):
            if k in par_cle:
                a, b = racine(par_cle[k]), racine(i)
                if a != b:
                    parent[max(a, b)] = min(a, b)
            else:
                par_cle[k] = i

    groupes: dict[int, list[Source]] = {}
    for i, s in enumerate(sources):
        groupes.setdefault(racine(i), []).append(s)
    return [fusionner(g) for _, g in sorted(groupes.items())]
