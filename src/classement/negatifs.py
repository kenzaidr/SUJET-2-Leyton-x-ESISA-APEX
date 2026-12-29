"""Exemples d'entraînement : une bonne source face à plusieurs mauvaises (T22.2).

Un négatif « difficile » est une source que la recherche a bien classée, mais que l'article ne
cite pas. Un négatif « au hasard » vient de n'importe où dans le corpus : il est trop facile.
"""

from __future__ import annotations

import random
from collections.abc import Sequence
from dataclasses import dataclass


@dataclass(frozen=True)
class Groupe:
    dossier_id: str
    positif: str
    negatifs: tuple[str, ...]


def construire_groupes(
    candidats: dict[str, Sequence[str]],
    bonnes: dict[str, set[str]],
    n_negatifs: int = 5,
    max_positifs: int = 4,
    corpus: Sequence[str] | None = None,
    graine: int = 42,
) -> list[Groupe]:
    """Un groupe par bonne source trouvée par la recherche.

    Avec ``corpus``, les négatifs sont tirés au hasard dans tout le corpus au lieu des candidats.
    Les bonnes sources absentes des candidats sont ignorées : le reranker ne les verra jamais.
    """
    alea = random.Random(graine)
    groupes = []
    for d in sorted(bonnes):
        liste = candidats.get(d, [])
        positifs = [s for s in liste if s in bonnes[d]]
        alea.shuffle(positifs)
        difficiles = [s for s in liste if s not in bonnes[d]]
        for positif in positifs[:max_positifs]:
            if corpus is not None:
                tirage = alea.sample(corpus, n_negatifs + len(bonnes[d]))
                negatifs = [s for s in tirage if s not in bonnes[d]][:n_negatifs]
            elif len(difficiles) >= n_negatifs:
                negatifs = alea.sample(difficiles, n_negatifs)
            else:
                continue
            groupes.append(Groupe(d, positif, tuple(negatifs)))
    alea.shuffle(groupes)
    return groupes
