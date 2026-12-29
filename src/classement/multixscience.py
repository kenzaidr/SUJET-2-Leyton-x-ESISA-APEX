"""Prépare Multi-XScience, le jeu public utilisé en attendant les dossiers du projet.

    python -m classement.multixscience            # télécharge (60 Mo) et convertit
    python -m classement.multixscience --traduire # traduit aussi les projets en français

Un « projet » est le résumé d'un article arXiv. Ses bonnes sources sont les articles qu'il cite
dans son état de l'art. Référence : Lu, Dong et Charlin, EMNLP 2020, arxiv.org/abs/2010.14235
"""

from __future__ import annotations

import argparse
import csv
import gzip
import json
import random
import re
import urllib.request
from pathlib import Path
from typing import Any

from classement.donnees import ecrire_jsonl, lire_jsonl

URL = "https://raw.githubusercontent.com/yaolu/Multi-XScience/master/data/{}.json.gz"
FICHIERS = {"train": "train", "validation": "val", "test": "test"}
TAILLES = {"train": 1500, "validation": 100, "test": 200}
TAILLE_CORPUS = 30_000
MIN_BONNES = 5
TRADUITS_TRAIN = 400  # la traduction est lente sur processeur : une partie de train suffit
DOSSIER = Path("data/multixscience")
# La branche principale n'a pas de fichier safetensors ; cette révision contient sa conversion.
TRADUCTEUR = "Helsinki-NLP/opus-mt-en-fr"
REVISION_TRADUCTEUR = "aca69acf54f699c9f5b217f02c30dea009311638"


def regrouper(lignes: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Un article a une ligne par paragraphe d'état de l'art : on réunit ses références."""
    articles: dict[str, dict[str, Any]] = {}
    for x in lignes:
        a = articles.setdefault(
            x["aid"], {"texte": x["abstract"].strip(), "mid": x["mid"], "refs": {}}
        )
        for ref in x["ref_abstract"].values():
            resume = ref["abstract"].strip()
            if resume and ref["mid"] and ref["mid"] != x["mid"]:
                a["refs"][ref["mid"]] = resume
    return articles


def convertir(
    parties: dict[str, dict[str, dict[str, Any]]],
    tailles: dict[str, int],
    min_bonnes: int = MIN_BONNES,
    taille_corpus: int = TAILLE_CORPUS,
    graine: int = 42,
) -> tuple[list[dict], list[dict], list[dict]]:
    """Sources, projets et annotations.

    Le corpus contient les références des articles choisis, complétées par des références tirées
    au hasard chez les autres articles, jusqu'à ``taille_corpus``.
    """
    sources: dict[str, str] = {}
    projets, annotations = [], []
    for split, articles in parties.items():
        for a in articles.values():
            for mid, resume in a["refs"].items():
                sources.setdefault(mid, resume)
        possibles = sorted(i for i, a in articles.items() if len(a["refs"]) >= min_bonnes)
        random.Random(graine).shuffle(possibles)
        for aid in possibles[: tailles[split]]:
            a = articles[aid]
            projets.append(
                {
                    "dossier_id": aid,
                    "langue": "en",
                    "texte": a["texte"],
                    # L'article d'origine ne doit jamais être proposé pour son propre dossier.
                    "sources_exclues": [f"mag:{a['mid']}"],
                }
            )
            annotations += [
                {
                    "workspace_id": "multixscience",
                    "dossier_id": aid,
                    "source_id": f"mag:{mid}",
                    "label": 1,
                    "origine_label": "reference",
                    "split": split,
                }
                for mid in sorted(a["refs"])
            ]
    gardees = {x["source_id"] for x in annotations}
    autres = sorted(f"mag:{m}" for m in sources if f"mag:{m}" not in gardees)
    n_autres = min(len(autres), max(0, taille_corpus - len(gardees)))
    gardees |= set(random.Random(graine).sample(autres, n_autres))
    lignes = [
        {"source_id": f"mag:{m}", "title": "", "abstract": r}
        for m, r in sources.items()
        if f"mag:{m}" in gardees
    ]
    return lignes, projets, annotations


def telecharger(dossier: Path) -> dict[str, dict[str, dict[str, Any]]]:
    parties = {}
    for split, nom in FICHIERS.items():
        chemin = dossier / "brut" / f"{nom}.json.gz"
        if not chemin.exists():
            chemin.parent.mkdir(parents=True, exist_ok=True)
            urllib.request.urlretrieve(URL.format(nom), chemin)
        with gzip.open(chemin, "rt", encoding="utf-8") as f:
            parties[split] = regrouper(json.load(f))
    return parties


def phrases(texte: str) -> list[str]:
    return [p for p in re.split(r"(?<=[.!?])\s+(?=[A-Z])", texte) if p.strip()]


def traduire(dossier: Path, lot: int = 32) -> None:
    """Écrit ``projets_fr.jsonl`` : les dossiers du projet sont en français, pas les articles.

    Tous les projets de validation et de test sont traduits, et les premiers de train.
    """
    import torch
    from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

    jeton = AutoTokenizer.from_pretrained(TRADUCTEUR)
    modele = AutoModelForSeq2SeqLM.from_pretrained(TRADUCTEUR, revision=REVISION_TRADUCTEUR).eval()
    projets = list(lire_jsonl(dossier / "projets.jsonl"))
    # Ordre d'écriture de ``convertir`` : train, puis validation, puis test.
    n_train = TAILLES["train"]
    projets = projets[:TRADUITS_TRAIN] + projets[n_train:]
    morceaux = [(i, p) for i, x in enumerate(projets) for p in phrases(x["texte"])]
    ordre = sorted(range(len(morceaux)), key=lambda j: len(morceaux[j][1]))
    sorties = [""] * len(morceaux)
    for debut in range(0, len(ordre), lot):
        indices = ordre[debut : debut + lot]
        entree = jeton(
            [morceaux[j][1] for j in indices],
            return_tensors="pt",
            padding=True,
            truncation=True,
            max_length=256,
        )
        with torch.inference_mode(), torch.autocast("cpu", torch.bfloat16):
            sortie = modele.generate(**entree, num_beams=1, do_sample=False, max_new_tokens=256)
        for j, texte in zip(
            indices, jeton.batch_decode(sortie, skip_special_tokens=True), strict=True
        ):
            sorties[j] = texte
        if debut // lot % 20 == 0:
            print(f"{debut}/{len(ordre)} phrases", flush=True)
    textes: list[list[str]] = [[] for _ in projets]
    for (i, _), texte in zip(morceaux, sorties, strict=True):
        textes[i].append(texte)
    ecrire_jsonl(
        dossier / "projets_fr.jsonl",
        ({**p, "langue": "fr", "texte": " ".join(t)} for p, t in zip(projets, textes, strict=True)),
    )


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--dossier", type=Path, default=DOSSIER)
    ap.add_argument("--traduire", action="store_true")
    args = ap.parse_args()
    if not (args.dossier / "projets.jsonl").exists():
        sources, projets, annotations = convertir(telecharger(args.dossier), TAILLES)
        ecrire_jsonl(args.dossier / "sources.jsonl", sources)
        with (args.dossier / "annotations.csv").open("w", encoding="utf-8", newline="") as f:
            ecrivain = csv.DictWriter(f, fieldnames=list(annotations[0]))
            ecrivain.writeheader()
            ecrivain.writerows(annotations)
        ecrire_jsonl(args.dossier / "projets.jsonl", projets)
        print(f"{len(sources)} sources, {len(projets)} projets, {len(annotations)} bonnes paires")
    if args.traduire:
        traduire(args.dossier)


if __name__ == "__main__":
    main()
