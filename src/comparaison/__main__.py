"""python -m comparaison preparer | calculer (mode d'emploi : docs/evaluation/protocole.md)."""

import argparse
import random
import sys
from pathlib import Path

from comparaison.calcul import synthese
from comparaison.fichiers import ErreurDonnees
from comparaison.preparation import preparer


def main(arguments: list[str] | None = None) -> int:
    analyseur = argparse.ArgumentParser(prog="python -m comparaison")
    analyseur.add_argument("--donnees", type=Path, default=Path("reports/comparaison"))
    commandes = analyseur.add_subparsers(dest="commande", required=True)
    tirage = commandes.add_parser("preparer", help="tirer les codes et l'ordre de lecture")
    tirage.add_argument("--dossiers", nargs="+", required=True)
    tirage.add_argument("--relecteurs", nargs="+", required=True, help="pseudonymes : R1 R2 R3")
    commandes.add_parser("calculer", help="écrire resultats.md à partir des saisies")
    options = analyseur.parse_args(arguments)
    try:
        if options.commande == "preparer":
            preparer(options.donnees, options.dossiers, options.relecteurs, random.Random())
            print(f"Codes et fiches de saisie créés dans {options.donnees}")
        else:
            texte = synthese(options.donnees)
            (options.donnees / "resultats.md").write_text(texte, encoding="utf-8")
            print(texte)
    except ErreurDonnees as erreur:
        print(f"Erreur : {erreur}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
