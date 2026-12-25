"""Fonctions de nettoyage partagées par tous les connecteurs."""

from __future__ import annotations

import html
import re
import unicodedata

_PREFIXES_DOI = (
    "https://doi.org/",
    "http://doi.org/",
    "https://dx.doi.org/",
    "http://dx.doi.org/",
    "doi:",
)


def normaliser_doi(doi: str | None) -> str | None:
    """Rend un DOI nu et en minuscules : ``10.1234/abc``. ``None`` si invalide."""
    if not doi:
        return None
    d = doi.strip()
    for p in _PREFIXES_DOI:
        if d.lower().startswith(p):
            d = d[len(p) :]
            break
    d = d.strip().lower()
    return d if d.startswith("10.") and "/" in d else None


def normaliser_titre(titre: str | None) -> str:
    """Clé de comparaison : sans accents, minuscules, sans ponctuation, espaces uniques."""
    if not titre:
        return ""
    t = unicodedata.normalize("NFKD", titre)
    t = "".join(c for c in t if not unicodedata.combining(c)).lower()
    t = re.sub(r"[^a-z0-9]+", " ", t)
    return " ".join(t.split())


def nettoyer_texte(texte: str | None) -> str | None:
    """Enlève les balises (JATS, HTML), décode les entités et compacte les espaces."""
    if not texte:
        return None
    t = re.sub(r"<[^>]+>", " ", texte)
    t = html.unescape(t)
    t = " ".join(t.split())
    return t or None


def reconstruire_resume(index_inverse: dict[str, list[int]] | None) -> str | None:
    """OpenAlex stocke le résumé en index inversé {mot: [positions]} : on le remet à plat."""
    if not index_inverse:
        return None
    positions: dict[int, str] = {}
    for mot, pos in index_inverse.items():
        for p in pos:
            positions[p] = mot
    return nettoyer_texte(" ".join(positions[i] for i in sorted(positions)))


def id_openalex_court(identifiant: str | None) -> str | None:
    """``https://openalex.org/W123`` -> ``W123``."""
    if not identifiant:
        return None
    return identifiant.rstrip("/").rsplit("/", 1)[-1]


def id_arxiv_sans_version(identifiant: str) -> str:
    """``http://arxiv.org/abs/2101.00001v2`` -> ``2101.00001``."""
    i = identifiant.strip()
    for p in ("http://arxiv.org/abs/", "https://arxiv.org/abs/", "arxiv:", "arXiv:"):
        if i.startswith(p):
            i = i[len(p) :]
    return re.sub(r"v\d+$", "", i)


MOTS_VIDES = frozenset(
    """a an and are as at be by for from in into is it of on or that the to using via with
    au aux avec ce ces cette d dans de des du en et l la le les ou par pour sur un une""".split()
)


def mots_utiles(query: str) -> list[str]:
    """Mots d'une requête sans les mots vides (gardés s'il n'y a rien d'autre)."""
    mots = re.findall(r"[\w\-]+", query)
    return [m for m in mots if m.lower() not in MOTS_VIDES] or mots
