"""Connecteur arXiv (API Atom).

Doc : https://info.arxiv.org/help/api/user-manual.html . arXiv demande au moins 3 s
entre deux appels et une seule connexion à la fois.
"""

from __future__ import annotations

import re
import xml.etree.ElementTree as ET

from recherche.connecteurs.base import Connecteur
from recherche.normalisation import (
    id_arxiv_sans_version,
    mots_utiles,
    nettoyer_texte,
    normaliser_doi,
)
from recherche.schema import Source

BASE = "https://export.arxiv.org/api/query"
NS = {
    "atom": "http://www.w3.org/2005/Atom",
    "arxiv": "http://arxiv.org/schemas/atom",
    "opensearch": "http://a9.com/-/spec/opensearch/1.1/",
}
PAR_PAGE_MAX = 100


def _texte(e: ET.Element, chemin: str) -> str | None:
    x = e.find(chemin, NS)
    return x.text if x is not None and x.text else None


def parse_flux(xml: str) -> list[Source]:
    racine = ET.fromstring(xml)
    sources = []
    for e in racine.findall("atom:entry", NS):
        id_brut = _texte(e, "atom:id")
        titre = nettoyer_texte(_texte(e, "atom:title"))
        if not id_brut or not titre or titre.lower() == "error":
            continue
        arxiv_id = id_arxiv_sans_version(id_brut)
        doi = normaliser_doi(_texte(e, "arxiv:doi"))
        publie = _texte(e, "atom:published") or ""
        pdf = next(
            (lien.get("href") for lien in e.findall("atom:link", NS) if lien.get("title") == "pdf"),
            None,
        )
        sources.append(
            Source(
                origine="arxiv",
                title=titre,
                doi=doi,
                abstract=nettoyer_texte(_texte(e, "atom:summary")),
                authors=[
                    n.text.strip()
                    for n in e.findall("atom:author/atom:name", NS)
                    if n.text and n.text.strip()
                ],
                year=int(publie[:4]) if re.match(r"\d{4}", publie) else None,
                venue=nettoyer_texte(_texte(e, "arxiv:journal_ref")) or "arXiv",
                type="preprint",
                url=f"https://arxiv.org/abs/{arxiv_id}",
                pdf_url=pdf,
                concepts=[c.get("term") for c in e.findall("atom:category", NS) if c.get("term")],
                ids={"arxiv": arxiv_id},
            )
        )
    return sources


def construire_requete(query: str) -> str:
    """« battery state of health » -> all:battery AND all:state AND all:health"""
    # arXiv n'indexe pas les mots vides : « all:of » relié par AND donne toujours 0 résultat.
    return " AND ".join(f"all:{m}" for m in mots_utiles(query)) or "all:*"


class Arxiv(Connecteur):
    nom = "arxiv"
    intervalle_defaut = 3.0

    def search(self, query: str, n: int = 25) -> list[Source]:
        sources: list[Source] = []
        debut = 0
        while len(sources) < n:
            taille = min(PAR_PAGE_MAX, n - len(sources))
            xml = self.http.get(
                BASE,
                {
                    "search_query": construire_requete(query),
                    "start": debut,
                    "max_results": taille,
                    "sortBy": "relevance",
                },
                format="texte",
            )
            page = parse_flux(xml) if xml else []
            sources.extend(page)
            if len(page) < taille:
                break
            debut += taille
        return sources[:n]

    def get_work(self, identifiant: str) -> Source | None:
        xml = self.http.get(BASE, {"id_list": id_arxiv_sans_version(identifiant)}, format="texte")
        res = parse_flux(xml) if xml else []
        return res[0] if res else None
