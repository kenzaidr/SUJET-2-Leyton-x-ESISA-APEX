"""Le modèle : un cross-encoder qui lit le projet et la source ensemble et donne un score.

from classement.reranker import Reranker
Reranker("models/reranker").classer("D001", texte_du_projet, sources)
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from pathlib import Path
from typing import Any

from classement.donnees import texte_source

MODELE_DEPART = "cross-encoder/mmarco-mMiniLMv2-L12-H384-v1"
REVISION_DEPART = "1427fd652930e4ba29e8149678df786c240d8825"
LONGUEUR_MAX = 256  # en jetons, pour le projet et la source réunis


def standardiser(scores: Sequence[float]) -> list[float]:
    """Moyenne 0 et écart-type 1, pour additionner des scores d'échelles différentes."""
    m = sum(scores) / len(scores)
    e = math.sqrt(sum((s - m) ** 2 for s in scores) / len(scores))
    return [(s - m) / e if e else 0.0 for s in scores]


def melanger(scores_modele: Sequence[float], poids: float) -> list[float]:
    """Combine le score du modèle et le rang donné par la recherche.

    ``scores_modele`` suit l'ordre de la recherche. ``poids`` = 1 : le modèle décide seul.
    """
    rangs = [1 / (60 + i + 1) for i in range(len(scores_modele))]
    a, b = standardiser(scores_modele), standardiser(rangs)
    return [poids * x + (1 - poids) * y for x, y in zip(a, b, strict=True)]


def trier(candidats: Sequence[str], scores: Sequence[float]) -> list[str]:
    ordre = sorted(range(len(candidats)), key=lambda i: (-scores[i], i))
    return [candidats[i] for i in ordre]


class Reranker:
    def __init__(self, chemin: str | Path = "models/reranker", poids: float | None = None) -> None:
        import torch
        from transformers import AutoModelForSequenceClassification, AutoTokenizer

        self._torch = torch
        revision = REVISION_DEPART if str(chemin) == MODELE_DEPART else None
        self.jeton = AutoTokenizer.from_pretrained(chemin, revision=revision)
        # Sans dropout dans l'attention, l'entraînement sur processeur va deux fois plus vite.
        # Aucun effet sur les prédictions, où le dropout est toujours coupé.
        self.modele = AutoModelForSequenceClassification.from_pretrained(
            chemin, revision=revision, attention_probs_dropout_prob=0.0
        ).eval()
        self.nom = Path(chemin).name
        # Le poids choisi sur la validation est enregistré avec le modèle.
        self.poids = poids if poids is not None else getattr(self.modele.config, "poids", 1.0)

    def preparer(self, projets: list[str], sources: list[str]):
        return self.jeton(
            projets,
            sources,
            truncation="longest_first",
            max_length=LONGUEUR_MAX,
            padding=True,
            return_tensors="pt",
        )

    def scorer(self, paires: Sequence[tuple[str, str]], lot: int = 64) -> list[float]:
        """Un score par paire (projet, source). Les paires sont triées par longueur."""
        torch = self._torch
        ordre = sorted(range(len(paires)), key=lambda i: len(paires[i][0]) + len(paires[i][1]))
        scores = [0.0] * len(paires)
        self.modele.eval()
        for debut in range(0, len(ordre), lot):
            indices = ordre[debut : debut + lot]
            entree = self.preparer([paires[i][0] for i in indices], [paires[i][1] for i in indices])
            with torch.inference_mode(), torch.autocast("cpu", torch.bfloat16):
                sortie = self.modele(**entree).logits
            for i, s in zip(indices, sortie.float().squeeze(-1).tolist(), strict=True):
                scores[i] = s
        return scores

    def classer(
        self, dossier_id: str, projet: str, sources: Sequence[dict[str, Any]], n: int = 10
    ) -> dict[str, Any]:
        """Sortie de l'étape 4 (docs/contrats-donnees.md, section 5).

        ``sources`` : lignes de ``sources.jsonl``, dans l'ordre donné par la recherche.
        """
        if not sources:
            return {"dossier_id": dossier_id, "modele": self.nom, "sources": []}
        bruts = self.scorer([(projet, texte_source(s)) for s in sources])
        finaux = melanger(bruts, self.poids)
        ordre = sorted(range(len(sources)), key=lambda i: (-finaux[i], i))[:n]
        return {
            "dossier_id": dossier_id,
            "modele": self.nom,
            "sources": [
                {
                    "rang": rang,
                    "source_id": sources[i]["source_id"],
                    "titre": sources[i].get("title"),
                    "annee": sources[i].get("year"),
                    "url": sources[i].get("url"),
                    # Entre 0 et 1. Sert à comparer des sources, ce n'est pas une probabilité.
                    "score": round(1 / (1 + math.exp(-finaux[i])), 4),
                    "passages": [],
                    "raison": None,
                }
                for rang, i in enumerate(ordre, start=1)
            ],
        }
