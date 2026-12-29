"""Benchmark de la recherche de sources sur le jeu de test (T22.3 et T32).

    python -m classement.benchmark

Écrit ``reports/reranker/`` : resultats.json, tableau.md et les courbes Recall@k. La recherche se
fait dans tout le corpus, pas seulement parmi les candidats préparés pour un dossier.
"""

from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

from classement.candidats import PROFONDEUR
from classement.donnees import Jeu, charger, texte_source
from classement.metriques import MESURES, evaluer, intervalle_ecart, moyenne, rappel_plafonne
from classement.reranker import MODELE_DEPART, Reranker, melanger, trier

NOMS = {
    "hasard": "Hasard (dans tout le corpus)",
    "hasard_candidats": "Hasard (parmi les 100 candidats)",
    "bm25": "BM25",
    "dense": "Dense (multilingual-e5-small)",
    "hybride": "Hybride (BM25 + dense, RRF)",
    "sans_entrainement": "Reranker seul, avant entraînement",
    "negatifs_hasard": "Reranker seul, négatifs au hasard",
    "negatifs_hasard_melange": "Hybride + reranker mélangés, négatifs au hasard",
    "reranker": "Reranker seul, négatifs difficiles",
    "reranker_melange": "**Hybride + reranker mélangés, négatifs difficiles**",
    "ideal": "Plafond : tri parfait des 100 candidats",
}
NOMS_COURTS = {"hybride": "l'hybride", "dense": "le dense"}
K_COURBE = (1, 2, 3, 5, 10, 15, 20, 30, 50, 75, 100)


def scorer(
    chemin: str, nom: str, langue: str, jeu: Jeu, candidats: dict, dossiers: list[str], cache: Path
) -> tuple[dict[str, list[float]], float]:
    """Scores du modèle sur les candidats de la recherche hybride, et poids du mélange."""
    modele = Reranker(chemin)
    fichier = cache / f"scores-{nom}-{langue}.json"
    if fichier.exists():
        return json.loads(fichier.read_text()), modele.poids
    scores = {}
    for i, d in enumerate(dossiers):
        liste = candidats[d]["hybride"]
        scores[d] = modele.scorer([(jeu.projets[d], texte_source(jeu.sources[s])) for s in liste])
        if i % 50 == 0:
            print(f"{nom} ({langue}) : {i}/{len(dossiers)} dossiers", flush=True)
    fichier.write_text(json.dumps(scores))
    return scores, modele.poids


def classements(
    langue: str, jeu: Jeu, candidats: dict, dossiers: list[str], modeles: dict, cache: Path
) -> dict[str, dict[str, list[str]]]:
    alea = random.Random(42)
    corpus = sorted(jeu.sources)
    verite = jeu.bonnes["test"]
    res = {
        "hasard": {d: alea.sample(corpus, PROFONDEUR) for d in dossiers},
        "hasard_candidats": {
            d: alea.sample(candidats[d]["hybride"], len(candidats[d]["hybride"])) for d in dossiers
        },
        **{m: {d: candidats[d][m] for d in dossiers} for m in ("bm25", "dense", "hybride")},
    }
    for nom, chemin in modeles.items():
        scores, poids = scorer(chemin, nom, langue, jeu, candidats, dossiers, cache)
        res[nom] = {d: trier(candidats[d]["hybride"], scores[d]) for d in dossiers}
        if nom != "sans_entrainement":
            res[f"{nom}_melange"] = {
                d: trier(candidats[d]["hybride"], melanger(scores[d], poids)) for d in dossiers
            }
    res["ideal"] = {
        d: sorted(candidats[d]["hybride"], key=lambda s: s not in verite[d]) for d in dossiers
    }
    return res


def resumer(res: dict, verite: dict[str, set[str]], reference: str) -> dict:
    details = {nom: evaluer(c, verite) for nom, c in res.items()}
    cle = "recall@10_plafonne"
    resume = {}
    for nom, d in details.items():
        ecart, bas, haut = intervalle_ecart(d[cle], details[reference][cle])
        resume[nom] = {
            **{m: round(moyenne(v.values()), 4) for m, v in d.items()},
            "ecart_vs_reference": {
                "reference": reference,
                "ecart": round(ecart, 4),
                "ic95": [round(bas, 4), round(haut, 4)],
            },
        }
    return resume


def tableau(resume: dict, reference: str) -> str:
    lignes = [
        "| Méthode | Recall@10 plafonné | Recall@10 | nDCG@10 | MRR "
        f"| Écart avec {NOMS_COURTS[reference]} (IC 95 %) |",
        "| --- | --- | --- | --- | --- | --- |",
    ]
    for nom, titre in NOMS.items():
        if nom not in resume:
            continue
        r = resume[nom]
        valeurs = " | ".join(f"{100 * r[m]:.1f} %" for m in list(MESURES)[:2])
        autres = " | ".join(f"{r[m]:.3f}" for m in list(MESURES)[2:])
        e = r["ecart_vs_reference"]
        bornes = " à ".join(f"{100 * b:+.1f}" for b in e["ic95"])
        ecart = "référence" if nom == reference else f"{100 * e['ecart']:+.1f} pts ({bornes})"
        lignes.append(f"| {titre} | {valeurs} | {autres} | {ecart} |")
    return "\n".join(lignes) + "\n"


def tracer(
    res: dict, verite: dict[str, set[str]], titre: str, chemin: Path
) -> dict[str, list[float]]:
    """Recall@k plafonné. Les couleurs suivent la méthode et restent lisibles pour un daltonien."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    styles = {
        "bm25": ("BM25", "#257de0"),
        "dense": ("Dense", "#f47230"),
        "hybride": ("Hybride", "#00b894"),
        "reranker_melange": ("Hybride + reranker", "#6a4ce2"),
    }
    encre, gris = "#191919", "#666666"
    points = {
        nom: [moyenne([rappel_plafonne(res[nom][d], b, k) for d, b in verite.items()])
              for k in K_COURBE]
        for nom in styles
    }  # fmt: skip
    fig, ax = plt.subplots(figsize=(8, 4.8), dpi=200)
    for nom, (legende, couleur) in styles.items():
        ax.plot(K_COURBE, [100 * v for v in points[nom]], color=couleur, lw=2, label=legende,
                marker="o", ms=6, mec="white", mew=1.2, solid_capstyle="round")  # fmt: skip
    ax.set_xscale("log")
    ax.set_xticks([1, 2, 5, 10, 20, 50, 100], ["1", "2", "5", "10", "20", "50", "100"])
    ax.minorticks_off()
    ax.set_ylim(0)
    ax.yaxis.set_major_formatter(lambda v, _: f"{v:.0f} %")
    ax.set_xlabel("k : nombre de sources gardées", color=gris)
    ax.set_title(
        f"Recall@k plafonné sur le jeu de test · {titre}",
        loc="left", color=encre, weight="bold", pad=34,
    )  # fmt: skip
    ax.grid(axis="y", color="#e6e6e6", lw=0.8)
    ax.set_axisbelow(True)
    ax.spines[["top", "right", "left"]].set_visible(False)
    ax.spines["bottom"].set_color("#cccccc")
    ax.tick_params(colors=gris, length=0)
    ax.legend(frameon=False, labelcolor=encre, loc="lower left", ncols=4,
              bbox_to_anchor=(-0.01, 1.0), columnspacing=1.6)  # fmt: skip
    fig.tight_layout()
    fig.savefig(chemin)
    plt.close(fig)
    return points


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--donnees", type=Path, default=Path("data/multixscience"))
    ap.add_argument("--modeles", type=Path, default=Path("models"))
    ap.add_argument("--sortie", type=Path, default=Path("reports/reranker"))
    args = ap.parse_args()
    args.sortie.mkdir(parents=True, exist_ok=True)
    cache = args.donnees / "cache"

    tous = {
        "sans_entrainement": MODELE_DEPART,
        "negatifs_hasard": str(args.modeles / "reranker-hasard"),
        "reranker": str(args.modeles / "reranker"),
    }
    vus = set().union(*charger(args.donnees).bonnes["train"].values())
    bilan: dict = {}
    textes = []
    # En français, on compare seulement la recherche et le modèle final. La référence y est la
    # recherche dense : BM25 échoue (projets français, articles anglais) et dégrade l'hybride.
    for langue, projets, modeles, reference in (
        ("en", "projets", tous, "hybride"),
        ("fr", "projets_fr", {"reranker": tous["reranker"]}, "dense"),
    ):
        titre = {"en": "Projets en anglais", "fr": "Projets traduits en français"}[langue]
        jeu = charger(args.donnees, f"{projets}.jsonl")
        candidats = json.loads((args.donnees / f"candidats_{projets}.json").read_text())
        verite = jeu.bonnes["test"]
        res = classements(langue, jeu, candidats, jeu.dossiers("test"), modeles, cache)
        nouvelles = {d: b - vus for d, b in verite.items() if b - vus}
        bilan[langue] = {
            "resultats": resumer(res, verite, reference),
            # Bonnes sources jamais vues comme bonnes à l'entraînement : test de généralisation.
            "sources_jamais_vues": {
                "dossiers": len(nouvelles),
                "bonnes_sources": sum(map(len, nouvelles.values())),
                "resultats": resumer(
                    {
                        nom: {d: [s for s in c[d] if s not in vus] for d in nouvelles}
                        for nom, c in res.items()
                    },
                    nouvelles,
                    reference,
                ),
            },
            "recall_par_k": {
                "k": K_COURBE,
                **tracer(res, verite, titre, args.sortie / f"recall-k-{langue}.png"),
            },
        }
        textes.append(f"## {titre}\n\n{tableau(bilan[langue]['resultats'], reference)}")

    bilan["donnees"] = {
        "jeu": args.donnees.name,
        "sources_dans_le_corpus": len(jeu.sources),
        "dossiers": {s: len(b) for s, b in charger(args.donnees).bonnes.items()},
        "bonnes_paires": {
            s: sum(map(len, b.values())) for s, b in charger(args.donnees).bonnes.items()
        },
    }
    (args.sortie / "resultats.json").write_text(
        json.dumps(bilan, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    (args.sortie / "tableau.md").write_text(
        "# Résultats du benchmark\n\nFichier généré par `python -m classement.benchmark`.\n\n"
        + "\n".join(textes),
        encoding="utf-8",
    )
    print("\n".join(textes))


if __name__ == "__main__":
    main()
