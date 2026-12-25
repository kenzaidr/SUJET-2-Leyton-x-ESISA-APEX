"""Connecteurs vers les sources scientifiques ouvertes, tous au schéma ``Source``."""

from recherche.connecteurs.arxiv import Arxiv
from recherche.connecteurs.base import Config, Connecteur
from recherche.connecteurs.epo import Epo
from recherche.connecteurs.hal import Hal
from recherche.connecteurs.openalex import OpenAlex
from recherche.connecteurs.semantic_scholar import SemanticScholar

CONNECTEURS: dict[str, type[Connecteur]] = {
    "openalex": OpenAlex,
    "semantic_scholar": SemanticScholar,
    "arxiv": Arxiv,
    "hal": Hal,
    "epo": Epo,
}

__all__ = [
    "CONNECTEURS",
    "Arxiv",
    "Config",
    "Connecteur",
    "Epo",
    "Hal",
    "OpenAlex",
    "SemanticScholar",
]
