"""Interface commune des connecteurs et configuration (clés lues dans l'environnement)."""

from __future__ import annotations

import os
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path

from recherche.http import ClientHTTP
from recherche.schema import Source


@dataclass
class Config:
    cache_dir: Path | None = Path(".cache/api")
    openalex_api_key: str | None = field(default_factory=lambda: os.getenv("OPENALEX_API_KEY"))
    s2_api_key: str | None = field(default_factory=lambda: os.getenv("S2_API_KEY"))
    epo_ops_key: str | None = field(default_factory=lambda: os.getenv("EPO_OPS_KEY"))
    epo_ops_secret: str | None = field(default_factory=lambda: os.getenv("EPO_OPS_SECRET"))
    contact_email: str | None = field(default_factory=lambda: os.getenv("CONTACT_EMAIL"))

    @property
    def user_agent(self) -> str:
        contact = f" (mailto:{self.contact_email})" if self.contact_email else ""
        return f"circe-collecte/0.1{contact}"


class Connecteur(ABC):
    """Tous les connecteurs exposent ``search`` et ``get_work`` et rendent des ``Source``."""

    nom: str = ""
    intervalle_defaut: float = 1.0

    def __init__(self, config: Config | None = None, http: ClientHTTP | None = None) -> None:
        self.config = config or Config()
        self._http_interne = http is None
        self.http = http or ClientHTTP(
            self.nom,
            intervalle_min=self.intervalle_defaut,
            cache_dir=self.config.cache_dir,
            headers={"User-Agent": self.config.user_agent, **self._headers()},
        )

    def _headers(self) -> dict[str, str]:
        return {}

    @abstractmethod
    def search(self, query: str, n: int = 25) -> list[Source]:
        """Recherche plein texte, ``n`` résultats au plus, par pertinence."""

    @abstractmethod
    def get_work(self, identifiant: str) -> Source | None:
        """Un article par son identifiant natif (ou DOI quand l'API le permet)."""
