"""Recherche de référence : BM25, dense et hybride, sur tout le corpus.

Elle sert à fabriquer les exemples d'entraînement et à mesurer le gain du reranker. Le moteur du
produit est celui de T14 : le reranker accepte n'importe quelle liste de candidats.
"""

from __future__ import annotations

import hashlib
from collections.abc import Sequence
from pathlib import Path

MODELE_DENSE = "intfloat/multilingual-e5-small"
REVISION_DENSE = "614241f622f53c4eeff9890bdc4f31cfecc418b3"
K_RRF = 60  # valeur de l'article d'origine de RRF (Cormack et al., 2009)


def fusion_rrf(listes: Sequence[Sequence[str]], n: int, k: int = K_RRF) -> list[str]:
    """Fusionne des classements : chaque liste donne 1 / (k + rang) points à une source."""
    points: dict[str, float] = {}
    for liste in listes:
        for i, s in enumerate(liste):
            points[s] = points.get(s, 0.0) + 1 / (k + i + 1)
    return sorted(points, key=lambda s: (-points[s], s))[:n]


def retirer(liste: Sequence[str], exclues: set[str], n: int) -> list[str]:
    return [s for s in liste if s not in exclues][:n]


class BM25:
    def __init__(self, ids: list[str], textes: list[str]) -> None:
        import bm25s

        self._bm25s = bm25s
        self.ids = ids
        self.index = bm25s.BM25()
        self.index.index(
            bm25s.tokenize(textes, stopwords="en", show_progress=False), show_progress=False
        )

    def chercher(self, requetes: list[str], n: int) -> list[list[str]]:
        mots = self._bm25s.tokenize(requetes, stopwords="en", show_progress=False)
        positions, _ = self.index.retrieve(mots, k=min(n, len(self.ids)), show_progress=False)
        return [[self.ids[j] for j in ligne] for ligne in positions]


class Dense:
    """Similarité cosinus entre vecteurs multilingues. Les vecteurs du corpus sont mis en cache."""

    def __init__(self, ids: list[str], textes: list[str], cache: Path) -> None:
        import numpy as np
        import torch
        from transformers import AutoModel, AutoTokenizer

        self._np, self._torch = np, torch
        self.ids = ids
        self.jeton = AutoTokenizer.from_pretrained(MODELE_DENSE, revision=REVISION_DENSE)
        self.modele = AutoModel.from_pretrained(MODELE_DENSE, revision=REVISION_DENSE).eval()
        empreinte = hashlib.sha256("\0".join([REVISION_DENSE, *ids, *textes]).encode())
        fichier = cache / f"dense-{empreinte.hexdigest()[:16]}.npy"
        if fichier.exists():
            self.vecteurs = np.load(fichier)
        else:
            self.vecteurs = self.encoder(["passage: " + t for t in textes], suivi=True)
            cache.mkdir(parents=True, exist_ok=True)
            np.save(fichier, self.vecteurs)

    def encoder(self, textes: list[str], lot: int = 64, suivi: bool = False):
        np, torch = self._np, self._torch
        ordre = sorted(range(len(textes)), key=lambda i: len(textes[i]))
        resultat = np.zeros((len(textes), self.modele.config.hidden_size), dtype=np.float32)
        for debut in range(0, len(ordre), lot):
            indices = ordre[debut : debut + lot]
            entree = self.jeton(
                [textes[i] for i in indices],
                truncation=True,
                max_length=256,
                padding=True,
                return_tensors="pt",
            )
            with torch.inference_mode(), torch.autocast("cpu", torch.bfloat16):
                etats = self.modele(**entree).last_hidden_state.float()
            masque = entree["attention_mask"].unsqueeze(-1)
            vecteurs = (etats * masque).sum(1) / masque.sum(1)
            resultat[indices] = torch.nn.functional.normalize(vecteurs, dim=1).numpy()
            if suivi and debut // lot % 100 == 0:
                print(f"{debut}/{len(ordre)} sources encodées", flush=True)
        return resultat

    def chercher(self, requetes: list[str], n: int) -> list[list[str]]:
        np = self._np
        scores = self.encoder(["query: " + r for r in requetes]) @ self.vecteurs.T
        return [[self.ids[j] for j in np.argsort(-ligne)[:n]] for ligne in scores]
