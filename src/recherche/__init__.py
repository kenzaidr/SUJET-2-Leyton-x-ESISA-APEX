"""Collecte d'articles scientifiques pour CIRcé (Sujet 2, ESISA x Leyton).

Connecteurs OpenAlex, Semantic Scholar, arXiv et HAL, schéma commun ``Source``,
dédoublonnage et construction des candidats par dossier.
"""

from recherche.schema import SCHEMA_VERSION, Source, valider

__all__ = ["SCHEMA_VERSION", "Source", "valider"]
__version__ = "0.1.0"
