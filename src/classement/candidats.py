"""Lance la recherche de référence sur tous les dossiers et garde les candidats sur disque.

python -m classement.candidats --donnees data/multixscience
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from classement.donnees import charger, texte_source
from classement.moteurs import BM25, Dense, fusion_rrf, retirer

PROFONDEUR = 100
MARGE = 10  # de quoi retirer l'article d'origine sans descendre sous PROFONDEUR


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--donnees", type=Path, default=Path("data/multixscience"))
    args = ap.parse_args()

    jeu = charger(args.donnees)
    ids = list(jeu.sources)
    textes = [texte_source(jeu.sources[i]) for i in ids]
    # Une copie mot pour mot du projet dans le corpus est l'article d'origine sous un autre nom.
    par_texte: dict[str, set[str]] = {}
    for i, t in zip(ids, textes, strict=True):
        par_texte.setdefault(t.lower(), set()).add(i)

    bm25, dense = BM25(ids, textes), Dense(ids, textes, args.donnees / "cache")
    for nom in ("projets", "projets_fr"):
        if not (args.donnees / f"{nom}.jsonl").exists():
            continue
        version = charger(args.donnees, f"{nom}.jsonl")
        dossiers = list(version.projets)
        requetes = [version.projets[d] for d in dossiers]
        n = PROFONDEUR + MARGE
        sortie = {}
        for d, a, b in zip(
            dossiers, bm25.chercher(requetes, n), dense.chercher(requetes, n), strict=True
        ):
            exclues = version.exclues[d] | par_texte.get(jeu.projets[d].lower(), set())
            a, b = retirer(a, exclues, PROFONDEUR), retirer(b, exclues, PROFONDEUR)
            sortie[d] = {"bm25": a, "dense": b, "hybride": fusion_rrf([a, b], PROFONDEUR)}
        chemin = args.donnees / f"candidats_{nom}.json"
        chemin.write_text(json.dumps(sortie), encoding="utf-8")
        print(f"{chemin} : {len(sortie)} dossiers")


if __name__ == "__main__":
    main()
