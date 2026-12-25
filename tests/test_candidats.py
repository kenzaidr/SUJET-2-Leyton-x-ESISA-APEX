import json

from conftest import FakeHTTP

from recherche.candidats import chercher_partout, construire_candidats
from recherche.cli import main
from recherche.connecteurs import OpenAlex, SemanticScholar
from recherche.schema import Source, valider


def _w(i, annee=2018, refs=(), resume=True, doi=None):
    return {
        "id": f"https://openalex.org/{i}",
        "title": f"Article {i} sur les batteries lithium-ion",
        "publication_year": annee,
        "type": "article",
        "doi": doi,
        "abstract_inverted_index": {"résumé": [0], i: [1]} if resume else None,
        "referenced_works": [f"https://openalex.org/{r}" for r in refs],
        "primary_topic": {"id": "https://openalex.org/T1"},
    }


MONDE = {
    "W900": _w("W900", 2021, refs=["W101", "W102", "W103"]),
    "W101": _w("W101"),
    "W102": _w("W102"),
    "W103": _w("W103", resume=False, doi="https://doi.org/10.1/ref3"),
    "W201": _w("W201"),
    "W202": _w("W202"),
    "W203": _w("W203"),
    "W204": _w("W204"),
}


def routeur_openalex(m, url, p, c):
    if "/works/" in url:
        return MONDE.get(url.rsplit("/", 1)[-1])
    f = p.get("filter", "")
    if f.startswith("openalex:"):
        res = [MONDE[i] for i in f.removeprefix("openalex:").split("|") if i in MONDE]
    else:  # même thème, trié par citations : contient l'origine et une référence
        assert "primary_topic.id:T1" in f and "publication_year:<2022" in f
        res = [MONDE[i] for i in ("W900", "W101", "W201", "W202", "W203", "W204")]
        res = res[: p["per_page"]]
    return {"results": res, "meta": {"next_cursor": None}}


def routeur_s2(m, url, p, c):
    return [
        {
            "paperId": "s2x",
            "title": "Article W103",
            "abstract": "Résumé trouvé par S2",
            "externalIds": {"DOI": "10.1/ref3"},
        }
    ]


def test_candidats_dossier(config):
    oa = OpenAlex(config, http=FakeHTTP(routeur_openalex))
    s2 = SemanticScholar(config, http=FakeHTTP(routeur_s2))
    res = construire_candidats("D001", "W900", oa, n_negatifs=3, s2=s2)

    roles = {x["source_id"]: x["role"] for x in res.lignes}
    assert roles == {
        "W101": "reference",
        "W102": "reference",
        "W103": "reference",
        "W201": "negatif_difficile",
        "W202": "negatif_difficile",
        "W203": "negatif_difficile",
    }
    assert "W900" not in roles  # l'article d'origine n'est jamais candidat
    assert all(x["article_origine_id"] == "W900" for x in res.lignes)
    assert all(x["workspace_id"] == "cir" for x in res.lignes)  # valeur par défaut
    assert next(iter(res.lignes[0])) == "workspace_id"  # première colonne du contrat
    assert res.workspace_id == "cir" and res.stats["workspace_id"] == "cir"
    w103 = next(s for s in res.sources if s.source_id == "W103")
    assert w103.abstract == "Résumé trouvé par S2"
    assert res.stats["references_trouvees"] == 3 and res.stats["negatifs"] == 3
    assert res.stats["taux_resume"] == 1.0
    assert all(valider(s.to_dict()) == [] for s in res.sources)
    assert all("workspace_id" not in s.to_dict() for s in res.sources)  # pas dans sources.jsonl


def test_candidats_autre_workspace(config):
    oa = OpenAlex(config, http=FakeHTTP(routeur_openalex))
    res = construire_candidats("D001", "W900", oa, n_negatifs=1, workspace_id="cii")
    assert {x["workspace_id"] for x in res.lignes} == {"cii"}


class FauxConnecteur:
    def __init__(self, sources=None, erreur=None):
        self.sources, self.erreur = sources or [], erreur

    def search(self, query, n=25):
        if self.erreur:
            raise self.erreur
        return self.sources[:n]


def test_chercher_partout_fusionne_et_tolere_les_pannes(config):
    t = "Un titre commun suffisamment long pour fusionner"
    res = chercher_partout(
        "q",
        sources=["openalex", "arxiv", "hal"],
        config=config,
        connecteurs={
            "openalex": FauxConnecteur(
                [Source(title=t, origine="openalex", ids={"openalex": "W1"})]
            ),
            "arxiv": FauxConnecteur([Source(title=t, origine="arxiv", ids={"arxiv": "1"})]),
            "hal": FauxConnecteur(erreur=RuntimeError("HAL en panne")),
        },
    )
    assert len(res) == 1 and res[0].origines == ["openalex", "arxiv"]


def test_cli_construire_et_valider(tmp_path, monkeypatch, capsys):
    import recherche.cli as cli

    monkeypatch.setattr(
        cli, "OpenAlex", lambda config: OpenAlex(config, http=FakeHTTP(routeur_openalex))
    )
    articles = tmp_path / "articles_origine.csv"
    articles.write_text(
        "workspace_id,dossier_id,article_origine_id,secteur\n"
        "cir,D001,W900,energie\ncir,D002,W999,ia\n"
    )
    sortie = tmp_path / "corpus"
    code = main(
        [
            "--sans-cache",
            "construire",
            "--articles",
            str(articles),
            "--sans-s2",
            "--negatifs",
            "2",
            "--dossier-sortie",
            str(sortie),
        ]
    )
    assert code == 1  # D002 (W999) introuvable : signalé, mais D001 est produit
    rapport = json.loads((sortie / "rapport_collecte.json").read_text())
    assert rapport[0]["candidats"] == 5 and "erreur" in rapport[1]
    assert rapport[0]["workspace_id"] == "cir" and rapport[1]["workspace_id"] == "cir"
    lignes = (sortie / "candidats" / "D001.jsonl").read_text().splitlines()
    assert len(lignes) == 5
    assert all(json.loads(x)["workspace_id"] == "cir" for x in lignes)
    assert main(["valider", str(sortie / "sources.jsonl")]) == 0
    assert "5 lignes, 0 erreur(s)" in capsys.readouterr().out


def test_cli_construire_ancien_csv_sans_workspace(tmp_path, monkeypatch):
    import recherche.cli as cli

    monkeypatch.setattr(
        cli, "OpenAlex", lambda config: OpenAlex(config, http=FakeHTTP(routeur_openalex))
    )
    articles = tmp_path / "articles_origine.csv"
    articles.write_text("dossier_id,article_origine_id\nD001,W900\n")
    sortie = tmp_path / "corpus"
    args = ["--sans-cache", "construire", "--articles", str(articles), "--sans-s2"]
    assert main([*args, "--negatifs", "1", "--dossier-sortie", str(sortie)]) == 0
    lignes = (sortie / "candidats" / "D001.jsonl").read_text().splitlines()
    assert {json.loads(x)["workspace_id"] for x in lignes} == {"cir"}
