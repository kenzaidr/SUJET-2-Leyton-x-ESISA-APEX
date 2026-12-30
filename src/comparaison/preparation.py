"""Tirage des codes et de l'ordre de lecture, pour que les relecteurs ne sachent pas qui a écrit."""

import random
from pathlib import Path

from comparaison.fichiers import ErreurDonnees, ecrire


def preparer(sortie: Path, dossiers: list[str], relecteurs: list[str], alea: random.Random) -> None:
    for nom, valeurs in (("dossier", dossiers), ("relecteur", relecteurs)):
        if len(set(valeurs)) != len(valeurs):
            raise ErreurDonnees(f"le même {nom} est donné deux fois")
    existants = [
        n for n in ("cle.csv", "ordre.csv", "notes.csv", "avis.csv") if (sortie / n).exists()
    ]
    if existants:
        raise ErreurDonnees(f"{', '.join(existants)} existe déjà : rien n'a été modifié")

    rapports = [(d, v) for d in dossiers for v in ("manuel", "ia")]
    numeros = alea.sample(range(100, 1000), len(rapports))
    codes = {rapport: f"R{numero}" for rapport, numero in zip(rapports, numeros, strict=True)}

    # L'ordre alterne d'un relecteur à l'autre : aucune version n'est avantagée par sa position
    dossiers, relecteurs = alea.sample(dossiers, len(dossiers)), list(relecteurs)
    depart = alea.randrange(2)
    ordre = []
    for i, relecteur in enumerate(relecteurs):
        parcours = dossiers if i // 2 % 2 == 0 else dossiers[::-1]
        lus = []
        for dossier in parcours:
            manuel_d_abord = (depart + i + dossiers.index(dossier)) % 2 == 0
            versions = ("manuel", "ia") if manuel_d_abord else ("ia", "manuel")
            lus += [codes[dossier, version] for version in versions]
        ordre += [
            {"relecteur": relecteur, "rang": rang, "code": code} for rang, code in enumerate(lus, 1)
        ]

    sortie.mkdir(parents=True, exist_ok=True)
    # Trié par code : la position dans le fichier ne révèle rien
    cle = [{"code": c, "dossier": d, "version": v} for (d, v), c in codes.items()]
    ecrire(sortie, "cle.csv", sorted(cle, key=lambda ligne: ligne["code"]))
    ecrire(sortie, "ordre.csv", ordre)
    notes = [{"relecteur": o["relecteur"], "code": o["code"]} for o in ordre]
    ecrire(sortie, "notes.csv", notes)
    avis = [{"relecteur": r, "dossier": d} for r in relecteurs for d in sorted(dossiers)]
    ecrire(sortie, "avis.csv", avis)
