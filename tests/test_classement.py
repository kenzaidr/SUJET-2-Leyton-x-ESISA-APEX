"""Tests du reranker qui ne demandent ni modèle ni groupe de dépendances ``ml``."""

import csv
import math

import pytest

from classement import metriques as m
from classement.donnees import charger, ecrire_jsonl, texte_source
from classement.moteurs import fusion_rrf, retirer
from classement.multixscience import convertir, phrases, regrouper
from classement.negatifs import construire_groupes
from classement.reranker import Reranker, melanger, trier


def test_rappel_plafonne_et_classique():
    bonnes = {f"s{i}" for i in range(40)}
    parfait = [f"s{i}" for i in range(10)]
    assert m.rappel(parfait, bonnes) == 0.25
    assert m.rappel_plafonne(parfait, bonnes) == 1.0
    assert m.rappel_plafonne(["x", "s1"], {"s1", "s2"}) == 0.5


def test_ndcg_et_rang_inverse():
    assert m.ndcg(["a", "b", "x"], {"a", "b"}) == pytest.approx(1.0)
    assert m.ndcg(["x", "a"], {"a"}) == pytest.approx(1 / math.log2(3))
    assert m.rang_inverse(["x", "y", "a"], {"a"}) == pytest.approx(1 / 3)
    assert m.rang_inverse(["x"], {"a"}) == 0


def test_un_dossier_sans_bonne_source_est_refuse():
    with pytest.raises(ValueError):
        m.rappel_plafonne(["a"], set())


def test_un_dossier_non_classe_compte_pour_zero():
    assert m.evaluer({"d1": ["a"]}, {"d1": {"a"}, "d2": {"b"}})["mrr"] == {"d1": 1.0, "d2": 0.0}


def test_intervalle_de_l_ecart():
    a = {f"d{i}": 0.6 + 0.01 * (i % 3) for i in range(30)}
    b = {d: 0.5 for d in a}
    ecart, bas, haut = m.intervalle_ecart(a, b, tirages=500)
    assert 0 < bas <= ecart <= haut
    with pytest.raises(ValueError):
        m.intervalle_ecart(a, {"autre": 1.0})


def test_fusion_rrf_favorise_les_sources_trouvees_deux_fois():
    assert fusion_rrf([["a", "b", "c"], ["d", "b", "e"]], 3)[0] == "b"
    assert retirer(["a", "b", "c"], {"a"}, 1) == ["b"]


def test_negatifs_difficiles():
    candidats = {"d1": ["p1", "n1", "n2", "p2", "n3"]}
    bonnes = {"d1": {"p1", "p2", "hors_candidats"}}
    groupes = construire_groupes(candidats, bonnes, n_negatifs=2)
    assert {g.positif for g in groupes} == {"p1", "p2"}
    assert all(set(g.negatifs) <= {"n1", "n2", "n3"} for g in groupes)


def test_negatifs_au_hasard_jamais_une_bonne_source():
    corpus = ["p1", "p2", "x1", "x2", "x3"]
    for graine in range(20):
        (g,) = construire_groupes(
            {"d1": ["p1"]}, {"d1": {"p1", "p2"}}, n_negatifs=2, corpus=corpus, graine=graine
        )
        assert len(g.negatifs) == 2 and not set(g.negatifs) & {"p1", "p2"}


def test_melange_des_scores():
    candidats = ["a", "b", "c"]
    scores = [0.1, 0.2, 5.0]
    assert trier(candidats, melanger(scores, 1.0)) == ["c", "b", "a"]
    assert trier(candidats, melanger(scores, 0.0)) == ["a", "b", "c"]
    assert melanger([3.0], 0.5) == [0.0]


def article(aid, mid, refs):
    return {
        "aid": aid,
        "mid": mid,
        "abstract": f"Projet {aid}",
        "ref_abstract": {f"@cite_{r}": {"mid": r, "abstract": t} for r, t in refs.items()},
    }


def test_conversion_multixscience(tmp_path):
    lignes = [
        article("A", "1", {"10": "dix", "11": ""}),
        article("A", "1", {"12": "douze", "1": "soi-même"}),
        article("B", "2", {"13": "treize"}),
    ]
    groupes = regrouper(lignes)
    assert set(groupes["A"]["refs"]) == {"10", "12"}  # sans résumé ou soi-même : écartés

    parties = {"train": groupes, "validation": {}, "test": regrouper([lignes[0] | {"aid": "C"}])}
    tailles = {"train": 5, "validation": 5, "test": 5}
    sources, projets, annotations = convertir(parties, tailles, min_bonnes=1)
    assert {s["source_id"] for s in sources} == {"mag:10", "mag:12", "mag:13"}

    ecrire_jsonl(tmp_path / "sources.jsonl", sources)
    ecrire_jsonl(tmp_path / "projets.jsonl", projets)
    ecrire_annotations(tmp_path, annotations)
    jeu = charger(tmp_path)
    assert jeu.bonnes["train"]["A"] == {"mag:10", "mag:12"}
    assert jeu.bonnes["test"] == {"C": {"mag:10"}}
    assert jeu.exclues["A"] == {"mag:1"}


def ecrire_annotations(dossier, lignes):
    with (dossier / "annotations.csv").open("w", encoding="utf-8", newline="") as f:
        ecrivain = csv.DictWriter(f, fieldnames=list(lignes[0]))
        ecrivain.writeheader()
        ecrivain.writerows(lignes)


def test_un_dossier_dans_deux_parties_est_refuse(tmp_path):
    ecrire_jsonl(tmp_path / "sources.jsonl", [{"source_id": "s1", "title": "T"}])
    ecrire_jsonl(tmp_path / "projets.jsonl", [{"dossier_id": "D1", "texte": "t"}])
    ligne = {"dossier_id": "D1", "source_id": "s1", "label": 1}
    ecrire_annotations(tmp_path, [ligne | {"split": "train"}, ligne | {"split": "test"}])
    with pytest.raises(ValueError, match="Fuite"):
        charger(tmp_path)


def test_textes():
    assert texte_source({"title": "Titre", "abstract": None}) == "Titre"
    assert texte_source({"title": "", "abstract": "Résumé"}) == "Résumé"
    assert phrases("Un essai. Deux essais ? oui") == ["Un essai.", "Deux essais ? oui"]


def test_sortie_de_l_etape_4():
    modele = Reranker.__new__(Reranker)  # sans charger de vrai modèle
    modele.nom, modele.poids = "faux", 1.0
    modele.scorer = lambda paires: [float(len(source)) for _, source in paires]
    sources = [
        {"source_id": "W1", "title": "Court", "year": 2020, "url": "https://exemple.org/1"},
        {"source_id": "W2", "title": "Un titre bien plus long", "abstract": "Résumé"},
    ]
    sortie = modele.classer("D001", "projet", sources, n=1)
    assert (sortie["dossier_id"], sortie["modele"]) == ("D001", "faux")
    (premiere,) = sortie["sources"]
    assert (premiere["rang"], premiere["source_id"]) == (1, "W2")
    assert 0 < premiere["score"] < 1
    assert modele.classer("D001", "projet", [])["sources"] == []
