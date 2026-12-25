from conftest import FakeHTTP, charger

from recherche.connecteurs import Arxiv, Hal, OpenAlex, SemanticScholar
from recherche.connecteurs.arxiv import construire_requete
from recherche.connecteurs.openalex import parse_work
from recherche.schema import valider


def test_openalex_parse():
    s = parse_work(charger("openalex_work.json"))
    assert s.source_id == "W9000000001"
    assert s.doi == "10.1000/exemple.2021.001"
    assert s.title.startswith("Estimation de l'état de santé") and "<i>" not in s.title
    assert s.abstract == "Nous estimons la santé des batteries."
    assert s.authors == ["Auteur Un", "Autrice Deux"]
    assert s.year == 2021 and s.type == "article" and s.langue == "fr"
    assert s.venue == "Revue fictive de l'énergie"
    assert s.referenced_works == ["W9000000101", "W9000000102"]
    assert s.concepts == ["Battery health estimation", "Deep learning for time series"]
    assert s.ids == {"openalex": "W9000000001", "pmid": "12345", "openalex_topic": "T10001"}
    assert valider(s.to_dict()) == []


def test_openalex_search_et_params(config):
    work = charger("openalex_work.json")
    http = FakeHTTP(lambda m, u, p, c: {"results": [work], "meta": {"next_cursor": None}})
    oa = OpenAlex(config, http=http)
    res = oa.search("batterie", n=5, topic="T10001")
    assert [s.source_id for s in res] == ["W9000000001"]
    _, url, params = http.appels[0]
    assert url.endswith("/works")
    assert params["search"] == "batterie" and params["filter"] == "primary_topic.id:T10001"
    assert params["api_key"] == "cle-test" and params["per_page"] == 5


def test_openalex_get_works_par_lots(config):
    def routeur(m, u, p, c):
        ids = p["filter"].removeprefix("openalex:").split("|")
        return {
            "results": [{"id": f"https://openalex.org/{i}", "title": i} for i in ids],
            "meta": {"next_cursor": None},
        }

    http = FakeHTTP(routeur)
    res = OpenAlex(config, http=http).get_works([f"W{i}" for i in range(120)])
    assert len(res) == 120
    assert len(http.appels) == 3  # 50 + 50 + 20


def test_openalex_pagination_curseur(config):
    pages = iter(
        [
            {
                "results": [{"id": f"https://openalex.org/W{i}", "title": "a"} for i in range(200)],
                "meta": {"next_cursor": "c2"},
            },
            {
                "results": [
                    {"id": f"https://openalex.org/W{i}", "title": "b"} for i in range(200, 300)
                ],
                "meta": {"next_cursor": "c3"},
            },
        ]
    )
    http = FakeHTTP(lambda m, u, p, c: next(pages))
    res = OpenAlex(config, http=http).search("x", n=250)
    assert len(res) == 250
    assert http.appels[1][2]["cursor"] == "c2" and http.appels[1][2]["per_page"] == 50


def test_s2_search_et_parse(config):
    http = FakeHTTP(lambda m, u, p, c: charger("s2_search.json"))
    res = SemanticScholar(config, http=http).search("battery", n=10)
    a, b = res
    assert a.source_id == "doi:10.1000/exemple.2021.001" and a.type == "article"
    assert a.pdf_url == "https://exemple.org/article/1.pdf"
    assert b.source_id == "arxiv:2103.00002" and b.type == "preprint" and b.abstract is None
    assert b.venue is None


def test_s2_completer_resumes(config):
    from recherche.schema import Source

    trouve = charger("s2_search.json")["data"][0]
    http = FakeHTTP(lambda m, u, p, c: [trouve, None])
    sans = Source(
        title="T", origine="openalex", ids={"openalex": "W1"}, doi="10.1000/exemple.2021.001"
    )
    autre = Source(title="U", origine="openalex", ids={"openalex": "W2"}, doi="10.9/inconnu")
    deja = Source(
        title="V", origine="openalex", ids={"openalex": "W3"}, abstract="ok", doi="10.9/z"
    )
    n = SemanticScholar(config, http=http).completer_resumes([sans, autre, deja])
    assert n == 1
    assert sans.abstract.startswith("Nous estimons") and "semantic_scholar" in sans.origines
    assert sans.ids["semantic_scholar"].startswith("s2a")
    assert http.appels[0][3] == {"ids": ["DOI:10.1000/exemple.2021.001", "DOI:10.9/inconnu"]}


def test_arxiv(config):
    http = FakeHTTP(lambda m, u, p, c: charger("arxiv_search.xml"))
    a, b = Arxiv(config, http=http).search("battery capacity", n=10)
    assert a.source_id == "doi:10.1000/exemple.2022.777"
    assert a.ids["arxiv"] == "2103.00002"
    assert a.title == "A transformer model for battery capacity fade prediction"
    assert a.abstract == "We predict capacity fade of lithium-ion cells with a transformer."
    assert a.authors == ["Third Author", "Fourth Author"] and a.year == 2021
    assert a.venue == "Journal fictif 12 (2022) 1-10" and a.concepts == ["cs.LG", "eess.SP"]
    assert b.source_id == "arxiv:2104.00003" and b.venue == "arXiv"
    assert http.appels[0][2]["search_query"] == "all:battery AND all:capacity"
    assert construire_requete("state-of-health") == "all:state-of-health"


def test_arxiv_ignore_les_mots_vides():
    assert construire_requete("state of health") == "all:state AND all:health"
    assert construire_requete("Santé de la batterie") == "all:Santé AND all:batterie"
    assert construire_requete("the") == "all:the"


def test_hal(config):
    http = FakeHTTP(lambda m, u, p, c: charger("hal_search.json"))
    a, b = Hal(config, http=http).search("batterie", n=10)
    assert a.source_id == "doi:10.1000/exemple.2019.042" and a.type == "article"
    assert a.abstract == "Nous proposons une méthode de diagnostic & de pronostic."
    assert a.langue == "fr" and a.pdf_url.endswith("/document")
    assert b.source_id == "hal:tel-09000002" and b.type == "these" and b.abstract is None
    for s in (a, b):
        assert valider(s.to_dict()) == []
