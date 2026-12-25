import pytest
import requests

from recherche.http import ClientHTTP, ErreurAPI


class Rep:
    def __init__(self, code=200, json=None, headers=None):
        self.status_code = code
        self._json = json
        self.headers = headers or {}
        self.text = str(json)

    def json(self):
        return self._json


class Session:
    def __init__(self, reponses):
        self.reponses = list(reponses)
        self.headers = {}
        self.appels = 0

    def request(self, *a, **kw):
        self.appels += 1
        r = self.reponses.pop(0)
        if isinstance(r, Exception):
            raise r
        return r


def _client(reponses, tmp_path=None, **kw):
    attentes = []
    s = Session(reponses)
    c = ClientHTTP("test", cache_dir=tmp_path, session=s, dormir=attentes.append, **kw)
    return c, s, attentes


def test_cache_disque(tmp_path):
    c, s, _ = _client([Rep(json={"a": 1})], tmp_path)
    assert c.get("https://x/y", {"q": 1, "api_key": "secret"}) == {"a": 1}
    # même requête, autre clé d'API : servie par le cache
    assert c.get("https://x/y", {"q": 1, "api_key": "autre"}) == {"a": 1}
    assert s.appels == 1
    contenu = next(tmp_path.rglob("*.json")).read_text()
    assert "secret" not in contenu


def test_reprise_sur_429_avec_retry_after():
    c, s, attentes = _client([Rep(429, headers={"Retry-After": "7"}), Rep(503), Rep(json=[1])])
    assert c.get("https://x") == [1]
    assert attentes == [7.0, 4] and s.appels == 3


def test_reprise_sur_erreur_reseau():
    c, s, _ = _client([requests.ConnectionError("coupure"), Rep(json={"ok": True})])
    assert c.get("https://x") == {"ok": True}


def test_404_et_erreurs():
    c, _, _ = _client([Rep(404)])
    assert c.get("https://x") is None
    c, _, _ = _client([Rep(400, json="mauvaise requête")])
    with pytest.raises(ErreurAPI):
        c.get("https://x")
    c, _, _ = _client([Rep(500)] * 3, max_essais=3)
    with pytest.raises(ErreurAPI):
        c.get("https://x")


def test_quota_entre_appels():
    temps = iter([0.0, 0.2, 1.2])
    attentes = []
    c = ClientHTTP(
        "t",
        intervalle_min=1.0,
        session=Session([Rep(json=1), Rep(json=2)]),
        dormir=attentes.append,
        horloge=lambda: next(temps),
    )
    c.get("https://x/1")
    c.get("https://x/2")
    assert attentes == [pytest.approx(0.8)]
