"""Entraîne le reranker (T22.1) et suit l'expérience avec MLflow (T22.4).

python -m classement.entrainer --negatifs difficiles --sortie models/reranker
mlflow ui --backend-store-uri sqlite:///mlflow.db   # voir les expériences
"""

from __future__ import annotations

import argparse
import json
import os
import time
from pathlib import Path

from classement.donnees import Jeu, charger, texte_source
from classement.metriques import evaluer, moyenne
from classement.negatifs import construire_groupes
from classement.reranker import MODELE_DEPART, Reranker, melanger, trier

POIDS_TESTES = [i / 10 for i in range(11)]


def charger_projets(donnees: Path, nom: str) -> dict[str, str]:
    chemin = donnees / f"{nom}.jsonl"
    return charger(donnees, chemin.name).projets if chemin.exists() else {}


def scores_validation(
    modele: Reranker, jeu: Jeu, projets: dict[str, str], candidats: dict, dossiers: list[str]
) -> dict[str, list[float]]:
    paires = [
        (projets[d], texte_source(jeu.sources[s]))
        for d in dossiers
        for s in candidats[d]["hybride"]
    ]
    scores = iter(modele.scorer(paires))
    return {d: [next(scores) for _ in candidats[d]["hybride"]] for d in dossiers}


def mesurer(scores: dict[str, list[float]], candidats: dict, bonnes: dict, poids: float) -> float:
    classements = {d: trier(candidats[d]["hybride"], melanger(s, poids)) for d, s in scores.items()}
    verite = {d: bonnes[d] for d in scores}
    return moyenne(evaluer(classements, verite)["ndcg@10"].values())


def main() -> None:
    os.environ.setdefault("MLFLOW_DISABLE_TELEMETRY", "true")
    import mlflow
    import torch

    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--donnees", type=Path, default=Path("data/multixscience"))
    ap.add_argument("--negatifs", choices=("difficiles", "hasard"), default="difficiles")
    ap.add_argument("--sortie", type=Path, default=Path("models/reranker"))
    ap.add_argument("--groupes", type=int, default=3000)
    ap.add_argument("--lot", type=int, default=4, help="groupes par étape (1 + 5 paires chacun)")
    ap.add_argument("--lr", type=float, default=4e-5)
    ap.add_argument("--graine", type=int, default=42)
    ap.add_argument("--depart", default=MODELE_DEPART, help="modèle de départ")
    args = ap.parse_args()

    torch.manual_seed(args.graine)
    jeu = charger(args.donnees)
    candidats = json.loads((args.donnees / "candidats_projets.json").read_text())
    francais = charger_projets(args.donnees, "projets_fr")
    groupes = construire_groupes(
        {d: c["hybride"] for d, c in candidats.items()},
        jeu.bonnes["train"],
        corpus=list(jeu.sources) if args.negatifs == "hasard" else None,
        graine=args.graine,
    )[: args.groupes]
    etapes = len(groupes) // args.lot
    if not etapes:
        raise SystemExit("Pas assez d'exemples : lancer d'abord classement.candidats")

    modele = Reranker(args.depart)
    # Le vocabulaire (96 millions de poids sur 118) reste figé : 3 000 exemples ne suffiraient
    # pas à le réapprendre.
    modele.modele.get_input_embeddings().weight.requires_grad = False
    appris = [p for p in modele.modele.parameters() if p.requires_grad]
    optimiseur = torch.optim.AdamW(appris, lr=args.lr, weight_decay=0.01)
    chauffe = max(1, etapes // 10)
    rythme = torch.optim.lr_scheduler.LambdaLR(
        optimiseur, lambda e: min((e + 1) / chauffe, max(0.0, (etapes - e) / (etapes - chauffe)))
    )
    validation = jeu.dossiers("validation")

    mlflow.set_tracking_uri("sqlite:///mlflow.db")
    mlflow.set_experiment("reranker")
    with mlflow.start_run(run_name=f"negatifs-{args.negatifs}"):
        mlflow.log_params(
            {
                **{k: str(v) for k, v in vars(args).items()},
                "exemples": len(groupes),
                "dossiers_train": len({g.dossier_id for g in groupes}),
                "exemples_francais": sum(g.dossier_id in francais for g in groupes),
            }
        )
        debut, cumul = time.time(), 0.0
        modele.modele.train()
        for e in range(etapes):
            lot = groupes[e * args.lot : (e + 1) * args.lot]
            projets, sources = [], []
            for g in lot:
                # Les projets traduits sont lus en français : le vrai dossier client l'est aussi.
                texte = francais.get(g.dossier_id) or jeu.projets[g.dossier_id]
                for s in (g.positif, *g.negatifs):
                    projets.append(texte)
                    sources.append(texte_source(jeu.sources[s]))
            with torch.autocast("cpu", torch.bfloat16):
                scores = modele.modele(**modele.preparer(projets, sources)).logits
            # Dans chaque groupe, la bonne source (colonne 0) doit avoir le plus haut score.
            perte = torch.nn.functional.cross_entropy(
                scores.float().view(len(lot), -1), torch.zeros(len(lot), dtype=torch.long)
            )
            perte.backward()
            torch.nn.utils.clip_grad_norm_(appris, 1.0)
            optimiseur.step()
            rythme.step()
            optimiseur.zero_grad()
            cumul += perte.item()
            if (e + 1) % 50 == 0:
                mlflow.log_metric("perte", cumul / 50, step=e + 1)
                minutes = (time.time() - debut) / 60
                print(
                    f"étape {e + 1}/{etapes} perte {cumul / 50:.3f} {minutes:.1f} min", flush=True
                )
                cumul = 0.0

        # Le poids est choisi sur la validation : le jeu de test ne sert à aucun réglage.
        scores = scores_validation(modele, jeu, jeu.projets, candidats, validation)
        ndcg = {p: mesurer(scores, candidats, jeu.bonnes["validation"], p) for p in POIDS_TESTES}
        poids = max(POIDS_TESTES, key=lambda p: ndcg[p])
        for p, v in ndcg.items():
            mlflow.log_metric("validation_ndcg10_par_poids", v, step=round(p * 10))
        mlflow.log_metrics(
            {
                "poids": poids,
                "validation_ndcg10": ndcg[poids],
                "validation_ndcg10_hybride": ndcg[0.0],
                "minutes": (time.time() - debut) / 60,
            }
        )
        print("nDCG@10 en validation selon le poids du modèle :", ndcg)
        modele.modele.config.poids = poids
        modele.modele.save_pretrained(args.sortie)
        modele.jeton.save_pretrained(args.sortie)
        print(f"Modèle enregistré dans {args.sortie}, poids {poids}")


if __name__ == "__main__":
    main()
