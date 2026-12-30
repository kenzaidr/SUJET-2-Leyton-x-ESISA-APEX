"""Lecture et écriture des CSV de reports/comparaison/, compatibles avec Excel en français."""

import csv
from pathlib import Path


class ErreurDonnees(ValueError):
    """Une saisie manque ou est incohérente : on refuse de calculer plutôt que de deviner."""


COLONNES = {
    "temps.csv": ["dossier", "version", "phase", "personne", "debut", "fin", "commentaire"],
    "cle.csv": ["code", "dossier", "version"],
    "ordre.csv": ["relecteur", "rang", "code"],
    "notes.csv": ["relecteur", "code", "S1", "S2", "T1", "T2", "P1", "P2", "P3", "commentaire"],
    "avis.csv": ["relecteur", "dossier", "prefere", "devine_ia"],
}


def lire(dossier: Path, nom: str) -> list[dict[str, str]]:
    chemin = dossier / nom
    if not chemin.exists():
        raise ErreurDonnees(f"{nom} est introuvable dans {dossier}")
    # Excel ajoute un BOM et peut remplacer « ; » par « , »
    texte = chemin.read_text(encoding="utf-8-sig")
    entete = texte.partition("\n")[0]
    lecteur = csv.DictReader(texte.splitlines(), delimiter=";" if ";" in entete else ",")
    manquantes = set(COLONNES[nom]) - {"commentaire"} - set(lecteur.fieldnames or [])
    if manquantes:
        raise ErreurDonnees(f"{nom} : colonnes manquantes : {', '.join(sorted(manquantes))}")
    lignes = [{c: (ligne.get(c) or "").strip() for c in COLONNES[nom]} for ligne in lecteur]
    return [ligne for ligne in lignes if any(ligne.values())]


def ecrire(dossier: Path, nom: str, lignes: list[dict]) -> None:
    with (dossier / nom).open("w", encoding="utf-8-sig", newline="") as fichier:
        sortie = csv.DictWriter(fichier, COLONNES[nom], delimiter=";", restval="")
        sortie.writeheader()
        sortie.writerows(lignes)
