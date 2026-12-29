"""Calcul de la comparaison IA / manuel. Toutes les valeurs sont inventées pour les tests."""

import random

import pytest

from comparaison.__main__ import main
from comparaison.calcul import calculer_avis, calculer_notes, calculer_temps, synthese
from comparaison.fichiers import ErreurDonnees, ecrire, lire
from comparaison.preparation import preparer

CRITERES = ["S1", "S2", "T1", "T2", "P1", "P2", "P3"]


def session(dossier, version, phase, personne, debut, fin):
    return {
        "dossier": dossier,
        "version": version,
        "phase": phase,
        "personne": personne,
        "debut": f"05/01/2027 {debut}",
        "fin": f"05/01/2027 {fin}",
    }


def temps_du_dossier(dossier):
    """Manuel : 4 h. IA : 10 min de génération et 50 min de relecture, soit 75 % de gain."""
    return [
        session(dossier, "manuel", "lecture", "A", "08:00", "08:30"),
        session(dossier, "manuel", "recherche", "A", "08:30", "10:00"),
        session(dossier, "manuel", "redaction", "A", "10:00", "11:00"),
        session(dossier, "manuel", "redaction", "A", "14:00", "14:30"),
        session(dossier, "manuel", "relecture", "A", "14:30", "15:00"),
        session(dossier, "ia", "generation", "outil", "09:00", "09:10"),
        session(dossier, "ia", "relecture", "B", "09:10", "10:00"),
    ]


def note(relecteur, code, valeurs):
    return {"relecteur": relecteur, "code": code, **dict(zip(CRITERES, valeurs, strict=True))}


@pytest.fixture
def donnees(tmp_path):
    """Deux dossiers, trois relecteurs : 4 partout pour le manuel, 4 sauf S1 = S2 = 3 pour l'IA."""
    preparer(tmp_path, ["D1", "D2"], ["R1", "R2", "R3"], random.Random(0))
    versions = {ligne["code"]: ligne["version"] for ligne in lire(tmp_path, "cle.csv")}
    ia = {
        ligne["dossier"]: c
        for c in versions
        if versions[c] == "ia"
        for ligne in lire(tmp_path, "cle.csv")
        if ligne["code"] == c
    }
    notes = [
        note(n["relecteur"], n["code"], "4444444" if versions[n["code"]] == "manuel" else "3344444")
        for n in lire(tmp_path, "notes.csv")
    ]
    ecrire(tmp_path, "notes.csv", notes)
    avis = [
        a | {"prefere": ia[a["dossier"]], "devine_ia": "aucun"} for a in lire(tmp_path, "avis.csv")
    ]
    ecrire(tmp_path, "avis.csv", avis)
    ecrire(tmp_path, "temps.csv", temps_du_dossier("D1") + temps_du_dossier("D2"))
    return tmp_path


def test_synthese_complete(donnees):
    texte = synthese(donnees)
    assert "| Temps gagné | ≥ 50 % | 75 % | atteinte |" in texte
    # Sourçage à -1, les deux autres dimensions à 0 : -1/3 en moyenne
    assert "| ≥ −0,50 point | -0,33 | atteinte |" in texte
    assert "| D1 | 4 h 00 | 0 h 10 | 0 h 50 | 1 h 00 | 75 % |" in texte
    assert "| D1 | Sourçage | 4,00 | 3,00 | -1,00 | -1,00 à -1,00 |" in texte
    assert "IA 6, manuel 0, sans préférence 0" in texte
    assert "provisoire" not in texte


def test_provisoire_si_un_dossier_a_moins_de_trois_relecteurs(donnees):
    d2 = {ligne["code"] for ligne in lire(donnees, "cle.csv") if ligne["dossier"] == "D2"}
    notes = lire(donnees, "notes.csv")
    ecrire(
        donnees, "notes.csv", [n for n in notes if n["relecteur"] != "R3" or n["code"] not in d2]
    )
    assert "atteinte (provisoire)" in synthese(donnees)


def test_les_modeles_vides_ne_donnent_aucun_resultat(tmp_path, capsys):
    preparer(tmp_path, ["D1", "D2"], ["R1", "R2", "R3"], random.Random(0))
    ecrire(tmp_path, "temps.csv", [])
    assert main(["--donnees", str(tmp_path), "calculer"]) == 1
    assert "temps.csv est vide" in capsys.readouterr().err
    assert not (tmp_path / "resultats.md").exists()


@pytest.mark.parametrize(
    ("changement", "message"),
    [
        ({"fin": "05/01/2027 07:00"}, "la fin"),
        ({"debut": "hier"}, "date"),
        ({"phase": "pause"}, "inconnus"),
        ({"personne": "b"}, "deux versions"),
    ],
)
def test_temps_refuses(changement, message):
    lignes = temps_du_dossier("D1")
    lignes[0] |= changement
    with pytest.raises(ErreurDonnees, match=message):
        calculer_temps(lignes)


def test_une_phase_oubliee_est_signalee():
    with pytest.raises(ErreurDonnees, match="lecture"):
        calculer_temps(temps_du_dossier("D1")[1:])


CLE = {"R100": ("D1", "manuel"), "R200": ("D1", "ia")}


@pytest.mark.parametrize(
    ("notes", "message"),
    [
        ([note("R1", "R100", "4444444")], "qu'une des deux"),
        ([note("R1", "R100", "4444444")] * 2, "deux fois"),
        ([note("R1", "R100", "4446444")], "T2"),
        ([note("R1", "R100", ["4"] * 6 + [""])], "P3"),
        ([note("R1", "R999", "4444444")], "inconnu"),
        ([], "aucune note"),
    ],
)
def test_notes_refusees(notes, message):
    with pytest.raises(ErreurDonnees, match=message):
        calculer_notes(notes, CLE)


def test_avis_compte_les_versions():
    lignes = [
        {"relecteur": "R1", "dossier": "D1", "prefere": "R100", "devine_ia": "R200"},
        {"relecteur": "R2", "dossier": "D1", "prefere": "aucun", "devine_ia": "R100"},
    ]
    preferences, devinettes = calculer_avis(lignes, CLE)
    assert preferences == {"manuel": 1, "aucun": 1}
    assert devinettes == {"ia": 1, "manuel": 1}


def test_chaque_relecteur_lit_tout_et_l_ordre_alterne(tmp_path):
    preparer(tmp_path, ["D1", "D2"], ["R1", "R2", "R3", "R4"], random.Random(1))
    versions = {ligne["code"]: ligne["version"] for ligne in lire(tmp_path, "cle.csv")}
    ordre = lire(tmp_path, "ordre.csv")
    premiers = []
    for relecteur in ["R1", "R2", "R3", "R4"]:
        codes = [o["code"] for o in ordre if o["relecteur"] == relecteur]
        assert sorted(codes) == sorted(versions)
        premiers += [versions[codes[0]], versions[codes[2]]]
    assert premiers.count("ia") == premiers.count("manuel")


def test_un_second_tirage_ne_remplace_pas_le_premier(tmp_path):
    preparer(tmp_path, ["D1"], ["R1"], random.Random(1))
    avant = (tmp_path / "cle.csv").read_bytes()
    with pytest.raises(ErreurDonnees, match="existe déjà"):
        preparer(tmp_path, ["D1"], ["R1"], random.Random(2))
    assert (tmp_path / "cle.csv").read_bytes() == avant


def test_lit_un_csv_enregistre_avec_des_virgules(tmp_path):
    (tmp_path / "cle.csv").write_text("code,dossier,version\nR100,D1,ia\n,,\n", encoding="utf-8")
    assert lire(tmp_path, "cle.csv") == [{"code": "R100", "dossier": "D1", "version": "ia"}]
