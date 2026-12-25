from recherche.dedup import dedoublonner
from recherche.schema import Source


def _s(**kw):
    return Source(**{"title": "Un titre suffisamment long pour être comparé", **kw})


def test_fusion_par_doi_priorite_openalex():
    oa = _s(
        origine="openalex",
        ids={"openalex": "W1"},
        doi="10.1/a",
        abstract=None,
        authors=["A"],
        concepts=["x"],
    )
    s2 = _s(
        origine="semantic_scholar",
        ids={"semantic_scholar": "p1"},
        doi="10.1/a",
        abstract="Résumé long venant de S2",
        authors=["A.", "B."],
        concepts=["y"],
    )
    (f,) = dedoublonner([s2, oa])
    assert f.source_id == "W1"
    assert f.abstract == "Résumé long venant de S2"
    assert f.authors == ["A"]  # OpenAlex prioritaire
    assert f.concepts == ["x", "y"]
    assert f.ids == {"openalex": "W1", "semantic_scholar": "p1"}
    assert sorted(f.origines) == ["openalex", "semantic_scholar"]


def test_preprint_et_version_publiee():
    arx = _s(origine="arxiv", ids={"arxiv": "2101.1"}, type="preprint", venue="arXiv", year=2021)
    hal = _s(
        origine="hal",
        ids={"hal": "hal-1"},
        type="article",
        venue="Revue",
        year=2022,
        doi="10.1/pub",
    )
    (f,) = dedoublonner([arx, hal])
    assert f.type == "article" and f.venue == "Revue" and f.year == 2022
    assert f.source_id == "doi:10.1/pub" and f.ids["arxiv"] == "2101.1"


def test_titre_avec_accents_et_ponctuation():
    a = _s(origine="hal", title="Réseaux de neurones pour l'état de santé", ids={"hal": "h"})
    b = _s(origine="arxiv", title="Reseaux de Neurones pour l Etat de Sante.", ids={"arxiv": "1"})
    assert len(dedoublonner([a, b])) == 1


def test_titres_courts_non_fusionnes():
    a = _s(origine="hal", title="Introduction", ids={"hal": "h1"})
    b = _s(origine="hal", title="Introduction", ids={"hal": "h2"})
    assert len(dedoublonner([a, b])) == 2


def test_transitivite_et_ordre():
    # a~b par DOI, b~c par titre : les trois ne font qu'un ; d reste à part, après.
    a = _s(
        origine="openalex", ids={"openalex": "W1"}, doi="10.1/a", title="Titre A très long ok ok"
    )
    b = _s(origine="semantic_scholar", ids={"semantic_scholar": "p"}, doi="10.1/a")
    c = _s(origine="arxiv", ids={"arxiv": "1"})
    d = _s(origine="hal", ids={"hal": "h"}, title="Un tout autre article sur autre chose")
    res = dedoublonner([a, d, b, c])
    assert [r.source_id for r in res] == ["W1", "hal:h"]
    assert set(res[0].ids) == {"openalex", "semantic_scholar", "arxiv"}
