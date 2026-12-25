import json
from pathlib import Path

import pytest

from recherche.connecteurs import Config

FIXTURES = Path(__file__).parent / "fixtures"


def charger(nom: str):
    texte = (FIXTURES / nom).read_text(encoding="utf-8")
    return json.loads(texte) if nom.endswith(".json") else texte


class FakeHTTP:
    """Remplace ClientHTTP : ``routeur(methode, url, params, corps)`` rend la réponse."""

    def __init__(self, routeur):
        self.routeur = routeur
        self.appels: list[tuple] = []
        self.intervalle_min = 0.0

    def get(self, url, params=None, format="json"):
        self.appels.append(("GET", url, params))
        return self.routeur("GET", url, params or {}, None)

    def post(self, url, params=None, corps=None):
        self.appels.append(("POST", url, params, corps))
        return self.routeur("POST", url, params or {}, corps)


@pytest.fixture
def config():
    return Config(cache_dir=None, openalex_api_key="cle-test", s2_api_key=None, contact_email=None)
