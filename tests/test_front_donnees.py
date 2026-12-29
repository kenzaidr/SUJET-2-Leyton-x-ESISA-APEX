"""Les fausses données de l'interface respectent le format décrit dans front/README.md."""

import json
from pathlib import Path

DONNEES = Path(__file__).parents[1] / "front" / "donnees"
BENCHMARK = Path(__file__).parents[1] / "reports" / "reranker" / "resultats.json"
SOURCES = json.loads((DONNEES / "sources.json").read_text(encoding="utf-8"))["sources"]
RAPPORT = json.loads((DONNEES / "rapport.json").read_text(encoding="utf-8"))
COMPREHENSION = json.loads((DONNEES / "comprehension.json").read_text(encoding="utf-8"))
EVALUATION = json.loads((DONNEES / "evaluation.json").read_text(encoding="utf-8"))
CITATIONS = {c["id"]: c for c in RAPPORT["citations"]}


def fragments():
    for section in RAPPORT["sections"]:
        for paragraphe in section["paragraphes"]:
            yield from paragraphe


def test_sources_classees_par_score():
    assert [s["rang"] for s in SOURCES] == list(range(1, 11))
    scores = [s["score"] for s in SOURCES]
    assert scores == sorted(scores, reverse=True)
    assert all(0 <= s <= 1 for s in scores)


def test_sources_fictives_et_cliquables():
    # example.org est réservé aux exemples : une source inventée ne pointe jamais vers un vrai site
    assert all(s["url"].startswith("https://example.org/") for s in SOURCES)


def test_le_rapport_suit_les_sept_sections():
    assert len(RAPPORT["sections"]) == 7


def test_chaque_fragment_a_une_seule_cle_connue():
    for fragment in fragments():
        assert len(fragment) == 1
        assert fragment.keys() <= {"texte", "citation", "document", "a_completer"}


def test_chaque_citation_du_texte_existe_et_sert():
    citees = [f["citation"] for f in fragments() if "citation" in f]
    assert citees == list(CITATIONS)


def test_chaque_citation_renvoie_a_un_passage_de_sa_source():
    passages = {s["source_id"]: s["passages"] for s in SOURCES}
    for citation in CITATIONS.values():
        assert citation["passage"] in passages[citation["source_id"]]
        assert citation["statut"] in {"soutenue", "a_verifier", "non_soutenue"}


def test_une_source_garde_le_meme_numero():
    paires = {(c["source_id"], c["numero"]) for c in CITATIONS.values()}
    assert len(paires) == len({s for s, _ in paires}) == len({n for _, n in paires})


def test_chaque_source_vise_un_verrou_connu():
    codes = {v["id"] for v in COMPREHENSION["verrous"]}
    assert all(set(s["verrous"]) <= codes for s in SOURCES)


def test_la_page_evaluation_montre_les_vrais_resultats():
    # Après un nouveau benchmark, recopier son résultat dans front/donnees/evaluation.json
    assert EVALUATION["resultats"] == json.loads(BENCHMARK.read_text(encoding="utf-8"))
