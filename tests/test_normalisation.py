from recherche.normalisation import (
    id_arxiv_sans_version,
    id_openalex_court,
    nettoyer_texte,
    normaliser_doi,
    normaliser_titre,
    reconstruire_resume,
)


def test_doi():
    assert normaliser_doi("https://doi.org/10.1145/ABC.1") == "10.1145/abc.1"
    assert normaliser_doi("doi:10.1/x ") == "10.1/x"
    assert normaliser_doi("http://dx.doi.org/10.5/Y") == "10.5/y"
    assert normaliser_doi("pas un doi") is None
    assert normaliser_doi(None) is None


def test_titre():
    assert (
        normaliser_titre("État de l'Art : Réseaux de Neurones!")
        == "etat de l art reseaux de neurones"
    )
    assert normaliser_titre(None) == ""


def test_nettoyer_texte():
    assert nettoyer_texte("<jats:p>Un  &amp;\n deux</jats:p>") == "Un & deux"
    assert nettoyer_texte("   ") is None


def test_resume_inverse():
    assert reconstruire_resume({"monde": [1], "Bonjour": [0], "!": [2]}) == "Bonjour monde !"
    assert reconstruire_resume(None) is None


def test_identifiants():
    assert id_openalex_court("https://openalex.org/W123") == "W123"
    assert id_arxiv_sans_version("http://arxiv.org/abs/2101.00001v2") == "2101.00001"
    assert id_arxiv_sans_version("hep-th/9901001v1") == "hep-th/9901001"
