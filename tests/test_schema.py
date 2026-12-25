import pytest

from recherche.schema import Source, valider


def test_source_id_priorites():
    assert (
        Source(title="t", origine="openalex", ids={"openalex": "W1"}, doi="10.1/a").source_id
        == "W1"
    )
    assert (
        Source(title="t", origine="hal", doi="10.1/a", ids={"hal": "hal-1"}).source_id
        == "doi:10.1/a"
    )
    assert Source(title="t", origine="arxiv", ids={"arxiv": "2101.1"}).source_id == "arxiv:2101.1"
    assert (
        Source(title="t", origine="semantic_scholar", ids={"semantic_scholar": "abc"}).source_id
        == "s2:abc"
    )


def test_sans_identifiant():
    with pytest.raises(ValueError):
        Source(title="sans identifiant", origine="hal")


def test_aller_retour_et_validation():
    s = Source(title="Titre", origine="openalex", ids={"openalex": "W1"}, year=2020, doi="10.1/a")
    d = s.to_dict()
    assert valider(d) == []
    assert Source.from_dict({**d, "champ_inconnu": 1}) == s
    assert d["origines"] == ["openalex"]


def test_validation_erreurs():
    d = Source(title="T", origine="hal", ids={"hal": "h"}).to_dict()
    d.update(type="poster", year=3000, doi="10.1/ABC", date_acces="hier", authors="x")
    erreurs = " ".join(valider(d))
    for attendu in ("type inconnu", "année invalide", "DOI non normalisé", "date_acces", "authors"):
        assert attendu in erreurs
