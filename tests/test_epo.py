"""Connecteur brevets. La réponse d'API est fictive, écrite d'après la documentation d'OPS."""

from types import SimpleNamespace

import pytest
from conftest import FakeHTTP, charger

from recherche.candidats import chercher_partout
from recherche.connecteurs import Config, Epo
from recherche.connecteurs.epo import construire_requete
from recherche.dedup import dedoublonner
from recherche.http import ErreurAPI
from recherche.schema import Source, valider


@pytest.fixture
def config_epo():
    return Config(cache_dir=None, epo_ops_key="cle", epo_ops_secret="secret")


def _epo(config, reponse, heure=lambda: 0.0):
    http = FakeHTTP(lambda m, u, p, c: reponse(p) if callable(reponse) else reponse)
    http.session = SimpleNamespace(headers={})
    jetons = []

    def obtenir_jeton(cle, secret):
        jetons.append((cle, secret))
        return f"jeton{len(jetons)}"

    return Epo(config, http=http, obtenir_jeton=obtenir_jeton, horloge=heure), http, jetons


def test_recherche(config_epo):
    epo, http, jetons = _epo(config_epo, charger("epo_search.xml"))
    a, b = epo.search("state of battery", n=10)  # le 3e document, vide, est ignoré
    assert a.source_id == "brevet:EP9000001A1" and a.type == "brevet"
    assert a.title == "METHOD FOR ESTIMATING THE STATE OF A BATTERY" and a.langue == "en"
    assert a.abstract == "The method estimates the battery state."
    assert a.year == 2021
    assert a.authors == ["INVENTEUR, Un"] and a.venue == "Société Fictive"
    assert a.url.endswith("EP9000001A1")
    assert b.source_id == "brevet:US2021900001A1" and b.abstract is None
    assert valider(a.to_dict()) == [] and valider(b.to_dict()) == []
    assert http.appels[0][2] == {
        "q": "(ti=state or ab=state) and (ti=battery or ab=battery)",
        "Range": "1-10",
    }
    assert http.session.headers["Authorization"] == "Bearer jeton1"
    assert jetons == [("cle", "secret")]


def test_pagination_et_aucun_resultat(config_epo):
    doc = (
        '<exchange-document country="EP" doc-number="{}" kind="A1"><bibliographic-data>'
        "<invention-title>T</invention-title></bibliographic-data></exchange-document>"
    )

    def page(p):
        debut, fin = map(int, p["Range"].split("-"))
        docs = "".join(doc.format(i) for i in range(debut, fin + 1))
        return f'<r xmlns="http://www.epo.org/exchange">{docs}</r>'

    epo, http, _ = _epo(config_epo, page)
    assert len(epo.search("battery", n=150)) == 150
    assert [a[2]["Range"] for a in http.appels] == ["1-100", "101-150"]
    epo, _, _ = _epo(config_epo, None)
    assert epo.search("rien") == []


def test_jeton_renouvele(config_epo):
    heure = [0.0]
    epo, _, jetons = _epo(config_epo, None, heure=lambda: heure[0])
    epo.search("a1")
    epo.search("a2")
    assert len(jetons) == 1
    heure[0] = 1000.0
    epo.search("a3")
    assert len(jetons) == 2


def test_get_work(config_epo):
    epo, http, _ = _epo(config_epo, charger("epo_search.xml"))
    assert epo.get_work("brevet:EP9000001A1").source_id == "brevet:EP9000001A1"
    assert http.appels[0][1].endswith("/publication/docdb/EP.9000001.A1/abstract,biblio")
    with pytest.raises(ValueError):
        epo.get_work("pas un brevet")


def test_sans_cle(caplog):
    config = Config(cache_dir=None, epo_ops_key=None, epo_ops_secret=None)
    epo, _, _ = _epo(config, None)
    with pytest.raises(ErreurAPI, match="EPO_OPS_KEY"):
        epo.search("battery")
    # Dans une recherche multi-sources, l'absence de clé ne bloque pas le reste.
    assert chercher_partout("battery", sources=["epo"], config=config) == []
    assert "EPO_OPS_KEY" in caplog.text


def test_requete_limitee_a_10_mots():
    assert construire_requete(" ".join(f"mot{i}" for i in range(15))).count(" and ") == 9
    assert construire_requete("") == ""


def test_dedoublonnage_par_famille(config_epo):
    epo, _, _ = _epo(config_epo, charger("epo_search.xml"))
    fusion = dedoublonner(epo.search("battery"))
    assert [s.source_id for s in fusion] == ["brevet:EP9000001A1"]
    # Même titre, mais article et brevets de familles différentes : rien n'est fusionné.
    t = "Battery state of health estimation method"
    sources = [
        Source(title=t, origine="hal", type="article", ids={"hal": "h1"}),
        Source(title=t, origine="epo", type="brevet", ids={"brevet": "EP1A1"}),
        Source(title=t, origine="epo", type="brevet", ids={"brevet": "EP2A1"}),
    ]
    assert len(dedoublonner(sources)) == 3
