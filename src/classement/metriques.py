"""Mesures de la recherche : une liste classée de sources, comparée aux bonnes sources."""

from __future__ import annotations

import math
import random
from collections.abc import Collection, Sequence


def rappel(classement: Sequence[str], bonnes: Collection[str], k: int = 10) -> float:
    """Part des bonnes sources présentes dans le top k."""
    if not bonnes:
        raise ValueError("Aucune bonne source : ce dossier ne peut pas être évalué")
    return len(set(classement[:k]) & set(bonnes)) / len(bonnes)


def rappel_plafonne(classement: Sequence[str], bonnes: Collection[str], k: int = 10) -> float:
    """Rappel divisé par le maximum possible, défini dans docs/vision-produit.md.

    Avec 40 bonnes sources, un top 10 parfait vaut 100 %, et non 25 %.
    """
    if not bonnes:
        raise ValueError("Aucune bonne source : ce dossier ne peut pas être évalué")
    return len(set(classement[:k]) & set(bonnes)) / min(k, len(bonnes))


def ndcg(classement: Sequence[str], bonnes: Collection[str], k: int = 10) -> float:
    """Comme le rappel plafonné, mais une bonne source compte plus en haut de la liste."""
    gain = sum(1 / math.log2(i + 2) for i, s in enumerate(classement[:k]) if s in bonnes)
    ideal = sum(1 / math.log2(i + 2) for i in range(min(k, len(bonnes))))
    return gain / ideal


def rang_inverse(classement: Sequence[str], bonnes: Collection[str]) -> float:
    """1 / rang de la première bonne source ; sa moyenne est le MRR."""
    return next((1 / (i + 1) for i, s in enumerate(classement) if s in bonnes), 0.0)


MESURES = {
    "recall@10_plafonne": rappel_plafonne,
    "recall@10": rappel,
    "ndcg@10": ndcg,
    "mrr": rang_inverse,
}


def evaluer(
    classements: dict[str, list[str]], verite: dict[str, set[str]]
) -> dict[str, dict[str, float]]:
    """Chaque mesure, dossier par dossier. Un dossier sans classement compte pour 0."""
    return {
        nom: {d: mesure(classements.get(d, []), bonnes) for d, bonnes in verite.items()}
        for nom, mesure in MESURES.items()
    }


def moyenne(valeurs: Collection[float]) -> float:
    return sum(valeurs) / len(valeurs)


def intervalle_ecart(
    a: dict[str, float], b: dict[str, float], tirages: int = 10_000, graine: int = 42
) -> tuple[float, float, float]:
    """Écart moyen a - b et son intervalle à 95 % (bootstrap apparié, par dossier)."""
    if a.keys() != b.keys():
        raise ValueError("Les deux systèmes n'ont pas été évalués sur les mêmes dossiers")
    ecarts = [a[d] - b[d] for d in a]
    alea = random.Random(graine)
    moyennes = sorted(moyenne(alea.choices(ecarts, k=len(ecarts))) for _ in range(tirages))
    return moyenne(ecarts), moyennes[int(0.025 * tirages)], moyennes[int(0.975 * tirages)]
